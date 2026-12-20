const WEB3FORMS_URL = "https://api.web3forms.com/submit";
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_FIELDS = [
  "subject",
  "from_name",
  "name",
  "email",
  "phone",
  "address",
  "order_code",
  "order_time",
  "payment_method",
  "payment_status",
  "subtotal",
  "shipping",
  "total",
  "transfer_memo",
  "customer_note",
  "message",
  "botcheck",
];

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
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

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendError(res, 405, "Chỉ hỗ trợ POST.");
  }
  if (!originAllowed(req))
    return sendError(res, 403, "Origin không được phép.");

  const key = String(process.env.WEB3FORMS_ACCESS_KEY || "").trim();
  if (!key)
    return sendError(res, 503, "Dịch vụ gửi form chưa được cấu hình.");

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      return sendError(res, 400, "JSON không hợp lệ.");
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return sendError(res, 400, "Body không hợp lệ.");
  for (const field of Object.keys(body)) {
    if (field !== "attachment" && !ALLOWED_FIELDS.includes(field))
      return sendError(res, 400, "Có trường không được hỗ trợ.");
  }

  const form = new FormData();
  form.append("access_key", key);
  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) form.append(field, String(body[field]));
  }

  if (body.attachment !== undefined) {
    const a = body.attachment;
    if (
      !a ||
      typeof a !== "object" ||
      typeof a.name !== "string" ||
      typeof a.type !== "string" ||
      typeof a.data !== "string"
    )
      return sendError(res, 400, "Attachment không hợp lệ.");
    const bytes = Buffer.from(a.data, "base64");
    if (!bytes.length || bytes.length > MAX_ATTACHMENT_BYTES)
      return sendError(res, 413, "Attachment quá lớn.");
    form.append("attachment", new Blob([bytes], { type: a.type }), a.name);
  }

  try {
    const upstream = await fetch(WEB3FORMS_URL, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
    });
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data)
      return sendError(res, 502, "Không nhận được phản hồi từ Web3Forms.");
    return res.status(upstream.status).json(data);
  } catch (e) {
    return sendError(res, 502, "Không kết nối được tới Web3Forms.");
  }
}
