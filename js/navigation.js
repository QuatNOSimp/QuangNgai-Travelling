"use strict";
/* ---------- MOBILE MENU ---------- */
const Menu = {
  isOpen: false,
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    const m = $("#mobile-menu");
    const btn = $("#menu-btn");
    $("#navbar").classList.remove("nav-hidden");
    m.removeAttribute("inert");
    m.setAttribute("aria-hidden", "false");
    m.classList.add("open");
    m.scrollTop = 0;
    btn.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    btn.setAttribute("aria-label", "Đóng menu");
    document.body.classList.add("menu-open");
    const c = $(".mm-close", m);
    if (c) c.focus({ preventScroll: true });
  },
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const m = $("#mobile-menu");
    const btn = $("#menu-btn");
    // Đưa focus RA NGOÀI drawer trước khi ẩn khỏi assistive technology
    if (m.contains(document.activeElement)) {
      if (btn && btn.getClientRects().length)
        btn.focus({ preventScroll: true });
      else if (document.activeElement.blur) document.activeElement.blur();
    }
    m.setAttribute("inert", "");
    m.setAttribute("aria-hidden", "true");
    m.classList.remove("open");
    btn.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Mở menu");
    document.body.classList.remove("menu-open");
    Navbar._lastY = window.scrollY || 0; // neo lại mốc cuộn khi mở khóa scroll
  },
  // Focus trap: vòng Tab trong drawer + nút X (hamburger). Escape vẫn thoát bình thường.
  trap(e) {
    const m = $("#mobile-menu");
    const f = $$("a[href], button:not([disabled])", m).concat($("#menu-btn"));
    const i = f.indexOf(document.activeElement);
    e.preventDefault();
    if (i < 0) f[0].focus();
    else f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  },
};

/* ---------- ROUTER ---------- */
const ROUTES = [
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
const NAV_KEY = { destination: "explore", itinerary: "itineraries" };
const Pages = {
  built: {},
  map: {
    home: HomePage,
    explore: ExplorePage,
    map: MapPage,
    itineraries: ItinPage,
    shop: ShopPage,
    about: AboutPage,
    account: AccountPage,
    destination: DestinationPage,
    itinerary: ItineraryDetailPage,
  },
  applyPending(p) {
    if (!p) return;
    if (p.region) {
      ExplorePage.state.region = p.region;
      ExplorePage.state.shown = Store.data.explore.pageSize;
    }
    if (p.category) ExplorePage.state.categories = [p.category];
    if (p.group) ItinPage.state.group = p.group;
  },
};
const Router = {
  current: null,
  currentKey: null,
  busy: false,
  pending: null,
  parse() {
    const h = (location.hash || "").replace(/^#\/?/, "");
    const parts = h.split("/");
    const base = parts[0] || "home";
    if (ROUTES.indexOf(base) < 0) return { page: "home", param: null };
    return {
      page: base,
      param:
        base === "destination" || base === "itinerary"
          ? parts[1] || null
          : null,
    };
  },
  key(r) {
    return r.page + (r.param ? "/" + r.param : "");
  },
  init() {
    try {
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    } catch (e) {}
    const r = this.parse();
    if (!location.hash) {
      try {
        history.replaceState(null, "", "#" + r.page);
      } catch (e) {
        location.hash = r.page;
      }
    }
    window.addEventListener("hashchange", () => {
      const t = this.parse();
      if (this.key(t) !== this.currentKey) this.show(t, false);
    });
    this.show(r, true);
  },
  go(page, pending) {
    Pages.applyPending(pending);
    const target = { page: page, param: null };
    if (this.key(target) === this.currentKey) {
      const p = Pages.map[page];
      if (p.onShow) p.onShow();
      window.scrollTo(0, 0);
    } else location.hash = page;
  },
  goDetail(page, id) {
    location.hash = page + "/" + id;
  },
  async show(route, instant) {
    if (this.busy) {
      this.pending = route;
      return;
    }
    this.busy = true;
    Modal.close(true);
    Cart.close();
    Auth.prefillCheckout();
    Menu.close();
    Lightbox.close();
    const oldEl = this.current ? $("#page-" + this.current) : null;
    const newEl = $("#page-" + route.page);
    const isDetail = route.page === "destination" || route.page === "itinerary";
    if (!Pages.built[route.page] && !isDetail) {
      Pages.map[route.page].build(newEl);
      Pages.built[route.page] = true;
    }
    if (isDetail) Pages.map[route.page].build(newEl);
    if (oldEl && oldEl !== newEl && !instant) await Motion.out(oldEl);
    if (oldEl) oldEl.classList.remove("active");
    newEl.classList.add("active");
    window.scrollTo(0, 0);
    this.current = route.page;
    this.currentKey = this.key(route);
    Navbar.setActive(NAV_KEY[route.page] || route.page);
    Navbar.onScroll();
    const p = Pages.map[route.page];
    if (isDetail) p.onShow(route.param);
    else {
      document.title = p.title + " - Quảng Ngãi";
      if (p.onShow) p.onShow();
    }
    Reveal.bind(newEl);
    if (!instant) await Motion.in(newEl);
    if (route.page === "home") Motion.heroIntro();
    Translator.scheduleRefresh();
    this.busy = false;
    if (this.pending && this.key(this.pending) !== this.currentKey) {
      const t = this.pending;
      this.pending = null;
      this.show(t, false);
    }
  },
};

/* ---------- NAVBAR ---------- */
const Navbar = {
  _tick: false,
  init() {
    window.addEventListener(
      "scroll",
      () => {
        if (this._tick) return;
        this._tick = true;
        requestAnimationFrame(() => {
          this.onScroll();
          this._tick = false;
        });
      },
      { passive: true },
    );
    this.onScroll();
  },
  setActive(route) {
    $$(".nav-link, .mm-links a").forEach((a) => {
      const on = a.dataset.route === route;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  },
  onScroll() {
    const nav = $("#navbar");
    const max = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    // kẹp trong [0, max] để rubber-band của iOS không làm navbar nhấp nháy
    const y = Math.min(Math.max(window.scrollY || 0, 0), max);
    nav.classList.toggle("solid", y > 30 || Router.current !== "home");
    if (Menu.isOpen) {
      this._lastY = y; // drawer mở: tạm dừng ẩn/hiện
    } else {
      const dy = y - (this._lastY || 0);
      if (y < 100 || Router.current === "map") {
        nav.classList.remove("nav-hidden");
        this._lastY = y;
      } else if (dy > 10) {
        nav.classList.add("nav-hidden");
        this._lastY = y;
      } else if (dy < -6) {
        nav.classList.remove("nav-hidden");
        this._lastY = y;
      }
    }
    nav.style.setProperty("--progress", max > 0 ? (y / max).toFixed(3) : 0);
    if (Router.current === "home" && !REDUCED) {
      const m = $("#page-home .hero-media");
      if (m && y < window.innerHeight * 1.3)
        m.style.transform = "translate3d(0," + (y * 0.24).toFixed(1) + "px,0)";
    }
  },
};
