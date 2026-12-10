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
    const res = await fetch(CONFIG.DATA_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data.destinations || !data.itineraries || !data.categories)
      throw new Error("Sai cấu trúc data.json");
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
      console.error("Không tải được data.json:", err);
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
    Assistant.init();
    Loader.hide();
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());
