/* api/chat.js — Proxy Gemini cho trợ lý du lịch.
   - GEMINI_API_KEY chỉ được đọc từ biến môi trường ở server, không trả về trình duyệt.
   - Body vào/ra giữ shape generateContent để frontend không phải đổi logic xử lý.
   - Model do server quyết định (GEMINI_MODEL), client không chọn được model.
   - Server chỉ chuyển tiếp các trường đã whitelist và giới hạn kích thước/token. */

const DEFAULT_MODEL = "gemini-3.1-flash-lite"; // giữ khớp với api/config.js
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";

const UPSTREAM_TIMEOUT_MS = 25000;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_CONTENTS = 12;
const MAX_PARTS = 4;
const MAX_PART_CHARS = 12000;
const MAX_TOTAL_CHARS = 30000;
const MAX_SYSTEM_CHARS = 8000;
const MAX_SCHEMA_CHARS = 8000;
const MAX_OUTPUT_TOKENS = 2048;

const RATE_PER_MIN = 10;
const RATE_PER_DAY = 200;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/* ---------- Rate limit theo IP (best-effort, mỗi instance một bộ nhớ riêng) ---------- */
const hits = new Map();

function pruneHits(now) {
  for (const [ip, r] of hits) {
    if (now - r.dayStart > DAY_MS) hits.delete(ip);
  }
}

function rateCheck(ip) {
  const now = Date.now();
  let r = hits.get(ip);
  if (!r) {
    r = { times: [], dayStart: now, dayCount: 0 };
    hits.set(ip, r);
    if (hits.size > 5000) pruneHits(now);
  }
  if (now - r.dayStart > DAY_MS) {
    r.dayStart = now;
    r.dayCount = 0;
  }
  while (r.times.length && now - r.times[0] > MINUTE_MS) r.times.shift();
  if (r.times.length >= RATE_PER_MIN)
    return {
      ok: false,
      wait: Math.ceil((MINUTE_MS - (now - r.times[0])) / 1000),
    };
  if (r.dayCount >= RATE_PER_DAY)
    return { ok: false, wait: Math.ceil((DAY_MS - (now - r.dayStart)) / 1000) };
  r.times.push(now);
  r.dayCount++;
  return { ok: true };
}

function clientIp(req) {
  const xff = String(req.headers["x-forwarded-for"] || "")
    .split(",")[0]
    .trim();
  const ip = xff || (req.socket && req.socket.remoteAddress) || "unknown";
  return ip.slice(0, 64);
}

/* ---------- Kiểm tra origin: chỉ cho phép cùng origin + CHAT_ALLOWED_ORIGINS ---------- */
function extraOrigins() {
  return String(process.env.CHAT_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return false; // trình duyệt luôn gửi Origin cho POST fetch
  let o;
  try {
    o = new URL(origin);
  } catch (e) {
    return false;
  }
  if (req.headers.host && o.host === req.headers.host) return true;
  return extraOrigins().indexOf(o.origin) >= 0;
}

/* ---------- Helpers ---------- */
const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const bad = (message) => ({ error: message });

function sendError(res, code, status, message, details) {
  const error = { code, status, message };
  if (details && details.length) error.details = details;
  return res.status(code).json({ error });
}

function getKey() {
  const k = String(process.env.GEMINI_API_KEY || "").trim();
  return k && k.indexOf("DAN_") !== 0 ? k : "";
}

function getModel() {
  const m = String(process.env.GEMINI_MODEL || "").trim();
  return /^[A-Za-z0-9._-]{1,64}$/.test(m) ? m : DEFAULT_MODEL;
}

/* ---------- Whitelist + kiểm tra payload: trả về { payload } hoặc { error } ---------- */
function sanitize(body) {
  if (!isPlain(body)) return bad("Body phải là một object JSON.");

  const allowed = ["systemInstruction", "contents", "generationConfig"];
  for (const k of Object.keys(body)) {
    if (allowed.indexOf(k) < 0) return bad("Có trường không được hỗ trợ.");
  }

  /* contents */
  if (
    !Array.isArray(body.contents) ||
    !body.contents.length ||
    body.contents.length > MAX_CONTENTS
  )
    return bad("contents không hợp lệ.");

  let total = 0;
  const contents = [];
  for (const c of body.contents) {
    if (!isPlain(c)) return bad("contents không hợp lệ.");
    if (c.role !== "user" && c.role !== "model")
      return bad("role không hợp lệ.");
    if (
      !Array.isArray(c.parts) ||
      !c.parts.length ||
      c.parts.length > MAX_PARTS
    )
      return bad("parts không hợp lệ.");
    const parts = [];
    for (const p of c.parts) {
      if (!isPlain(p) || typeof p.text !== "string")
        return bad("Chỉ hỗ trợ nội dung văn bản.");
      if (p.text.length > MAX_PART_CHARS) return bad("Nội dung quá dài.");
      total += p.text.length;
      parts.push({ text: p.text });
    }
    contents.push({ role: c.role, parts });
  }
  if (total > MAX_TOTAL_CHARS) return bad("Nội dung quá dài.");

  const payload = { contents };

  /* systemInstruction (tùy chọn) */
  if (body.systemInstruction !== undefined) {
    const si = body.systemInstruction;
    if (
      !isPlain(si) ||
      !Array.isArray(si.parts) ||
      !si.parts.length ||
      si.parts.length > MAX_PARTS
    )
      return bad("systemInstruction không hợp lệ.");
    let sysLen = 0;
    const sParts = [];
    for (const p of si.parts) {
      if (!isPlain(p) || typeof p.text !== "string")
        return bad("systemInstruction không hợp lệ.");
      sysLen += p.text.length;
      sParts.push({ text: p.text });
    }
    if (sysLen > MAX_SYSTEM_CHARS) return bad("systemInstruction quá dài.");
    payload.systemInstruction = { parts: sParts };
  }

  /* generationConfig: chỉ giữ các trường đã whitelist */
  const g = isPlain(body.generationConfig) ? body.generationConfig : {};
  const gen = {};
  if (g.temperature !== undefined) {
    const t = Number(g.temperature);
    if (!Number.isFinite(t)) return bad("temperature không hợp lệ.");
    gen.temperature = clamp(t, 0, 1);
  }
  const mot = Number(g.maxOutputTokens);
  gen.maxOutputTokens = Number.isFinite(mot)
    ? clamp(Math.floor(mot), 1, MAX_OUTPUT_TOKENS)
    : 600;
  if (g.responseMimeType !== undefined) {
    if (
      g.responseMimeType !== "application/json" &&
      g.responseMimeType !== "text/plain"
    )
      return bad("responseMimeType không hợp lệ.");
    gen.responseMimeType = g.responseMimeType;
  }
  if (g.responseSchema !== undefined) {
    if (!isPlain(g.responseSchema)) return bad("responseSchema không hợp lệ.");
    if (JSON.stringify(g.responseSchema).length > MAX_SCHEMA_CHARS)
      return bad("responseSchema quá lớn.");
    gen.responseSchema = g.responseSchema;
  }
  if (
    isPlain(g.thinkingConfig) &&
    Number.isInteger(g.thinkingConfig.thinkingBudget)
  ) {
    gen.thinkingConfig = {
      thinkingBudget: clamp(g.thinkingConfig.thinkingBudget, 0, 1024),
    };
  }
  payload.generationConfig = gen;

  return { payload };
}

/* ---------- Handler ---------- */
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendError(res, 405, "METHOD_NOT_ALLOWED", "Chỉ hỗ trợ POST.");
  }

  if (!originAllowed(req))
    return sendError(res, 403, "PERMISSION_DENIED", "Origin không được phép.");

  const key = getKey();
  if (!key)
    return sendError(
      res,
      503,
      "FAILED_PRECONDITION",
      "Trợ lý chưa được cấu hình trên máy chủ.",
    );

  const rl = rateCheck(clientIp(req));
  if (!rl.ok)
    return sendError(
      res,
      429,
      "RESOURCE_EXHAUSTED",
      "Quá nhiều yêu cầu, retry in " + rl.wait + "s.",
      [
        {
          "@type": "type.googleapis.com/google.rpc.RetryInfo",
          retryDelay: rl.wait + "s",
        },
      ],
    );

  if (Number(req.headers["content-length"]) > MAX_BODY_BYTES)
    return sendError(res, 413, "INVALID_ARGUMENT", "Yêu cầu quá lớn.");

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      return sendError(res, 400, "INVALID_ARGUMENT", "JSON không hợp lệ.");
    }
  }
  if (isPlain(body) && JSON.stringify(body).length > MAX_BODY_BYTES)
    return sendError(res, 413, "INVALID_ARGUMENT", "Yêu cầu quá lớn.");

  const clean = sanitize(body);
  if (clean.error) return sendError(res, 400, "INVALID_ARGUMENT", clean.error);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream, data;
  try {
    upstream = await fetch(
      GEMINI_BASE + encodeURIComponent(getModel()) + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(clean.payload),
        signal: ctrl.signal,
      },
    );
    data = await upstream.json().catch(() => null);
  } catch (e) {
    if (e && e.name === "AbortError")
      return sendError(
        res,
        504,
        "DEADLINE_EXCEEDED",
        "Gemini phản hồi quá lâu.",
      );
    return sendError(res, 502, "UNAVAILABLE", "Không kết nối được tới Gemini.");
  } finally {
    clearTimeout(timer);
  }

  if (!upstream.ok) {
    const er = (data && data.error) || {};
    console.error("[chat] gemini error", upstream.status, er.status || "");
    const details = (Array.isArray(er.details) ? er.details : [])
      .filter((d) => d && /RetryInfo/.test(String(d["@type"] || "")))
      .slice(0, 2);
    const message = String(er.message || "")
      .split(key)
      .join("[redacted]")
      .slice(0, 300);
    return sendError(
      res,
      upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502,
      String(er.status || "UNKNOWN"),
      message,
      details,
    );
  }

  if (!isPlain(data))
    return sendError(
      res,
      502,
      "UNAVAILABLE",
      "Gemini trả về dữ liệu không hợp lệ.",
    );

  /* Chỉ trả các trường UI đang dùng; undefined sẽ tự bị bỏ khi serialize */
  return res.status(200).json({
    candidates: data.candidates,
    promptFeedback: data.promptFeedback,
    usageMetadata: data.usageMetadata,
  });
}
