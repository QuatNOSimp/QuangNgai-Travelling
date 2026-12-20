const SUPABASE_URL = String(process.env.SUPABASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
const SUPABASE_KEY = String(process.env.SUPABASE_ANON_KEY || "").trim();
const ALLOWED_PREFIXES = ["auth/v1/", "rest/v1/", "storage/v1/"];

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin)
    return req.method === "GET" || req.method === "HEAD";
  try {
    const o = new URL(origin);
    if (req.headers.host && o.host === req.headers.host) return true;
    return String(process.env.CHAT_ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean)
      .includes(o.origin);
  } catch (e) {
    return false;
  }
}

function sendError(res, status, message) {
  return res.status(status).json({ error: { message } });
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!originAllowed(req))
    return sendError(res, 403, "Origin không được phép.");
  if (!SUPABASE_URL || !SUPABASE_KEY)
    return sendError(res, 503, "Supabase chưa được cấu hình.");

  const rawUrl = new URL(req.url, "http://localhost");
  const target = rawUrl.searchParams.get("target");
  const targetUrl = target
    ? new URL(target, "http://localhost")
    : rawUrl;
  const path = targetUrl.pathname
    .replace(/^\/api\/supabase-proxy\/?/, "")
    .replace(/^\/+/, "");
  if (!ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix)))
    return sendError(res, 404, "Endpoint Supabase không được hỗ trợ.");

  const headers = {};
  for (const name of [
    "accept",
    "accept-language",
    "authorization",
    "content-type",
    "content-range",
    "prefer",
    "range",
    "x-client-info",
    "x-supabase-api-version",
  ]) {
    if (req.headers[name] !== undefined) headers[name] = req.headers[name];
  }
  headers.apikey = SUPABASE_KEY;
  if (
    typeof headers.authorization === "string" &&
    headers.authorization.toLowerCase() === "bearer proxy"
  )
    headers.authorization = "Bearer " + SUPABASE_KEY;
  else if (!headers.authorization) headers.authorization = "Bearer " + SUPABASE_KEY;

  const body =
    req.method === "GET" || req.method === "HEAD"
      ? undefined
      : await readRawBody(req);
  try {
    const upstream = await fetch(
      SUPABASE_URL + "/" + path + targetUrl.search,
      {
        method: req.method,
        headers,
        body,
      },
    );
    const data = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type");
    if (contentType) res.setHeader("Content-Type", contentType);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.setHeader("Content-Range", contentRange);
    const cacheControl = upstream.headers.get("cache-control");
    if (cacheControl) res.setHeader("Cache-Control", cacheControl);
    return res.status(upstream.status).send(data);
  } catch (e) {
    return sendError(res, 502, "Không kết nối được tới Supabase.");
  }
}
