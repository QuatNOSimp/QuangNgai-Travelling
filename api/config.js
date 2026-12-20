export default function handler(req, res) {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  const geminiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const orsKey = String(process.env.ORS_API_KEY || "").trim();
  const web3formsKey = String(process.env.WEB3FORMS_ACCESS_KEY || "").trim();
  const supabaseKey = String(process.env.SUPABASE_ANON_KEY || "").trim();
  const supabaseUrl = String(process.env.SUPABASE_URL || "").trim();
  const model = String(process.env.GEMINI_MODEL || "").trim();

  const config = {
    SUPABASE_ENABLED: Boolean(supabaseKey && supabaseUrl),
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: supabaseKey,
    ORS_ENABLED: Boolean(orsKey),
    WEB3FORMS_ENABLED: Boolean(web3formsKey),
    GEMINI_ENABLED: Boolean(geminiKey) && geminiKey.indexOf("DAN_") !== 0,
    GEMINI_MODEL: /^[A-Za-z0-9._-]{1,64}$/.test(model)
      ? model
      : "gemini-3.1-flash-lite", // giữ khớp với api/chat.js
  };

  res.status(200).send("window.APP_KEYS = " + JSON.stringify(config) + ";");
}
