"use strict";
/* ---------- LOADER ---------- */
const Loader = {
  hide() {
    const wait = Math.max(0, 650 - (Date.now() - BOOT_T0));
    setTimeout(() => $("#loader").classList.add("done"), wait);
  },
  fail() {
    $("#loader-error").hidden = false;
    const bar = $(".loader-bar");
    if (bar) bar.hidden = true;
  },
};

/* ---------- DATA ---------- */
const DataService = {
  async load() {
    const sources = await Promise.all(
      CONFIG.DATA_URLS.map(async (url) => {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(url + ": HTTP " + res.status);
        return res.json();
      }),
    );
    const data = Object.assign({}, ...sources);
    if (!data.destinations || !data.itineraries || !data.categories)
      throw new Error("Sai cấu trúc các tệp dữ liệu JSON");
    return data;
  },
};

/* ---------- APP ---------- */
const App = {
  async init() {
    Reveal.init();
    Events.init();
    Auth.init();
    Cart.load();
    Favorites.load();
    try {
      Store.data = await DataService.load();
    } catch (err) {
      console.error("Không tải được dữ liệu JSON:", err);
      Loader.fail();
      return;
    }
    Cart.sanitize();
    Cart.badge();
    Cart.render();
    Footer.bind();
    Navbar.init();
    Translator.init();
    ContactForm.init();
    Router.init();
    Translator.scheduleRefresh();
    Assistant.init();
    Loader.hide();
    window.dispatchEvent(new CustomEvent("qn:app-ready"));
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());
