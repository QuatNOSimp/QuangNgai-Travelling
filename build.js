// build.js — Vercel chạy lúc build, sinh config.js từ Environment Variables
const fs = require("fs");

const keys = {
  SUPABASE_URL: process.env.SUPABASE_URL || "",
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || "",
  WEB3FORMS_ACCESS_KEY: process.env.WEB3FORMS_ACCESS_KEY || "",
  ORS_API_KEY: process.env.ORS_API_KEY || "",
};

const missing = Object.keys(keys).filter((k) => !keys[k]);
if (missing.length)
  console.warn("[build] CẢNH BÁO thiếu biến môi trường:", missing.join(", "));

fs.writeFileSync(
  "config.js",
  "/* Sinh tự động lúc build - không commit */\nwindow.APP_KEYS = " +
    JSON.stringify(keys, null, 2) + ";\n"
);
console.log("[build] Đã tạo config.js");
