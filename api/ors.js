const ORS_BASE = "https://api.heigit.org/openrouteservice";
const PROFILES = ["driving-car", "cycling-regular", "foot-walking"];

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

  const key = String(process.env.ORS_API_KEY || "").trim();
  if (!key)
    return sendError(res, 503, "Dịch vụ định tuyến chưa được cấu hình.");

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
  if (!PROFILES.includes(body.profile))
    return sendError(res, 400, "Profile không hợp lệ.");
  if (!Array.isArray(body.coordinates) || body.coordinates.length < 2)
    return sendError(res, 400, "Tọa độ không hợp lệ.");
  if (body.coordinates.length > 50)
    return sendError(res, 400, "Quá nhiều điểm định tuyến.");
  for (const point of body.coordinates) {
    if (
      !Array.isArray(point) ||
      point.length !== 2 ||
      !point.every((n) => Number.isFinite(Number(n)))
    )
      return sendError(res, 400, "Tọa độ không hợp lệ.");
  }

  const payload = {
    coordinates: body.coordinates,
    instructions: body.instructions === true,
    preference:
      body.preference === "recommended" ? "recommended" : "fastest",
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const upstream = await fetch(
      ORS_BASE + "/v2/directions/" + body.profile + "/geojson",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: key,
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      },
    );
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok)
      return sendError(res, upstream.status, "OpenRouteService từ chối yêu cầu.");
    return res.status(200).json(data);
  } catch (e) {
    if (e && e.name === "AbortError")
      return sendError(res, 504, "Dịch vụ định tuyến phản hồi quá lâu.");
    return sendError(res, 502, "Không kết nối được tới OpenRouteService.");
  } finally {
    clearTimeout(timer);
  }
}
