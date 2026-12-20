/* Cấu hình public fallback. Supabase URL và anon key được phát cho browser.
   Không đặt service_role key ở đây hoặc trong frontend. */
window.APP_KEYS = {
  WEB3FORMS_ENABLED: false,
  ORS_ENABLED: false,
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
  GEMINI_ENABLED: false,
  GEMINI_MODEL: "gemini-3.1-flash-lite",
};
