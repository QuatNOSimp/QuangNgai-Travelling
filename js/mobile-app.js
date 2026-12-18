"use strict";

const MobileApp = {
  mapShell: null,
  mapObserver: null,

  init() {
    this.syncRoute();
    this.syncMapSheet();
    window.addEventListener("hashchange", () => {
      this.syncRoute();
      requestAnimationFrame(() => this.syncMapSheet());
    });
    window.addEventListener("resize", () => this.syncMapSheet(), {
      passive: true,
    });
  },

  syncRoute() {
    const base = (location.hash || "").replace(/^#\/?/, "").split("/")[0];
    const routes = [
      "home",
      "explore",
      "map",
      "itineraries",
      "shop",
      "about",
      "destination",
      "itinerary",
      "account",
    ];
    const route = routes.includes(base) ? base : "home";
    document.body.dataset.route = route;
    document.documentElement.dataset.route = route;
  },

  toggleMapSheet() {
    const shell = $("#map-shell");
    if (!shell) return;
    this.setMapSheet(!shell.classList.contains("sheet-open"));
  },

  setMapSheet(open) {
    const shell = $("#map-shell");
    if (!shell) return;
    shell.classList.toggle("sheet-open", open);
    this.syncMapSheet();
  },

  syncMapSheet() {
    const shell = $("#map-shell");
    const handle = shell && $(".map-sheet-handle", shell);
    if (!handle) return;

    if (shell !== this.mapShell) {
      this.mapShell = shell;
      if (this.mapObserver) this.mapObserver.disconnect();
      this.mapObserver = new MutationObserver(() => this.syncMapSheet());
      this.mapObserver.observe(shell, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    const open = shell.classList.contains("sheet-open");
    handle.setAttribute("aria-expanded", open ? "true" : "false");
    handle.setAttribute(
      "aria-label",
      open ? "Thu gọn danh sách địa điểm" : "Mở rộng danh sách địa điểm",
    );
  },
};

document.addEventListener("DOMContentLoaded", () => MobileApp.init());
