"use strict";
/* ---------- GTRANSLATE BRIDGE (dùng API chính thức của widget) ---------- */
const Translator = {
  _t: null,
  _notified: false,
  current() {
    try {
      const s = JSON.parse(
        localStorage.getItem("__GT_TRANSLATE_LANGS") || "null",
      );
      if (s && typeof s.tgtLang === "string") return s.tgtLang;
    } catch (e) {}
    return "vi";
  },
  set(lang) {
    const pair = "vi|" + lang;
    let ok = false;
    if (typeof window.doGTranslate === "function") {
      window.doGTranslate(pair);
      ok = true;
    } else {
      const sel = $(".gtranslate_wrapper select");
      if (sel) {
        sel.value = pair;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        ok = true;
      }
    }
    if (!ok) {
      Toast.show(
        "Không tải được tiện ích dịch GTranslate (cần Internet).",
        "error",
      );
      return;
    }
    this.syncUI(lang);
    if (lang === "en" && !this._notified) {
      this._notified = true;
      Toast.show(
        "Đang dùng GTranslate miễn phí: bản dịch máy tự động, chất lượng có thể chưa hoàn hảo.",
        "info",
      );
    }
  },
  syncUI(lang) {
    $$('[data-action="lang"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.lang === lang),
    );
    document.documentElement.lang = lang;
  },
  /* Bản miễn phí không tự dịch nội dung render động → gọi lại hàm chính thức sau mỗi lần render SPA */
  scheduleRefresh() {
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      const l = this.current();
      this.syncUI(l);
      if (l !== "vi" && typeof window.doGTranslate === "function")
        window.doGTranslate("vi|" + l);
    }, 450);
  },
  init() {
    this.syncUI(this.current());
  },
};
