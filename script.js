/* ============================================================
   QUẢNG NGÃI TOURISM - PHASE 1
   SPA thuần ES6+ · Hash routing · Data-driven từ data.json
   ============================================================ */
"use strict";

const APP_KEYS = window.APP_KEYS || {};
const CONFIG = {
  WEB3FORMS_ACCESS_KEY:
    APP_KEYS.WEB3FORMS_ACCESS_KEY || "YOUR_WEB3FORMS_ACCESS_KEY",
  CART_KEY: "qn_cart_v1",
  FAVORITES_KEY: "qn_favorites_v1",
  DATA_URL: "data.json",
  FALLBACK_IMG:
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=70",
};

/* ---------- PHASE 4: ORDER / CHECKOUT CONFIG ---------- */
const ORDER_CONFIG = {
  BANK_BIN: "970436",
  BANK_NAME: "Vietcombank",
  ACCOUNT_NO: "1057237867 ",
  ACCOUNT_NAME: "NGUYEN HUU BAO QUOC",
  QR_TEMPLATE: "compact2",
  SHIPPING_FEE: null, // null = chưa xác định phí vận chuyển (hiển thị "sẽ xác nhận", KHÔNG bịa phí)
  PROOF_MAX_MB: 5,
  PROOF_TYPES: ["image/jpeg", "image/png", "image/webp"],
  SEND_PROOF_ATTACHMENT: true,
  SUBMIT_TIMEOUT_MS: 20000,
};

/* ---------- PHASE 3: MAP & ROUTING CONFIG ---------- */
const ORS_CONFIG = {
  API_KEY: APP_KEYS.ORS_API_KEY || "YOUR_ORS_API_KEY",
  BASE_URL: "https://api.heigit.org/openrouteservice",
  TIMEOUT_MS: 15000,
  MIN_GAP_MS: 1500,
  MAX_PER_MIN: 40,
  MAX_PER_DAY: 2000,
};
const MAP_CONFIG = {
  STYLE_URL: "https://tiles.openfreemap.org/styles/liberty",
  MIN_ZOOM: 7,
  MAX_ZOOM: 18,
  // Camera UI fallback - chỉ dùng khi không tính được từ dữ liệu (placeholder, không phải tọa độ địa điểm)
  CAMERAS: {
    all: { center: [108.3, 13.8], zoom: 7.6 },
    east: { center: [108.95, 15.05], zoom: 9.0 },
    west: { center: [107.95, 13.9], zoom: 8.0 },
  },
};
MAP_CONFIG.MAX_BOUNDS = [
  [106.9, 11.6],
  [109.85, 15.95],
];
const QUANG_NGAI_BOUNDARY_GEOJSON = null;

/* Khai báo TRƯỚC khi widget GTranslate (defer, đứng sau script.js) chạy.
   url_structure "none" = bản miễn phí client-side, expose window.doGTranslate chính thức. */
window.gtranslateSettings = {
  default_language: "vi",
  languages: ["vi", "en"],
  native_language_names: true,
  detect_browser_language: false,
  wrapper_selector: ".gtranslate_wrapper",
  switcher_horizontal_position: "inline",
  switcher_vertical_position: "bottom",
  select_language_label: "Chọn ngôn ngữ",
  url_structure: "none",
};

/* ---------- UTILS ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) =>
  Array.prototype.slice.call((r || document).querySelectorAll(s));
const esc = (v) =>
  String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
const money = (n) => new Intl.NumberFormat("vi-VN").format(n) + "₫";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REDUCED =
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasAnime = () => typeof window.anime === "function" && !REDUCED;
const anim = (opts) =>
  hasAnime() ? window.anime(opts) : { finished: Promise.resolve() };
const BOOT_T0 = Date.now();

/* ---------- STORE ---------- */
const Store = {
  data: null,
  dest(id) {
    return this.data.destinations.find((d) => d.id === id || d.slug === id);
  },
  prod(id) {
    return this.data.products.find((p) => p.id === id);
  },
  itin(id) {
    return this.data.itineraries.find((i) => i.id === id || i.slug === id);
  },
  region(id) {
    return this.data.regions.find((r) => r.id === id);
  },
  regionName(id) {
    const r = this.region(id);
    return r ? r.name : id;
  },
  cat(id) {
    return this.data.categories.find((c) => c.id === id);
  },
  catName(id) {
    const c = this.cat(id);
    return c ? c.name : id;
  },
  prodCatLabel(id) {
    const c = this.data.productCategories.find((x) => x.id === id);
    return c ? c.label : id;
  },
  source(id) {
    return (this.data.dataSources || []).find((s) => s.id === id);
  },
  img(d) {
    return d.images && d.images[0] ? d.images[0].url : CONFIG.FALLBACK_IMG;
  },
  featured() {
    return this.data.destinations.filter((d) => d.featured);
  },
  byRegion(r) {
    return this.data.destinations.filter((d) => d.region === r);
  },
  countByRegion(r) {
    return this.byRegion(r).length;
  },
  byCategory(c) {
    return this.data.destinations.filter((d) => d.categories.indexOf(c) >= 0);
  },
  getDestinationsByItinerary(id) {
    const it = this.itin(id);
    if (!it) return [];
    const seen = {};
    const out = [];
    it.days.forEach((day) =>
      day.activities.forEach((a) => {
        if (a.destinationId && !seen[a.destinationId]) {
          const d = this.dest(a.destinationId);
          if (d) {
            seen[d.id] = 1;
            out.push(d);
          }
        }
      }),
    );
    return out;
  },
  related(id, max) {
    const d = this.dest(id);
    if (!d) return [];
    return this.data.destinations
      .filter((x) => x.id !== d.id)
      .map((x) => {
        let s = 0;
        if (x.region === d.region) s += 3;
        x.categories.forEach((c) => {
          if (d.categories.indexOf(c) >= 0) s += 2;
        });
        x.tags.forEach((t) => {
          if (d.tags.indexOf(t) >= 0) s += 1;
        });
        return { x: x, s: s };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, max || 4)
      .map((o) => o.x);
  },
  searchDestinations(keyword) {
    const q = norm(keyword);
    if (!q) return this.data.destinations.slice();
    return this.data.destinations.filter((d) => {
      const hay = norm(
        [
          d.name,
          d.shortDescription,
          d.description,
          d.address.commune,
          d.address.localDescription,
          d.tags.join(" "),
          d.highlights.join(" "),
        ].join(" "),
      );
      return hay.indexOf(q) >= 0;
    });
  },
  filterDestinations(f) {
    let list = this.searchDestinations(f.query || "");
    if (f.region && f.region !== "all")
      list = list.filter((d) => d.region === f.region);
    if (f.categories && f.categories.length)
      list = list.filter((d) =>
        f.categories.some((c) => d.categories.indexOf(c) >= 0),
      );
    if (f.season && f.season !== "all") {
      const season = this.data.seasons.find((s) => s.id === f.season);
      const months = season ? season.months : [];
      list = list.filter((d) => {
        const m = d.bestTimeToVisit.months;
        if (!m || !m.length) return true; // quanh năm
        return m.some((x) => months.indexOf(x) >= 0);
      });
    }
    if (f.suitable && f.suitable.length)
      list = list.filter((d) =>
        f.suitable.every((s) => (d.suitableFor || []).indexOf(s) >= 0),
      );
    return list;
  },
  sortDestinations(items, type) {
    const arr = items.slice();
    const name = (a, b) => a.name.localeCompare(b.name, "vi");
    if (type === "name-asc") arr.sort(name);
    else if (type === "name-desc") arr.sort((a, b) => name(b, a));
    else if (type === "east")
      arr.sort((a, b) =>
        a.region === b.region ? name(a, b) : a.region === "east" ? -1 : 1,
      );
    else if (type === "west")
      arr.sort((a, b) =>
        a.region === b.region ? name(a, b) : a.region === "west" ? -1 : 1,
      );
    else
      arr.sort((a, b) =>
        b.featured === a.featured ? name(a, b) : b.featured ? 1 : -1,
      );
    return arr;
  },
};

/* ---------- TOAST ---------- */
const Toast = {
  icons: {
    success: "fa-circle-check",
    error: "fa-circle-exclamation",
    info: "fa-circle-info",
  },
  show(msg, type) {
    type = type || "info";
    const root = $("#toast-root");
    const el = document.createElement("div");
    el.className = "toast toast--" + type;
    el.innerHTML =
      '<i class="fa-solid ' +
      this.icons[type] +
      '"></i><p>' +
      esc(msg) +
      "</p>" +
      '<button type="button" class="toast-x" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>';
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstChild);
    el.querySelector(".toast-x").addEventListener("click", () =>
      this.dismiss(el),
    );
    setTimeout(() => this.dismiss(el), 4600);
    anim({
      targets: el,
      translateX: [-24, 0],
      opacity: [0, 1],
      duration: 360,
      easing: "easeOutCubic",
    });
  },
  dismiss(el) {
    if (!el.parentNode) return;
    if (hasAnime()) {
      window.anime({
        targets: el,
        opacity: 0,
        translateX: -16,
        duration: 220,
        easing: "easeInQuad",
        complete: () => {
          if (el.parentNode) el.parentNode.removeChild(el);
        },
      });
    } else {
      el.parentNode.removeChild(el);
    }
  },
};

/* ---------- REVEAL ON SCROLL ---------- */
const Reveal = {
  io: null,
  init() {
    if (!("IntersectionObserver" in window) || REDUCED) return;
    this.io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("revealed");
            this.io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
  },
  bind(root) {
    if (!this.io || !root) return;
    $$("[data-reveal]", root).forEach((el) => {
      if (el.classList.contains("will-reveal")) return;
      el.classList.add("will-reveal");
      this.io.observe(el);
    });
  },
};

/* ---------- MOTION ---------- */
const Motion = {
  reduced: REDUCED,
  out(el) {
    return anim({
      targets: el,
      opacity: [1, 0],
      translateY: [0, 14],
      duration: 190,
      easing: "easeInQuad",
    }).finished;
  },
  in(el) {
    return anim({
      targets: el,
      opacity: [0, 1],
      translateY: [26, 0],
      duration: 430,
      easing: "easeOutCubic",
    }).finished;
  },
  heroIntro() {
    if (this._heroDone || !hasAnime()) {
      this._heroDone = true;
      return;
    }
    this._heroDone = true;
    window.anime({
      targets: "#page-home .hero-title .line-inner",
      translateY: ["112%", "0%"],
      duration: 950,
      easing: "easeOutExpo",
      delay: window.anime.stagger(120, { start: 150 }),
    });
    window.anime({
      targets: "#page-home .hero-fade",
      opacity: [0, 1],
      translateY: [18, 0],
      duration: 700,
      easing: "easeOutCubic",
      delay: window.anime.stagger(90, { start: 550 }),
    });
  },
};

/* ---------- MODAL ---------- */
const Modal = {
  isOpen: false,
  lastFocus: null,
  open(html) {
    const root = $("#modal-root");
    if (!this.isOpen) this.lastFocus = document.activeElement;
    root.innerHTML =
      '<div class="modal-backdrop" data-action="modal-close"></div>' +
      '<div class="modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="modal-close" data-action="modal-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      html +
      "</div>";
    root.classList.add("open");
    document.body.classList.add("modal-open");
    this.isOpen = true;
    root.querySelector(".modal").scrollTop = 0;
    const c = root.querySelector(".modal-close");
    if (c) c.focus();
  },
  close(instant) {
    if (!this.isOpen) return;
    this.isOpen = false;
    const root = $("#modal-root");
    root.classList.remove("open");
    document.body.classList.remove("modal-open");
    setTimeout(
      () => {
        if (!this.isOpen) root.innerHTML = "";
      },
      instant ? 0 : 380,
    );
    if (this.lastFocus && this.lastFocus.focus) {
      try {
        this.lastFocus.focus();
      } catch (e) {}
    }
  },
};

/* ---------- MOBILE MENU ---------- */
/* ---------- MOBILE MENU (SIDE DRAWER) ---------- */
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

/* ---------- CART (DEMO + localStorage) ---------- */
const Cart = {
  items: [],
  load() {
    try {
      this.items = JSON.parse(localStorage.getItem(CONFIG.CART_KEY)) || [];
    } catch (e) {
      this.items = [];
    }
    if (!Array.isArray(this.items)) this.items = [];
  },
  sanitize() {
    const before = this.items.length;
    const seen = {};
    this.items = this.items.filter((i) => {
      if (!i || typeof i.id !== "string" || seen[i.id]) return false;
      if (!Store.data || !Store.prod(i.id)) return false;
      if (!Number.isFinite(i.qty) || i.qty < 1) return false;
      seen[i.id] = 1;
      i.qty = clamp(Math.round(i.qty), 1, 99);
      return true;
    });
    if (this.items.length !== before) {
      this.save();
      Toast.show(
        "Một số sản phẩm không còn tồn tại hoặc không hợp lệ đã được bỏ khỏi giỏ.",
        "info",
      );
    }
  },
  save() {
    try {
      localStorage.setItem(CONFIG.CART_KEY, JSON.stringify(this.items));
    } catch (e) {}
  },
  count() {
    return this.items.reduce((s, i) => s + i.qty, 0);
  },
  total() {
    return this.items.reduce((s, i) => {
      const p = Store.prod(i.id);
      return s + (p && Number.isFinite(p.price) ? p.price * i.qty : 0);
    }, 0);
  },
  add(id, qty) {
    qty = clamp(parseInt(qty, 10) || 1, 1, 99);
    const it = this.items.find((i) => i.id === id);
    if (it) it.qty = clamp(it.qty + qty, 1, 99);
    else this.items.push({ id: id, qty: qty });
    this.save();
    this.badge(true);
    this.render();
  },
  setQty(id, qty) {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    const next = clamp(parseInt(qty, 10) || 1, 1, 99);
    if (next === it.qty) return;
    it.qty = next;
    this.save();
    this.badge(true);
    this.render();
    const p = Store.prod(id);
    Toast.show("Đã cập nhật: " + (p ? p.name : id) + " × " + next, "info");
  },
  remove(id) {
    const p = Store.prod(id);
    this.items = this.items.filter((i) => i.id !== id);
    this.save();
    this.badge(true);
    this.render();
    Toast.show(
      "Đã xóa " + (p ? "“" + p.name + "”" : "sản phẩm") + " khỏi giỏ.",
      "info",
    );
  },
  badge(pulse) {
    const b = $("#cart-badge");
    const n = this.count();
    b.textContent = n > 99 ? "99+" : n;
    b.hidden = n === 0;
    if (pulse && hasAnime())
      window.anime({
        targets: "#cart-btn",
        scale: [1.18, 1],
        duration: 420,
        easing: "easeOutBack",
      });
  },
  render() {
    const wrap = $("#cart-items");
    if (!this.items.length) {
      wrap.innerHTML =
        '<div class="cart-empty"><i class="fa-solid fa-basket-shopping"></i>' +
        "<p>Giỏ hàng đang trống.<br>Ghé cửa hàng đặc sản nhé!</p>" +
        '<button type="button" class="btn btn-line btn-sm" data-action="cart-go-shop"><i class="fa-solid fa-store"></i> Quay lại cửa hàng</button></div>';
    } else {
      wrap.innerHTML = this.items
        .map((i) => {
          const p = Store.prod(i.id);
          if (!p) return "";
          const price = Number.isFinite(p.price) ? p.price : 0;
          return (
            '<div class="cart-item">' +
            '<img src="' +
            esc(p.image || CONFIG.FALLBACK_IMG) +
            '" alt="' +
            esc(p.name) +
            '" loading="lazy">' +
            '<div><p class="ci-name">' +
            esc(p.name) +
            '</p><p class="ci-price">' +
            Tpl.price(p.price) +
            "</p>" +
            '<p class="ci-line">Thành tiền: ' +
            money(price * i.qty) +
            "</p>" +
            '<span class="ci-qty">' +
            '<button type="button" data-action="cart-dec" data-id="' +
            esc(p.id) +
            '" aria-label="Giảm"><i class="fa-solid fa-minus"></i></button>' +
            "<span>" +
            i.qty +
            "</span>" +
            '<button type="button" data-action="cart-inc" data-id="' +
            esc(p.id) +
            '" aria-label="Tăng"><i class="fa-solid fa-plus"></i></button>' +
            "</span></div>" +
            '<button type="button" class="ci-remove" data-action="cart-remove" data-id="' +
            esc(p.id) +
            '" aria-label="Xóa"><i class="fa-regular fa-trash-can"></i></button></div>'
          );
        })
        .join("");
    }
    $("#cart-subtotal").textContent = money(this.total());
    const meta = $("#cart-meta");
    if (meta)
      meta.textContent = this.items.length
        ? this.items.length +
          " loại sản phẩm · " +
          this.count() +
          " sản phẩm trong giỏ"
        : "Chưa có sản phẩm";
    const btn = $("#cart-checkout-btn");
    if (btn) btn.disabled = !this.items.length;
  },
  open() {
    this.render();
    $("#cart-drawer").classList.add("open");
    $("#cart-backdrop").classList.add("open");
    document.body.classList.add("cart-open");
  },
  close() {
    $("#cart-drawer").classList.remove("open");
    $("#cart-backdrop").classList.remove("open");
    document.body.classList.remove("cart-open");
  },
};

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

/* ---------- TEMPLATES ---------- */
const Tpl = {
  price(n) {
    return Number.isFinite(n) ? money(n) : "Giá liên hệ";
  },
  regionBadge(r) {
    return (
      '<span class="badge-region ' +
      esc(r) +
      '">' +
      esc(Store.regionName(r)) +
      "</span>"
    );
  },
  verifyBadge(v) {
    const map = {
      verified: ["fa-circle-check", "Đã đối chiếu nguồn"],
      partial: ["fa-circle-half-stroke", "Một phần chưa xác minh"],
      unverified: ["fa-circle-question", "Chưa xác minh"],
    };
    const m = map[v.status] || map.unverified;
    return (
      '<span class="verify-badge v-' +
      esc(v.status) +
      '"><i class="fa-solid ' +
      m[0] +
      '"></i>' +
      m[1] +
      "</span>"
    );
  },
  destCard(d) {
    const cats = d.categories
      .slice(0, 2)
      .map((c) => Store.catName(c))
      .join(" · ");
    const tag = d.tags[0]
      ? '<span class="dc-tag">#' + esc(d.tags[0]) + "</span>"
      : "";
    return (
      '<article class="dest-card" data-reveal>' +
      '<button type="button" class="dc-media" data-action="open-destination" data-id="' +
      esc(d.id) +
      '" aria-label="Xem ' +
      esc(d.name) +
      '">' +
      '<img src="' +
      esc(Store.img(d)) +
      '" alt="' +
      esc(d.images[0] ? d.images[0].alt : d.name) +
      '" loading="lazy" decoding="async">' +
      '<span class="dc-grad"></span>' +
      this.regionBadge(d.region) +
      '<span class="dc-zoom"><i class="fa-solid fa-arrow-right"></i></span></button>' +
      '<div class="dc-body"><span class="dc-cats">' +
      esc(cats) +
      "</span>" +
      '<h3 class="dc-name"><button type="button" data-action="open-destination" data-id="' +
      esc(d.id) +
      '">' +
      esc(d.name) +
      "</button></h3>" +
      "<p>" +
      esc(d.shortDescription) +
      '</p><div class="dc-foot">' +
      tag +
      '<button type="button" class="btn-link" data-action="open-destination" data-id="' +
      esc(d.id) +
      '">Xem chi tiết <i class="fa-solid fa-arrow-right"></i></button></div>' +
      "</div></article>"
    );
  },
  prodCard(p) {
    const img = p.image || CONFIG.FALLBACK_IMG;
    const priceHtml = Number.isFinite(p.price)
      ? money(p.price) +
        "<small>/ " +
        esc(p.unit || "sản phẩm") +
        " · giá minh họa</small>"
      : '<span class="pc-price-na">Giá liên hệ</span>';
    return (
      '<article class="prod-card" data-reveal>' +
      '<button type="button" class="pc-media" data-action="open-product" data-id="' +
      esc(p.id) +
      '" aria-label="Xem ' +
      esc(p.name) +
      '">' +
      '<img src="' +
      esc(img) +
      '" alt="' +
      esc(p.name) +
      '" loading="lazy" decoding="async">' +
      (p.badge ? '<span class="pc-badge">' + esc(p.badge) + "</span>" : "") +
      "</button>" +
      '<div class="pc-body">' +
      (p.origin ? '<span class="pc-origin">' + esc(p.origin) + "</span>" : "") +
      '<h3><button type="button" data-action="open-product" data-id="' +
      esc(p.id) +
      '">' +
      esc(p.name) +
      "</button></h3>" +
      (p.summary ? "<p>" + esc(p.summary) + "</p>" : "") +
      '<div class="pc-foot"><span class="pc-price">' +
      priceHtml +
      "</span>" +
      '<button type="button" class="pc-add" data-action="add-cart" data-id="' +
      esc(p.id) +
      '" aria-label="Thêm vào giỏ"><i class="fa-solid fa-plus"></i></button>' +
      "</div></div></article>"
    );
  },
  itinCard(it) {
    const stops = Store.getDestinationsByItinerary(it.id).length;
    const reg =
      it.region === "both" ? "Đông + Tây" : Store.regionName(it.region);
    return (
      '<article class="itin-row" data-reveal>' +
      '<div class="ir-media"><img src="' +
      esc(it.coverImage) +
      '" alt="' +
      esc(it.title) +
      '" loading="lazy" decoding="async">' +
      '<span class="ic-duration">' +
      it.duration.days +
      " ngày" +
      (it.duration.nights ? " " + it.duration.nights + " đêm" : "") +
      "</span></div>" +
      '<div class="ir-body"><span class="kicker">' +
      esc(reg) +
      "</span><h3>" +
      esc(it.title) +
      "</h3>" +
      "<p>" +
      esc(it.shortDescription) +
      "</p>" +
      '<div class="ir-foot"><span class="ic-meta"><span><i class="fa-solid fa-location-dot"></i>' +
      stops +
      " địa điểm</span>" +
      '<span><i class="fa-regular fa-clock"></i>' +
      it.duration.days +
      "N" +
      (it.duration.nights ? "·" + it.duration.nights + "đ" : "") +
      "</span></span>" +
      '<button type="button" class="btn btn-dark btn-sm" data-action="open-itinerary" data-id="' +
      esc(it.id) +
      '">Xem hành trình <i class="fa-solid fa-arrow-right"></i></button>' +
      "</div></div></article>"
    );
  },
  itinMini(it) {
    const stops = Store.getDestinationsByItinerary(it.id).length;
    return (
      '<article class="itin-card" data-reveal>' +
      '<div class="ic-media"><img src="' +
      esc(it.coverImage) +
      '" alt="' +
      esc(it.title) +
      '" loading="lazy" decoding="async">' +
      '<span class="ic-duration">' +
      it.duration.days +
      " ngày" +
      (it.duration.nights ? " " + it.duration.nights + " đêm" : "") +
      "</span></div>" +
      '<div class="ic-body"><h3>' +
      esc(it.title) +
      "</h3><p>" +
      esc(it.shortDescription) +
      "</p>" +
      '<div class="ic-meta"><span><i class="fa-solid fa-location-dot"></i>' +
      stops +
      " địa điểm</span>" +
      '<span><i class="fa-solid fa-compass"></i>' +
      esc(it.region === "both" ? "Đông + Tây" : Store.regionName(it.region)) +
      "</span></div>" +
      '<button type="button" class="btn-link" data-action="open-itinerary" data-id="' +
      esc(it.id) +
      '">Xem hành trình <i class="fa-solid fa-arrow-right"></i></button>' +
      "</div></article>"
    );
  },
  pageHero(h) {
    return (
      '<div class="page-hero"><img src="' +
      esc(h.image) +
      '" alt="' +
      esc(h.title) +
      '" loading="lazy" decoding="async">' +
      '<div class="container"><span class="kicker kicker--light">' +
      esc(h.kicker) +
      "</span>" +
      "<h1>" +
      esc(h.title) +
      "</h1><p>" +
      esc(h.subtitle) +
      "</p></div></div>"
    );
  },
  empty(msg, resetAction) {
    return (
      '<div class="empty-state"><i class="fa-regular fa-compass"></i><h3>Chưa tìm thấy kết quả</h3><p>' +
      esc(msg) +
      "</p>" +
      (resetAction
        ? '<button type="button" class="btn btn-line" data-action="' +
          esc(resetAction) +
          '"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc</button>'
        : "") +
      "</div>"
    );
  },
  notFound(kind) {
    return (
      '<div class="page-body"><div class="container"><div class="empty-state nf"><i class="fa-solid fa-map-location-dot"></i>' +
      "<h3>Không tìm thấy " +
      esc(kind) +
      "</h3><p>Nội dung này không tồn tại hoặc đã được di chuyển.</p>" +
      '<button type="button" class="btn btn-dark" data-action="goto" data-route="explore"><i class="fa-solid fa-arrow-left"></i> Quay lại Khám phá</button></div></div></div>'
    );
  },
  monthsText(m) {
    return m && m.length ? "Tháng " + m.join(", ") : "Quanh năm";
  },
  vehicleIcon(v) {
    return (
      {
        car: "fa-car",
        motorbike: "fa-motorcycle",
        bicycle: "fa-bicycle",
        walking: "fa-person-walking",
        bus: "fa-bus",
        boat: "fa-ship",
      }[v] || "fa-route"
    );
  },
  vehicleName(v) {
    return (
      {
        car: "Ô tô",
        motorbike: "Xe máy",
        bicycle: "Xe đạp",
        walking: "Đi bộ",
        bus: "Xe buýt",
        boat: "Tàu/thuyền",
      }[v] || v
    );
  },
};

/* ---------- DETAIL MODALS ---------- */
const Details = {
  product(id) {
    const p = Store.prod(id);
    if (!p) return;
    Modal.open(
      '<div class="modal-product"><div class="mp-img"><img src="' +
        esc(p.image) +
        '" alt="' +
        esc(p.name) +
        '"></div>' +
        '<div class="mp-info"><span class="tag">' +
        esc(Store.prodCatLabel(p.category)) +
        "</span><h2>" +
        esc(p.name) +
        "</h2>" +
        '<p class="mp-origin"><i class="fa-solid fa-location-dot"></i>Nguồn gốc: ' +
        esc(p.origin) +
        "</p>" +
        '<p class="mp-desc">' +
        esc(p.description) +
        "</p>" +
        '<p class="mp-price">' +
        Tpl.price(p.price) +
        "<small>/ " +
        esc(p.unit) +
        " - giá minh họa</small></p>" +
        '<span class="status-chip"><i class="fa-solid fa-credit-card"></i> Đặt hàng: chuyển khoản QR / COD</span>' +
        '<div class="qty-row"><span class="qty-stepper"><button type="button" data-action="qty-minus" aria-label="Giảm"><i class="fa-solid fa-minus"></i></button>' +
        '<input id="modal-qty" data-change="modal-qty" type="number" value="1" min="1" max="99" inputmode="numeric" aria-label="Số lượng">' +
        '<button type="button" data-action="qty-plus" aria-label="Tăng"><i class="fa-solid fa-plus"></i></button></span>' +
        '<button type="button" class="btn btn-primary" data-action="add-cart" data-id="' +
        esc(p.id) +
        '"><i class="fa-solid fa-bag-shopping"></i> Thêm vào giỏ</button></div>' +
        '<p class="mp-note"><i class="fa-solid fa-circle-info"></i>Giỏ hàng lưu trên trình duyệt của bạn. Mở giỏ hàng để đặt hàng qua chuyển khoản QR hoặc thanh toán khi nhận hàng (COD). Giá hiển thị là giá minh họa.</p></div></div>',
    );
  },
  login() {
    AuthUI.open("login");
  },
};

/* ---------- PAGE: HOME ---------- */
const HomePage = {
  title: "Trang chủ",
  build(el) {
    const D = Store.data,
      H = D.home;
    const lines = H.hero.titleLines
      .map(
        (l, i) =>
          '<span class="line"><span class="line-inner" id="line-upper">' +
          (i === H.hero.titleLines.length - 1
            ? "<em>" + esc(l) + "</em>"
            : esc(l)) +
          "</span></span>",
      )
      .join("");
    const marquee = H.marquee
      .map((m) => "<span>" + esc(m) + "</span>")
      .join("");
    const feats = Store.featured()
      .slice(0, H.featured.limit || 6)
      .map((d) => Tpl.destCard(d))
      .join("");
    const itins = H.itinerariesSection.ids
      .map((id) => Store.itin(id))
      .filter(Boolean)
      .map((i) => Tpl.itinMini(i))
      .join("");
    const prods = H.productsSection.ids
      .map((id) => Store.prod(id))
      .filter(Boolean)
      .map((p) => Tpl.prodCard(p))
      .join("");
    const stats = H.intro.stats
      .map(
        (s) =>
          '<div class="stat" data-reveal><strong>' +
          esc(s.value) +
          (s.unit ? "<i>" + esc(s.unit) + "</i>" : "") +
          "</strong><span>" +
          esc(s.label) +
          "</span></div>",
      )
      .join("");
    const regions = D.regions
      .map((r) => {
        const count = Store.countByRegion(r.id);
        return (
          '<div class="duo-panel"><img src="' +
          esc(r.image) +
          '" alt="' +
          esc(r.name) +
          '" loading="lazy" decoding="async">' +
          '<span class="duo-tag">' +
          esc(r.id === "east" ? "Phía Đông · Biển" : "Phía Tây · Rừng") +
          "</span>" +
          '<div class="duo-body"><h3><span>' +
          esc(r.tag) +
          " · " +
          count +
          " địa điểm</span>" +
          esc(r.name) +
          "</h3>" +
          "<p>" +
          esc(r.description) +
          '</p><ul class="duo-highlights">' +
          r.highlights.map((h) => "<li>" + esc(h) + "</li>").join("") +
          "</ul>" +
          '<button type="button" class="btn btn-ghost" data-action="goto" data-route="explore" data-region="' +
          esc(r.id) +
          '">Khám phá ' +
          esc(r.name) +
          ' <i class="fa-solid fa-arrow-right"></i></button></div></div>'
        );
      })
      .join("");
    el.innerHTML =
      '<div class="hero"><div class="hero-media"><img src="' +
      esc(H.hero.image) +
      '" alt="Đảo Lý Sơn nhìn từ trên cao" fetchpriority="high" decoding="async"></div>' +
      '<div class="hero-overlay"></div><span class="hero-side notranslate">Quảng Ngãi · Việt Nam</span>' +
      '<div class="hero-content"><span class="kicker kicker--light hero-kicker hero-fade">' +
      esc(H.hero.kicker) +
      "</span>" +
      '<h1 class="hero-title notranslate">' +
      lines +
      '</h1><p class="hero-sub hero-fade">' +
      esc(H.hero.subtitle) +
      "</p>" +
      '<div class="hero-ctas hero-fade"><button type="button" class="btn btn-primary" data-action="goto" data-route="explore">Khám phá ngay <i class="fa-solid fa-arrow-right"></i></button>' +
      '<button type="button" class="btn btn-ghost" data-action="goto" data-route="map"><i class="fa-solid fa-map-location-dot"></i> Khám phá bản đồ</button></div></div>' +
      '<svg class="hero-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0,58 C240,88 480,18 720,44 C960,70 1200,28 1440,54 L1440,90 L0,90 Z" fill="currentColor"></path></svg>' +
      '<div class="hero-meta"><div class="hero-meta-inner"><button type="button" class="scroll-cue" data-action="scroll-down"><span class="cue-track"></span>Cuộn để khám phá</button>' +
      '<span class="hero-coords">' +
      esc(H.hero.coords) +
      '</span><div class="hero-regions"><span><i class="fa-solid fa-water"></i> Đông · Biển đảo</span><span><i class="fa-solid fa-mountain-sun"></i> Tây · Đại ngàn</span></div></div></div></div>' +
      '<div class="marquee" aria-hidden="true"><div class="marquee-track">' +
      marquee +
      marquee +
      "</div></div>" +
      '<section class="section" id="home-intro"><div class="container"><div class="intro-grid">' +
      '<div class="intro-copy" data-reveal><span class="kicker">' +
      esc(H.intro.kicker) +
      '</span><h2 class="sec-title">' +
      H.intro.title +
      "</h2>" +
      '<p class="intro-lead">' +
      esc(H.intro.lead) +
      "</p>" +
      H.intro.paragraphs.map((p) => "<p>" + esc(p) + "</p>").join("") +
      "</div>" +
      '<div class="intro-media"><figure class="im-a" data-reveal><img src="' +
      esc(H.intro.images[0].src) +
      '" alt="' +
      esc(H.intro.images[0].alt) +
      '" loading="lazy"><figcaption>' +
      esc(H.intro.images[0].caption) +
      "</figcaption></figure>" +
      '<figure class="im-b" data-reveal><img src="' +
      esc(H.intro.images[1].src) +
      '" alt="' +
      esc(H.intro.images[1].alt) +
      '" loading="lazy"><figcaption>' +
      esc(H.intro.images[1].caption) +
      "</figcaption></figure></div>" +
      '<div class="stats-row" data-reveal-grid>' +
      stats +
      '</div><div class="pull-quote" data-reveal><p>' +
      esc(H.intro.quote) +
      "</p></div></div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">' +
      esc(H.featured.kicker) +
      '</span><h2 class="sec-title">' +
      H.featured.title +
      "</h2></div>" +
      '<button type="button" class="btn btn-line" data-action="goto" data-route="explore">Xem tất cả địa điểm <i class="fa-solid fa-arrow-right"></i></button></div>' +
      '<div class="feat-grid" data-reveal-grid>' +
      feats +
      "</div></div></section>" +
      '<section class="duo-section"><div class="container"><div class="section-head"><div><span class="kicker kicker--light">' +
      esc(H.regionsSection.kicker) +
      '</span><h2 class="sec-title">' +
      esc(H.regionsSection.title) +
      "</h2>" +
      '<p class="sec-sub">Số địa điểm cập nhật theo dữ liệu thực tế. Rê chuột hoặc chạm vào từng miền để cảm nhận.</p></div></div><div class="duo" data-reveal>' +
      regions +
      "</div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">' +
      esc(H.itinerariesSection.kicker) +
      '</span><h2 class="sec-title">' +
      H.itinerariesSection.title +
      "</h2></div>" +
      '<button type="button" class="btn btn-line" data-action="goto" data-route="itineraries">Tất cả lịch trình <i class="fa-solid fa-arrow-right"></i></button></div>' +
      '<div class="itin-mini-grid" data-reveal-grid>' +
      itins +
      "</div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">' +
      esc(H.productsSection.kicker) +
      '</span><h2 class="sec-title">' +
      H.productsSection.title +
      "</h2>" +
      '<p class="sec-sub">Giá minh họa · đặt hàng qua chuyển khoản QR hoặc thanh toán khi nhận hàng.</p></div>' +
      '<button type="button" class="btn btn-line" data-action="goto" data-route="shop">Ghé cửa hàng <i class="fa-solid fa-arrow-right"></i></button></div>' +
      '<div class="prod-grid" data-reveal-grid>' +
      prods +
      "</div></div></section>" +
      '<section class="cta-band"><div class="container cta-inner"><div data-reveal><h2>' +
      H.cta.title +
      "</h2><p>" +
      esc(H.cta.text) +
      "</p></div>" +
      '<div class="cta-actions" data-reveal><button type="button" class="btn btn-sand" data-action="goto" data-route="explore">Bắt đầu khám phá <i class="fa-solid fa-arrow-right"></i></button>' +
      '<button type="button" class="btn btn-ghost" data-action="goto" data-route="itineraries">Xem lịch trình</button></div></div></section>';
  },
  onShow() {},
};

/* ---------- PAGE: EXPLORE ---------- */
const ExplorePage = {
  title: "Khám phá",
  state: {
    query: "",
    region: "all",
    categories: [],
    season: "all",
    suitable: [],
    sort: "featured",
    view: "grid",
    shown: 9,
  },
  build(el) {
    const D = Store.data;
    this.state.shown = D.explore.pageSize;
    const regionCards = D.regions
      .map(
        (r) =>
          '<button type="button" class="region-card rc-' +
          esc(r.id) +
          '" data-action="explore-region" data-region="' +
          esc(r.id) +
          '">' +
          '<img src="' +
          esc(r.image) +
          '" alt="' +
          esc(r.name) +
          '" loading="lazy"><span class="rc-grad"></span>' +
          '<span class="rc-body"><strong>' +
          esc(r.name) +
          "</strong><em>" +
          esc(r.tag) +
          '</em><span class="rc-count" data-count-region="' +
          esc(r.id) +
          '"></span></span>' +
          '<span class="rc-check"><i class="fa-solid fa-check"></i></span></button>',
      )
      .join("");
    const catChips = D.categories
      .map(
        (c) =>
          '<button type="button" class="chip" data-action="explore-cat" data-cat="' +
          esc(c.id) +
          '"><i class="' +
          esc(c.icon) +
          '"></i>' +
          esc(c.name) +
          "</button>",
      )
      .join("");
    const seasonChips = D.seasons
      .map(
        (s) =>
          '<button type="button" class="chip" data-action="explore-season" data-season="' +
          esc(s.id) +
          '">' +
          esc(s.name) +
          "</button>",
      )
      .join("");
    const suitChips = D.suitability
      .map(
        (s) =>
          '<button type="button" class="chip" data-action="explore-suit" data-suit="' +
          esc(s.id) +
          '"><i class="' +
          esc(s.icon) +
          '"></i>' +
          esc(s.name) +
          "</button>",
      )
      .join("");
    el.innerHTML =
      Tpl.pageHero(D.explore.hero) +
      '<div class="container explore-regions" data-reveal-grid>' +
      regionCards +
      '<button type="button" class="region-all" data-action="explore-region" data-region="all"><i class="fa-solid fa-border-all"></i> Tất cả khu vực</button></div>' +
      '<div class="toolbar"><div class="container toolbar-inner">' +
      '<div class="toolbar-row"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i>' +
      '<input type="search" data-input="explore-search" placeholder="Tìm địa điểm… (ly son, mang den, dong muoi)" aria-label="Tìm địa điểm">' +
      '<button type="button" class="search-clear" data-action="explore-clear" aria-label="Xóa từ khóa" hidden><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="select-wrap"><select data-change="explore-sort" aria-label="Sắp xếp">' +
      '<option value="featured">Nổi bật trước</option><option value="name-asc">Tên A → Z</option><option value="name-desc">Tên Z → A</option>' +
      '<option value="east">Khu vực Đông</option><option value="west">Khu vực Tây</option></select></div>' +
      '<div class="view-toggle" role="group" aria-label="Kiểu hiển thị"><button type="button" data-action="explore-view" data-view="grid" class="active" aria-label="Lưới"><i class="fa-solid fa-table-cells"></i></button>' +
      '<button type="button" data-action="explore-view" data-view="list" aria-label="Danh sách"><i class="fa-solid fa-list"></i></button></div>' +
      '<button type="button" class="btn btn-line btn-sm filter-toggle" data-action="explore-filters-toggle"><i class="fa-solid fa-sliders"></i> Bộ lọc <span class="filter-count" hidden></span></button></div>' +
      '<div class="explore-filters" id="explore-filters">' +
      '<div class="filter-group"><span class="filter-label">Danh mục</span><div class="chips-row" id="explore-cats">' +
      catChips +
      "</div></div>" +
      '<div class="filter-group"><span class="filter-label">Thời điểm</span><div class="chips-row" id="explore-seasons"><button type="button" class="chip active" data-action="explore-season" data-season="all">Quanh năm</button>' +
      seasonChips +
      "</div></div>" +
      '<div class="filter-group"><span class="filter-label">Phù hợp</span><div class="chips-row" id="explore-suit">' +
      suitChips +
      "</div></div>" +
      "</div></div></div>" +
      '<div class="page-body"><div class="container">' +
      '<p class="count-note" id="explore-count"></p><div id="explore-grid" class="grid-dest" data-reveal-grid></div>' +
      '<div class="load-more-wrap" id="explore-more-wrap"><button type="button" class="btn btn-dark" data-action="explore-more" id="explore-more">Tải thêm <i class="fa-solid fa-angles-down"></i></button></div>' +
      "</div></div>";
  },
  syncControls() {
    const s = this.state;
    const inp = $('[data-input="explore-search"]');
    if (inp && inp.value !== s.query) inp.value = s.query;
    const clr = $(".search-clear");
    if (clr) clr.hidden = !s.query;
    $$(".region-card").forEach((c) =>
      c.classList.toggle("active", c.dataset.region === s.region),
    );
    $(".region-all").classList.toggle("active", s.region === "all");
    $$("#explore-cats .chip").forEach((c) =>
      c.classList.toggle("active", s.categories.indexOf(c.dataset.cat) >= 0),
    );
    $$("#explore-seasons .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.season === s.season),
    );
    $$("#explore-suit .chip").forEach((c) =>
      c.classList.toggle("active", s.suitable.indexOf(c.dataset.suit) >= 0),
    );
    const sel = $('[data-change="explore-sort"]');
    if (sel) sel.value = s.sort;
    $$(".view-toggle button").forEach((b) =>
      b.classList.toggle("active", b.dataset.view === s.view),
    );
    $$("[data-count-region]").forEach((el) => {
      el.textContent =
        Store.countByRegion(el.dataset.countRegion) + " địa điểm";
    });
    const n =
      s.categories.length + s.suitable.length + (s.season !== "all" ? 1 : 0);
    const badge = $(".filter-count");
    if (badge) {
      badge.textContent = n;
      badge.hidden = !n;
    }
  },
  update() {
    const s = this.state;
    const list = Store.sortDestinations(Store.filterDestinations(s), s.sort);
    const slice = list.slice(0, s.shown);
    const grid = $("#explore-grid");
    grid.className = s.view === "list" ? "dest-list" : "grid-dest";
    grid.innerHTML = slice.length
      ? slice.map((d) => Tpl.destCard(d)).join("")
      : Tpl.empty("Thử từ khóa khác hoặc bỏ bớt bộ lọc.", "explore-reset");
    $("#explore-count").innerHTML =
      "Hiển thị <strong>" +
      slice.length +
      "</strong> / " +
      list.length +
      " địa điểm" +
      (s.region !== "all" ? " · " + esc(Store.regionName(s.region)) : "");
    const rest = list.length - slice.length;
    $("#explore-more-wrap").hidden = rest <= 0;
    if (rest > 0)
      $("#explore-more").innerHTML =
        "Tải thêm " +
        Math.min(rest, Store.data.explore.pageSize) +
        ' địa điểm <i class="fa-solid fa-angles-down"></i>';
    Reveal.bind(grid);
    Translator.scheduleRefresh();
  },
  onShow() {
    this.syncControls();
    this.update();
  },
};

/* ---------- MAP: STYLE GUARD (chuẩn hoá expression, chặn lỗi null) ---------- */
const StyleGuard = {
  OPS: new Set([
    "let",
    "var",
    "literal",
    "array",
    "boolean",
    "collator",
    "format",
    "image",
    "number",
    "number-format",
    "object",
    "string",
    "to-boolean",
    "to-color",
    "to-number",
    "to-string",
    "typeof",
    "case",
    "coalesce",
    "match",
    "interpolate",
    "interpolate-hcl",
    "interpolate-lab",
    "step",
    "at",
    "get",
    "has",
    "in",
    "index-of",
    "length",
    "slice",
    "!",
    "!=",
    "<",
    "<=",
    "==",
    ">",
    ">=",
    "all",
    "any",
    "within",
    "intersects",
    "^",
    "%",
    "*",
    "+",
    "-",
    "/",
    "abs",
    "acos",
    "asin",
    "atan",
    "ceil",
    "cos",
    "distance",
    "e",
    "floor",
    "ln",
    "ln2",
    "log10",
    "log2",
    "max",
    "min",
    "pi",
    "round",
    "sin",
    "sqrt",
    "tan",
    "accumulated",
    "geometry-type",
    "id",
    "line-progress",
    "properties",
    "zoom",
    "heatmap-density",
    "concat",
    "downcase",
    "is-supported-script",
    "resolved-locale",
    "upcase",
    "rgb",
    "rgba",
    "config",
  ]),

  // Toán tử ép mọi đối số về number
  NUM_OPS: new Set([
    "+",
    "-",
    "*",
    "/",
    "%",
    "^",
    "abs",
    "acos",
    "asin",
    "atan",
    "ceil",
    "cos",
    "floor",
    "ln",
    "log10",
    "log2",
    "max",
    "min",
    "round",
    "sin",
    "sqrt",
    "tan",
    "rgb",
    "rgba",
    "number-format",
  ]),

  // Thuộc tính layout/paint có kiểu number
  NUM_PROPS: new Set([
    "fill-sort-key",
    "circle-sort-key",
    "line-sort-key",
    "symbol-sort-key",
    "icon-size",
    "icon-rotate",
    "icon-padding",
    "text-size",
    "text-max-width",
    "text-line-height",
    "text-letter-spacing",
    "text-max-angle",
    "text-rotate",
    "text-padding",
    "symbol-spacing",
    "symbol-z-offset",
    "line-width",
    "line-gap-width",
    "line-offset",
    "line-blur",
    "circle-radius",
    "circle-blur",
    "circle-stroke-width",
    "fill-extrusion-height",
    "fill-extrusion-base",
    "fill-extrusion-edge-radius",
    "heatmap-radius",
    "heatmap-weight",
    "heatmap-intensity",
    "raster-brightness-min",
    "raster-brightness-max",
    "raster-saturation",
    "raster-contrast",
    "raster-hue-rotate",
    "hillshade-illumination-direction",
    "hillshade-exaggeration",
    "background-opacity",
    "fill-opacity",
    "line-opacity",
    "circle-opacity",
    "circle-stroke-opacity",
    "icon-opacity",
    "text-opacity",
    "icon-halo-width",
    "icon-halo-blur",
    "text-halo-width",
    "text-halo-blur",
    "fill-extrusion-opacity",
    "heatmap-opacity",
    "raster-opacity",
  ]),

  patched: 0,
  _cache: null,

  _expr(v) {
    return Array.isArray(v) && typeof v[0] === "string" && this.OPS.has(v[0]);
  },

  _rebuild(op, args, src) {
    const out = [op].concat(args);
    if (out.length === src.length && out.every((v, i) => v === src[i]))
      return src;
    return out;
  },

  /* num = true nghĩa là ngữ cảnh đang bắt buộc kiểu number */
  guard(expr, num) {
    if (!this._expr(expr)) return expr;
    const op = expr[0];

    if (op === "literal") return expr;

    if (op === "get" || op === "var") return num ? ["coalesce", expr, 0] : expr;

    if (op === "number" || op === "to-number") {
      const args = expr.slice(1).map((a) => this.guard(a, false));
      if (typeof args[args.length - 1] !== "number") args.push(0);
      return this._rebuild(op, args, expr);
    }

    if (op === "coalesce") {
      const args = expr.slice(1).map((a) => this.guard(a, false));
      if (num && typeof args[args.length - 1] !== "number") args.push(0);
      return this._rebuild(op, args, expr);
    }

    if (op === "step") {
      const args = [this.guard(expr[1], true)];
      for (let i = 2; i < expr.length; i++)
        args.push(i % 2 === 0 ? this.guard(expr[i], num) : expr[i]);
      return this._rebuild(op, args, expr);
    }

    if (
      op === "interpolate" ||
      op === "interpolate-hcl" ||
      op === "interpolate-lab"
    ) {
      const args = [expr[1], this.guard(expr[2], true)];
      for (let i = 3; i < expr.length; i++)
        args.push(i % 2 === 1 ? expr[i] : this.guard(expr[i], num));
      return this._rebuild(op, args, expr);
    }

    if (op === "match") {
      let numeric = false;
      for (let i = 2; i < expr.length - 1; i += 2) {
        const l = expr[i];
        if (
          typeof l === "number" ||
          (Array.isArray(l) && l.some((x) => typeof x === "number"))
        )
          numeric = true;
      }
      const args = [this.guard(expr[1], numeric)];
      for (let i = 2; i < expr.length; i++) {
        const isLabel = i % 2 === 0 && i < expr.length - 1;
        args.push(isLabel ? expr[i] : this.guard(expr[i], num));
      }
      return this._rebuild(op, args, expr);
    }

    if (op === "case") {
      const args = [];
      for (let i = 1; i < expr.length; i++)
        args.push(this.guard(expr[i], i === expr.length - 1 ? num : false));
      return this._rebuild(op, args, expr);
    }

    if (op === "let") {
      const args = [];
      for (let i = 1; i < expr.length - 1; i += 2)
        args.push(expr[i], expr[i + 1]);
      args.push(this.guard(expr[expr.length - 1], num));
      return this._rebuild(op, args, expr);
    }

    if (op === "at")
      return this._rebuild(op, [this.guard(expr[1], true), expr[2]], expr);

    if (op === "<" || op === "<=" || op === ">" || op === ">=")
      return this._rebuild(
        op,
        [
          this.guard(expr[1], typeof expr[2] === "number"),
          this.guard(expr[2], typeof expr[1] === "number"),
        ],
        expr,
      );

    if (this.NUM_OPS.has(op))
      return this._rebuild(
        op,
        expr.slice(1).map((a) => this.guard(a, true)),
        expr,
      );

    return this._rebuild(
      op,
      expr.slice(1).map((a) => this.guard(a, false)),
      expr,
    );
  },

  sanitize(style) {
    if (!style || !Array.isArray(style.layers)) return style;
    let n = 0;
    style.layers.forEach((layer) => {
      ["layout", "paint"].forEach((bucket) => {
        const props = layer[bucket];
        if (!props) return;
        Object.keys(props).forEach((key) => {
          const val = props[key];
          if (!Array.isArray(val)) return;
          const next = this.guard(val, this.NUM_PROPS.has(key));
          if (next !== val) {
            props[key] = next;
            n++;
          }
        });
      });
      if (Array.isArray(layer.filter)) {
        const f = this.guard(layer.filter, false);
        if (f !== layer.filter) {
          layer.filter = f;
          n++;
        }
      }
    });
    this.patched = n;
    return style;
  },

  /* Đưa sprite/glyphs/tiles về URL tuyệt đối vì style được nạp dạng object */
  absolutize(style, base) {
    const abs = (u) => {
      if (typeof u !== "string" || /^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
      try {
        return new URL(u, base).href;
      } catch (e) {
        return u;
      }
    };
    if (typeof style.glyphs === "string") style.glyphs = abs(style.glyphs);
    if (typeof style.sprite === "string") style.sprite = abs(style.sprite);
    else if (Array.isArray(style.sprite))
      style.sprite = style.sprite.map((s) =>
        typeof s === "string"
          ? abs(s)
          : Object.assign({}, s, { url: abs(s.url) }),
      );
    Object.keys(style.sources || {}).forEach((k) => {
      const s = style.sources[k];
      if (!s) return;
      if (typeof s.url === "string") s.url = abs(s.url);
      if (Array.isArray(s.tiles)) s.tiles = s.tiles.map(abs);
    });
    return style;
  },

  async load(url) {
    if (this._cache && this._cache.url === url)
      return JSON.parse(this._cache.json);
    try {
      const res = await fetch(url, { mode: "cors", credentials: "omit" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const style = this.sanitize(this.absolutize(await res.json(), url));
      this._cache = { url: url, json: JSON.stringify(style) };
      return JSON.parse(this._cache.json);
    } catch (err) {
      // Không tiền xử lý được thì vẫn chạy bản đồ với URL gốc
      console.warn("[map] Không tiền xử lý được style nền, dùng URL gốc:", err);
      return url;
    }
  },

  isExpressionError(err) {
    const m = String((err && err.message) || err || "");
    return /to be of type|Cannot compare|Could not parse|Expected arguments/i.test(
      m,
    );
  },
};

/* ---------- MAP: MARKERS / CLUSTER / POPUP ---------- */
const MapMarkers = {
  SRC: "qn-points",
  ready: false,
  popup: null,
  hoverId: null,
  // Font Awesome 6 Free Solid (codepoint) - vẽ pin bằng canvas, không thêm thư viện
  CAT_ICON: {
    island: "\uf773",
    beach: "\uf5ca",
    mountain: "\uf6fc",
    waterfall: "\uf773",
    lake: "\uf043",
    historical: "\uf66f",
    cultural: "\uf630",
    spiritual: "\uf67f",
    ecotourism: "\uf06c",
    village: "\uf015",
    food: "\uf2e7",
  },
  valid(d) {
    const c = d.coordinates;
    return !!(
      d.id &&
      c &&
      typeof c.lat === "number" &&
      typeof c.lng === "number" &&
      isFinite(c.lat) &&
      isFinite(c.lng) &&
      (d.region === "east" || d.region === "west") &&
      MapPage.inBounds(c.lng, c.lat)
    );
  },
  all() {
    return Store.data.destinations.filter((d) => this.valid(d));
  },
  geojson(list) {
    return {
      type: "FeatureCollection",
      features: list.map((d) => ({
        type: "Feature",
        properties: {
          id: d.id,
          name: d.name,
          region: d.region,
          cat: this.CAT_ICON[d.category]
            ? d.category
            : d.categories.find((c) => this.CAT_ICON[c]) || "ecotourism",
        },
        geometry: {
          type: "Point",
          coordinates: [d.coordinates.lng, d.coordinates.lat],
        },
      })),
    };
  },
  async addIcons(map) {
    if (!document.fonts || !document.fonts.load) return false;
    try {
      await document.fonts.load('900 24px "Font Awesome 6 Free"');
    } catch (e) {
      return false;
    }
    if (!document.fonts.check('900 15px "Font Awesome 6 Free"')) return false;
    const colors = { east: "#438d83", west: "#bd7954" };
    let ok = true;
    Object.keys(this.CAT_ICON).forEach((cat) => {
      ["east", "west"].forEach((region) => {
        const id = "qn-pin-" + region + "-" + cat;
        if (map.hasImage(id)) return;
        const cv = document.createElement("canvas");
        cv.width = 84;
        cv.height = 100;
        const g = cv.getContext("2d");
        g.scale(2, 2);
        g.beginPath();
        g.moveTo(21, 48);
        g.quadraticCurveTo(5, 32, 4, 20);
        g.arc(21, 19, 17, Math.PI, 0, false);
        g.quadraticCurveTo(37, 32, 21, 48);
        g.closePath();
        g.fillStyle = colors[region];
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = "#fff";
        g.stroke();
        g.fillStyle = "#fff";
        g.font = '900 15px "Font Awesome 6 Free"';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(this.CAT_ICON[cat], 21, 19);
        try {
          map.addImage(id, g.getImageData(0, 0, 84, 100), { pixelRatio: 2 });
        } catch (e) {
          ok = false;
        }
      });
    });
    return ok;
  },
  styleFont(map) {
    const layers = (map.getStyle() || {}).layers || [];
    for (let i = 0; i < layers.length; i++) {
      const f = layers[i].layout && layers[i].layout["text-font"];
      if (Array.isArray(f) && f.length && typeof f[0] === "string") return f;
    }
    return ["Noto Sans Regular"];
  },
  async setup(map) {
    this.popup = null;
    this.hoverId = null;

    const iconsOk = await this.addIcons(map);
    const NONE = "__none__";
    this.NONE = NONE;

    const regionColor = [
      "match",
      ["coalesce", ["get", "region"], ""],
      "east",
      "#438d83",
      "west",
      "#bd7954",
      "#5c6f69",
    ];
    // Assertion có fallback → không bao giờ ném lỗi khi thiếu point_count
    const count = ["number", ["get", "point_count"], 0];

    map.addSource(this.SRC, {
      type: "geojson",
      data: this.geojson([]),
      cluster: true,
      clusterRadius: 46,
      clusterMaxZoom: 13,
    });

    map.addLayer({
      id: "qn-hover",
      type: "circle",
      source: this.SRC,
      filter: ["==", ["get", "id"], NONE],
      paint: {
        "circle-radius": 15,
        "circle-color": regionColor,
        "circle-opacity": 0.22,
      },
    });

    map.addLayer({
      id: "qn-halo",
      type: "circle",
      source: this.SRC,
      filter: ["==", ["get", "id"], NONE],
      paint: {
        "circle-radius": 19,
        "circle-color": regionColor,
        "circle-opacity": 0.3,
      },
    });

    map.addLayer({
      id: "qn-dot",
      type: "circle",
      source: this.SRC,
      filter: ["!", ["has", "point_count"]],
      layout: { visibility: iconsOk ? "none" : "visible" },
      paint: {
        "circle-radius": 8,
        "circle-color": regionColor,
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#fff",
      },
    });

    map.addLayer({
      id: "qn-clusters",
      type: "circle",
      source: this.SRC,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": ["step", count, "#438d83", 5, "#2f6d64", 10, "#173f37"],
        "circle-radius": ["step", count, 16, 5, 20, 10, 24],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff",
      },
    });

    map.addLayer({
      id: "qn-count",
      type: "symbol",
      source: this.SRC,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["coalesce", ["get", "point_count_abbreviated"], ""],
        "text-font": this.styleFont(map),
        "text-size": 12,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: { "text-color": "#fff" },
    });

    if (iconsOk) {
      map.addLayer({
        id: "qn-pins",
        type: "symbol",
        source: this.SRC,
        filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": [
            "concat",
            "qn-pin-",
            ["coalesce", ["get", "region"], "east"],
            "-",
            ["coalesce", ["get", "cat"], "ecotourism"],
          ],
          "icon-size": 0.78,
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    }

    this.bind(map);
    this.ready = true;
  },
  bind(map) {
    const NONE = this.NONE || "__none__";
    const pointLayers = ["qn-pins", "qn-dot"];
    map.on("click", "qn-clusters", (e) => {
      const f = map.queryRenderedFeatures(e.point, {
        layers: ["qn-clusters"],
      })[0];
      if (!f) return;
      map
        .getSource(this.SRC)
        .getClusterExpansionZoom(f.properties.cluster_id, (err, z) => {
          if (!err)
            map.easeTo({
              center: f.geometry.coordinates,
              zoom: z,
              duration: REDUCED ? 0 : 600,
            });
        });
    });
    pointLayers.forEach((layer) => {
      map.on("click", layer, (e) => {
        const f = e.features && e.features[0];
        if (f) MapPage.focus(f.properties.id, true);
      });
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mousemove", layer, (e) => {
        const id = e.features && e.features[0] && e.features[0].properties.id;
        if (id && id !== this.hoverId) {
          this.hoverId = id;
          map.setFilter("qn-hover", ["==", ["get", "id"], id]);
        }
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
        this.hoverId = null;
        map.setFilter("qn-hover", ["==", ["get", "id"], NONE]);
      });
    });
    map.on("mouseenter", "qn-clusters", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "qn-clusters", () => {
      map.getCanvas().style.cursor = "";
    });
  },
  update(map, list) {
    if (!this.ready) return;
    const NONE = this.NONE || "__none__";
    map.getSource(this.SRC).setData(this.geojson(list));
    map.setFilter("qn-hover", ["==", ["get", "id"], NONE]);
    if (
      MapPage.state.selectedId &&
      !list.some((d) => d.id === MapPage.state.selectedId)
    )
      MapPage.clearSelection();
  },
  deselect() {
    const map = MapPage.map;
    if (!map || !this.ready) return;
    map.setFilter("qn-halo", ["==", ["get", "id"], this.NONE || "__none__"]);
    if (map.getLayer("qn-pins"))
      map.setLayoutProperty("qn-pins", "icon-size", 0.78);
    this.closePopup();
  },
  select(id) {
    const map = MapPage.map,
      d = Store.dest(id);
    if (!map || !this.ready || !d) return;
    map.setFilter("qn-halo", ["==", ["get", "id"], id]);
    if (map.getLayer("qn-pins"))
      map.setLayoutProperty("qn-pins", "icon-size", [
        "case",
        ["==", ["get", "id"], id],
        0.95,
        0.78,
      ]);
    this.showPopup(d);
  },
  showPopup(d) {
    this.closePopup();
    const cats = (d.categories || [])
      .slice(0, 2)
      .map((c) => Store.catName(c))
      .join(" · ");
    this.popup = new maplibregl.Popup({ maxWidth: "300px", offset: 42 })
      .setLngLat([d.coordinates.lng, d.coordinates.lat])
      .setHTML(
        '<div class="map-pop"><img src="' +
          esc(Store.img(d)) +
          '" alt="' +
          esc(d.name) +
          '" loading="lazy">' +
          '<div class="map-pop-body"><span class="map-pop-cat">' +
          esc(cats) +
          "</span>" +
          "<h3>" +
          esc(d.name) +
          "</h3><p>" +
          esc(d.shortDescription) +
          "</p>" +
          '<div class="map-pop-actions">' +
          '<button type="button" class="btn btn-dark btn-sm" data-action="open-destination" data-id="' +
          esc(d.id) +
          '">Chi tiết</button>' +
          '<button type="button" class="btn btn-line btn-sm" data-action="map-directions" data-id="' +
          esc(d.id) +
          '"><i class="fa-solid fa-diamond-turn-right"></i> Chỉ đường</button>' +
          "</div></div></div>",
      )
      .addTo(MapPage.map);
    this.popup.on("close", () => {
      if (MapPage.state.selectedId === d.id) MapPage.clearSelection();
    });
  },
  closePopup() {
    const p = this.popup;
    this.popup = null;
    if (p) p.remove();
  },
};

/* ---------- MAP: GEOLOCATION (chỉ xin quyền khi bấm nút) ---------- */
const MapLocator = {
  coords: null, // chỉ giữ trong RAM, không localStorage
  marker: null,
  busy: false,
  locate(onSuccess) {
    if (this.busy) return;
    if (!("geolocation" in navigator)) {
      Toast.show("Trình duyệt của bạn không hỗ trợ định vị.", "error");
      return;
    }
    if (!window.isSecureContext) {
      Toast.show("Định vị cần chạy trên HTTPS (hoặc localhost).", "error");
      return;
    }
    this.busy = true;
    const btn = $("#map-locate-btn");
    if (btn) btn.classList.add("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.busy = false;
        if (btn) btn.classList.remove("locating");
        this.coords = { lng: pos.coords.longitude, lat: pos.coords.latitude };
        if (MapPage.inBounds(this.coords.lng, this.coords.lat)) {
          this.showMarker();
          MapPage.map.flyTo({
            center: [this.coords.lng, this.coords.lat],
            zoom: 14,
            duration: REDUCED ? 0 : 1200,
          });
          Toast.show("Đã xác định vị trí của bạn.", "success");
        } else {
          Toast.show(
            "Vị trí của bạn nằm ngoài phạm vi bản đồ Quảng Ngãi - vẫn có thể dùng làm điểm xuất phát.",
            "info",
          );
        }
        if (typeof onSuccess === "function") onSuccess(this.coords);
      },
      (err) => {
        this.busy = false;
        if (btn) btn.classList.remove("locating");
        const msg =
          err.code === 1
            ? "Bạn chưa cấp quyền truy cập vị trí. Bạn vẫn có thể khám phá bản đồ bình thường."
            : "Không thể xác định vị trí hiện tại. Vui lòng thử lại.";
        Toast.show(msg, err.code === 1 ? "info" : "error");
        const el = $("#map-route-geo-status");
        if (el) el.textContent = msg;
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  },
  showMarker() {
    const map = MapPage.map;
    if (!map || !this.coords) return;
    if (!this.marker) {
      const el = document.createElement("div");
      el.className = "map-user-marker";
      el.innerHTML =
        '<span class="um-ring"></span><span class="um-dot"></span>';
      this.marker = new maplibregl.Marker({ element: el })
        .setLngLat([this.coords.lng, this.coords.lat])
        .addTo(map);
    } else this.marker.setLngLat([this.coords.lng, this.coords.lat]);
  },
};

/* ---------- MAP: DIRECTIONS (ORS Standard) ---------- */
const MapDirections = {
  destId: null,
  origin: null,
  profile: "driving-car",
  route: null,
  loading: false,
  aborter: null,
  cache: new Map(),
  calls: [],
  dayCount: 0,
  PROFILES: [
    ["driving-car", "fa-car", "Ô tô"],
    ["cycling-regular", "fa-bicycle", "Xe đạp"],
    ["foot-walking", "fa-person-walking", "Đi bộ"],
  ],
  stepIcon(t) {
    if ([0, 2, 4, 12].indexOf(t) >= 0) return "fa-arrow-left";
    if ([1, 3, 5, 13].indexOf(t) >= 0) return "fa-arrow-right";
    if (t === 7 || t === 8) return "fa-rotate";
    if (t === 9) return "fa-rotate-left";
    if (t === 10) return "fa-flag-checkered";
    if (t === 11) return "fa-location-dot";
    return "fa-arrow-up";
  },
  fmtKm(m) {
    return m >= 10000
      ? Math.round(m / 1000) + " km"
      : (m / 1000).toFixed(1) + " km";
  },
  fmtDur(s) {
    const total = Math.round(s / 60),
      h = Math.floor(total / 60),
      m = total % 60;
    return h ? h + " giờ " + m + " phút" : m + " phút";
  },
  open(destId) {
    const d = Store.dest(destId);
    if (!d || !d.coordinates || d.coordinates.lat == null) {
      Toast.show("Địa điểm chưa có tọa độ để định tuyến.", "error");
      return;
    }
    this.destId = d.id;
    this.origin = null;
    this.route = null;
    this.removeRouteLayers();
    $("#map-shell").classList.add("route-open");
    $("#map-shell").classList.remove("sheet-open");
    this.renderPanel(d);
  },
  renderPanel(d) {
    const opts = MapMarkers.all()
      .filter((x) => x.id !== d.id)
      .map(
        (x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>",
      )
      .join("");
    $("#map-route").innerHTML =
      '<div class="mr-head"><h3><i class="fa-solid fa-diamond-turn-right"></i> Chỉ đường</h3>' +
      '<button type="button" class="icon-x" data-action="map-route-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="mr-body">' +
      '<p class="mr-dest"><i class="fa-solid fa-location-dot"></i> Đến: <strong>' +
      esc(d.name) +
      "</strong></p>" +
      '<div class="mr-block"><span class="mr-label">Điểm xuất phát</span>' +
      '<button type="button" class="btn btn-line btn-sm" data-action="map-route-origin-geo"><i class="fa-solid fa-location-crosshairs"></i> Vị trí của tôi</button>' +
      '<p class="mr-geo-status" id="map-route-geo-status"></p>' +
      '<div class="select-wrap mr-select"><select data-change="map-route-origin" id="map-route-origin-select" aria-label="Chọn điểm xuất phát">' +
      '<option value="">- Hoặc chọn một địa điểm -</option>' +
      opts +
      "</select></div>" +
      '<p class="mr-origin" id="map-route-origin-label">Chưa chọn điểm xuất phát</p></div>' +
      '<div class="mr-block"><span class="mr-label">Phương tiện</span><div class="chips-row" id="map-route-profiles">' +
      this.PROFILES.map(
        (p) =>
          '<button type="button" class="chip" data-action="map-route-profile" data-profile="' +
          p[0] +
          '"><i class="fa-solid ' +
          p[1] +
          '"></i>' +
          p[2] +
          "</button>",
      ).join("") +
      "</div></div>" +
      '<button type="button" class="btn btn-primary btn-block mr-calc" id="map-route-calc-btn" data-action="map-route-calc">' +
      '<i class="fa-solid fa-route"></i> <span class="mr-calc-label">Tính tuyến đường</span></button>' +
      '<p class="form-status" id="map-route-status"></p>' +
      '<div id="map-route-result"></div>' +
      '<p class="mr-note"><i class="fa-solid fa-circle-info"></i> Tọa độ địa điểm ở mức ước lượng (approximate). Thời gian do ORS ước tính theo mô hình, không phải giao thông thời gian thực. Chỉ dẫn bằng tiếng Anh (ORS chưa hỗ trợ tiếng Việt).</p>' +
      "</div>";
    $("#map-route").classList.add("open");
    this.syncProfileUI();
    this.syncOriginUI();
  },
  syncProfileUI() {
    $$("#map-route-profiles .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.profile === this.profile),
    );
  },
  syncOriginUI() {
    const el = $("#map-route-origin-label");
    if (el)
      el.textContent = this.origin
        ? "Từ: " + this.origin.label
        : "Chưa chọn điểm xuất phát";
    const sel = $("#map-route-origin-select");
    if (sel && this.origin && this.origin.id) sel.value = this.origin.id;
    if (this.origin) {
      const g = $("#map-route-geo-status");
      if (g) g.textContent = "";
    }
  },
  setStatus(type, msg) {
    const s = $("#map-route-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  setLoading(on) {
    this.loading = on;
    const btn = $("#map-route-calc-btn");
    if (btn) {
      btn.disabled = on;
      btn.classList.toggle("loading", on);
      btn.querySelector(".mr-calc-label").textContent = on
        ? "Đang tính tuyến…"
        : "Tính tuyến đường";
    }
    if (on) this.setStatus("info", "Đang gửi yêu cầu tới OpenRouteService…");
  },
  httpMessage(status) {
    if (status === 400)
      return "Dữ liệu gửi đi không hợp lệ (400). Có thể điểm nằm ngoài vùng đường bộ.";
    if (status === 401 || status === 403)
      return "API key ORS không hợp lệ hoặc chưa được cấp quyền (401/403).";
    if (status === 404)
      return "Không tìm thấy tuyến hoặc phương tiện không được hỗ trợ (404).";
    if (status === 429)
      return "Đã vượt giới hạn yêu cầu ORS (429). Vui lòng đợi rồi thử lại.";
    if (status >= 500)
      return "Máy chủ định tuyến đang gặp sự cố. Vui lòng thử lại sau.";
    return "Hiện chưa thể tính toán tuyến đường. Vui lòng thử lại sau.";
  },
  async calc() {
    if (this.loading) return;
    const d = Store.dest(this.destId);
    if (!d || !MapPage.ready) return;
    if (!this.origin) {
      this.setStatus(
        "warn",
        "Hãy chọn điểm xuất phát: bấm “Vị trí của tôi” hoặc chọn một địa điểm.",
      );
      return;
    }
    if (!ORS_CONFIG.API_KEY || ORS_CONFIG.API_KEY === "YOUR_ORS_API_KEY") {
      this.setStatus(
        "warn",
        "Chưa cấu hình API key. Mở script.js và thay ORS_CONFIG.API_KEY bằng key của bạn (đăng ký tại account.heigit.org).",
      );
      return;
    }
    const dest = [d.coordinates.lng, d.coordinates.lat]; // [lng, lat] - không đảo
    const key =
      this.profile +
      "|" +
      this.origin.coords.map((n) => n.toFixed(5)).join(",") +
      "|" +
      dest.map((n) => n.toFixed(5)).join(",");
    if (this.cache.has(key)) {
      this.drawRoute(this.cache.get(key), d);
      return;
    }
    const now = Date.now();
    this.calls = this.calls.filter((t) => now - t < 60000);
    if (
      this.calls.length &&
      now - this.calls[this.calls.length - 1] < ORS_CONFIG.MIN_GAP_MS
    ) {
      Toast.show(
        "Bạn thao tác hơi nhanh - vui lòng đợi vài giây rồi thử lại.",
        "info",
      );
      return;
    }
    if (
      this.calls.length >= ORS_CONFIG.MAX_PER_MIN ||
      this.dayCount >= ORS_CONFIG.MAX_PER_DAY
    ) {
      this.setStatus(
        "err",
        "Đã chạm giới hạn yêu cầu định tuyến của phiên làm việc. Vui lòng thử lại sau.",
      );
      return;
    }
    this.setLoading(true);
    this.setStatus("info", "Đang gửi yêu cầu tới OpenRouteService…");
    this.aborter = new AbortController();
    const timer = setTimeout(() => this.aborter.abort(), ORS_CONFIG.TIMEOUT_MS);
    this.calls.push(now);
    this.dayCount++;
    try {
      const res = await fetch(
        ORS_CONFIG.BASE_URL + "/v2/directions/" + this.profile + "/geojson",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: ORS_CONFIG.API_KEY,
          },
          body: JSON.stringify({
            coordinates: [this.origin.coords, dest],
            instructions: true,
            preference: "recommended",
          }),
          signal: this.aborter.signal,
        },
      );
      if (!res.ok) {
        this.setStatus("err", this.httpMessage(res.status));
        return;
      }
      const gj = await res.json();
      const f = gj.features && gj.features[0];
      if (!f || !f.geometry || !f.geometry.coordinates.length) {
        this.setStatus(
          "err",
          "Không tìm được tuyến đường phù hợp cho cặp điểm này.",
        );
        return;
      }
      this.cache.set(key, f);
      this.drawRoute(f, d);
    } catch (err) {
      this.setStatus(
        "err",
        err.name === "AbortError"
          ? "Yêu cầu định tuyến quá thời gian. Vui lòng thử lại."
          : "Không thể kết nối máy chủ định tuyến. Kiểm tra Internet và thử lại.",
      );
    } finally {
      clearTimeout(timer);
      this.setLoading(false);
    }
  },
  removeRouteLayers() {
    const map = MapPage.map;
    if (!map || !MapPage.ready) return;
    ["qn-route-pts", "qn-route-line", "qn-route-casing"].forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    ["qn-route", "qn-route-pts"].forEach((id) => {
      if (map.getSource(id)) map.removeSource(id);
    });
  },
  drawRoute(f, d) {
    const map = MapPage.map;
    this.removeRouteLayers();
    this.route = f;
    const below = map.getLayer("qn-hover") ? "qn-hover" : undefined; // tuyến nằm DƯỚI marker
    map.addSource("qn-route", { type: "geojson", data: f });
    map.addLayer(
      {
        id: "qn-route-casing",
        type: "line",
        source: "qn-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": 9,
          "line-opacity": 0.95,
        },
      },
      below,
    );
    map.addLayer(
      {
        id: "qn-route-line",
        type: "line",
        source: "qn-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#bd7954", "line-width": 5 },
      },
      below,
    );
    const coords = f.geometry.coordinates;
    const pts = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { role: "start" },
          geometry: { type: "Point", coordinates: coords[0] },
        },
        {
          type: "Feature",
          properties: { role: "end" },
          geometry: { type: "Point", coordinates: coords[coords.length - 1] },
        },
      ],
    };
    map.addSource("qn-route-pts", { type: "geojson", data: pts });
    map.addLayer(
      {
        id: "qn-route-pts",
        type: "circle",
        source: "qn-route-pts",
        paint: {
          "circle-radius": 7,
          "circle-color": [
            "match",
            ["get", "role"],
            "start",
            "#2f6d64",
            "#a05f3d",
          ],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#fff",
        },
      },
      below,
    );
    const b = coords.reduce(
      (acc, c) => acc.extend(c),
      new maplibregl.LngLatBounds(),
    );
    const mob = window.matchMedia("(max-width: 900px)").matches;
    MapPage._safeFitBounds(b, {
      padding: mob
        ? {
            top: 70,
            left: 30,
            right: 30,
            bottom: Math.min(360, window.innerHeight * 0.45),
          }
        : { top: 70, left: 60, right: 400, bottom: 60 },
      duration: REDUCED ? 0 : 900,
      maxZoom: 14,
    });
    this.renderResult(f, d);
    this.setStatus("ok", "");
  },
  renderResult(f, d) {
    const sum = (f.properties && f.properties.summary) || {};
    const steps = [];
    ((f.properties && f.properties.segments) || []).forEach((seg) =>
      (seg.steps || []).forEach((s) => steps.push(s)),
    );
    const profileLabel =
      (this.PROFILES.find((p) => p[0] === this.profile) || [])[2] ||
      this.profile;
    const osm =
      "https://www.openstreetmap.org/directions?route=" +
      this.origin.coords[1] +
      "," +
      this.origin.coords[0] +
      ";" +
      d.coordinates.lat +
      "," +
      d.coordinates.lng;
    $("#map-route-result").innerHTML =
      '<div class="mr-summary">' +
      '<p class="mr-path">' +
      esc(this.origin.label) +
      ' <i class="fa-solid fa-arrow-right"></i> ' +
      esc(d.name) +
      "</p>" +
      '<div class="mr-meta"><span><i class="fa-solid fa-car"></i>' +
      esc(profileLabel) +
      "</span>" +
      "<span><strong>" +
      this.fmtKm(sum.distance || 0) +
      "</strong></span>" +
      "<span><strong>" +
      this.fmtDur(sum.duration || 0) +
      "</strong></span></div>" +
      '<button type="button" class="btn btn-line btn-sm" data-action="map-route-clear"><i class="fa-solid fa-eraser"></i> Xóa tuyến</button></div>' +
      (steps.length
        ? '<ol class="mr-steps">' +
          steps
            .map(
              (s, i) =>
                '<li><span class="mr-step-num">' +
                String(i + 1).padStart(2, "0") +
                "</span>" +
                '<i class="fa-solid ' +
                this.stepIcon(s.type) +
                '"></i>' +
                "<div><p>" +
                esc(s.instruction) +
                "</p><em>" +
                this.fmtKm(s.distance || 0) +
                "</em></div></li>",
            )
            .join("") +
          "</ol>"
        : "") +
      '<a class="mr-osm" href="' +
      esc(osm) +
      '" target="_blank" rel="noopener">Mở tuyến trên OpenStreetMap <i class="fa-solid fa-arrow-up-right-from-square"></i></a>';
  },
  clearRoute() {
    this.removeRouteLayers();
    this.route = null;
    const r = $("#map-route-result");
    if (r) r.innerHTML = "";
    this.setStatus("", "");
  },
  close() {
    if (this.aborter) this.aborter.abort();
    this.clearRoute();
    const p = $("#map-route");
    if (p) p.classList.remove("open");
    const shell = $("#map-shell");
    if (shell) shell.classList.remove("route-open");
  },
};

/* ---------- PAGE: MAP (MapLibre + OpenFreeMap) ---------- */
const MapPage = {
  title: "Bản đồ",
  map: null,
  ready: false,
  _watchdog: null,
  state: {
    region: "all",
    query: "",
    cat: "all",
    focus: null,
    routeTarget: null,
    selectedId: null,
  },

  inBounds(lng, lat) {
    const b = MAP_CONFIG.MAX_BOUNDS;
    if (lng < b[0][0] || lng > b[1][0] || lat < b[0][1] || lat > b[1][1])
      return false;
    if (QUANG_NGAI_BOUNDARY_GEOJSON) return this.pointInBoundary(lng, lat);
    return true; // chỉ bbox - KHÔNG phải ranh giới hành chính thật
  },
  boundaryRings() {
    const g = QUANG_NGAI_BOUNDARY_GEOJSON;
    const geom = !g
      ? null
      : g.type === "Feature"
        ? g.geometry
        : g.type === "FeatureCollection"
          ? (g.features[0] || {}).geometry
          : g;
    if (!geom) return [];
    if (geom.type === "Polygon") return [geom.coordinates];
    if (geom.type === "MultiPolygon") return geom.coordinates;
    return [];
  },
  pointInBoundary(lng, lat) {
    const inRing = (ring) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0],
          yi = ring[i][1],
          xj = ring[j][0],
          yj = ring[j][1];
        if (
          yi > lat !== yj > lat &&
          lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
      return inside;
    };
    return this.boundaryRings().some(
      (p) => inRing(p[0]) && !p.slice(1).some(inRing),
    );
  },

  build(el) {
    const catChips =
      '<button type="button" class="chip active" data-action="map-cat" data-cat="all"><i class="fa-solid fa-border-all"></i>Tất cả</button>' +
      Store.data.categories
        .map(
          (c) =>
            '<button type="button" class="chip" data-action="map-cat" data-cat="' +
            esc(c.id) +
            '"><i class="' +
            esc(c.icon) +
            '"></i>' +
            esc(c.name) +
            "</button>",
        )
        .join("");
    el.innerHTML =
      '<div class="map-stage"><div class="map-shell" id="map-shell">' +
      '<aside class="map-side" id="map-side">' +
      '<button type="button" class="map-sheet-handle" data-action="map-sheet-toggle" aria-label="Mở rộng / thu gọn danh sách"><span></span></button>' +
      '<div class="map-side-head">' +
      '<div class="search-box"><i class="fa-solid fa-magnifying-glass"></i>' +
      '<input type="search" data-input="map-search" placeholder="Tìm địa điểm… (ly son, mang den, thac)" aria-label="Tìm địa điểm"></div>' +
      '<div class="chips-row" id="map-regions">' +
      '<button type="button" class="chip active" data-action="map-region" data-region="all">Tất cả</button>' +
      '<button type="button" class="chip" data-action="map-region" data-region="east"><i class="fa-solid fa-water"></i>Đông</button>' +
      '<button type="button" class="chip" data-action="map-region" data-region="west"><i class="fa-solid fa-mountain-sun"></i>Tây</button></div>' +
      '<div class="chips-row map-cats" id="map-cats">' +
      catChips +
      "</div>" +
      '<p class="map-count" id="map-count"></p></div>' +
      '<div class="map-list" id="map-list"></div></aside>' +
      '<button type="button" class="map-side-toggle" data-action="map-sidebar-toggle" title="Thu gọn / mở danh sách" aria-label="Thu gọn / mở danh sách"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<div class="map-canvas-wrap">' +
      '<div class="map-canvas" id="map-canvas"></div>' +
      '<div class="map-loading" id="map-loading"><span class="ml-spin"></span><p>Đang tải bản đồ…</p></div>' +
      '<div class="map-error" id="map-error" hidden><i class="fa-solid fa-triangle-exclamation"></i><p id="map-error-msg"></p>' +
      '<button type="button" class="btn btn-dark btn-sm" data-action="map-retry"><i class="fa-solid fa-rotate-left"></i> Thử lại</button></div>' +
      '<div class="map-ctrls">' +
      '<button type="button" data-action="map-zoom" data-step="1" title="Phóng to" aria-label="Phóng to"><i class="fa-solid fa-plus"></i></button>' +
      '<button type="button" data-action="map-zoom" data-step="-1" title="Thu nhỏ" aria-label="Thu nhỏ"><i class="fa-solid fa-minus"></i></button>' +
      '<button type="button" data-action="map-locate" id="map-locate-btn" title="Vị trí của tôi" aria-label="Vị trí của tôi"><i class="fa-solid fa-location-crosshairs"></i></button>' +
      '<button type="button" data-action="map-fullscreen" title="Toàn màn hình" aria-label="Toàn màn hình"><i class="fa-solid fa-expand"></i></button>' +
      '<button type="button" data-action="map-reset" title="Toàn cảnh tỉnh" aria-label="Toàn cảnh tỉnh"><i class="fa-solid fa-rotate-left"></i></button></div>' +
      '<p class="map-bbox-note"><i class="fa-solid fa-circle-info"></i> Khung nhìn giới hạn theo bounding box (chưa phải ranh giới hành chính chính thức).</p>' +
      '<aside class="map-route" id="map-route" aria-label="Chỉ đường"></aside>' +
      "</div></div></div>";
  },

  initMap() {
    if (this.map || this._booting) return;

    if (!window.maplibregl) {
      this.fail("Không tải được thư viện bản đồ (CDN). Kiểm tra kết nối mạng.");
      return;
    }
    const test = document.createElement("canvas");
    if (!(test.getContext("webgl2") || test.getContext("webgl"))) {
      this.fail(
        "Trình duyệt của bạn không hỗ trợ WebGL nên không hiển thị được bản đồ.",
      );
      return;
    }

    const boot = (this._bootId = (this._bootId || 0) + 1);
    this._booting = true;

    clearTimeout(this._watchdog);
    this._watchdog = setTimeout(() => {
      if (!this.ready) this.fail("Bản đồ tải quá lâu. Vui lòng thử lại.");
    }, 15000);

    StyleGuard.load(MAP_CONFIG.STYLE_URL).then((style) => {
      if (boot !== this._bootId) return; // đã retry hoặc đã huỷ
      this._booting = false;
      if (!$("#map-canvas")) return;
      this.createMap(style);
    });
  },
  createMap(style) {
    this.map = new maplibregl.Map({
      container: "map-canvas",
      style: style,
      center: MAP_CONFIG.CAMERAS.all.center,
      zoom: MAP_CONFIG.CAMERAS.all.zoom,
      maxBounds: MAP_CONFIG.MAX_BOUNDS,
      minZoom: MAP_CONFIG.MIN_ZOOM,
      maxZoom: MAP_CONFIG.MAX_ZOOM,
      attributionControl: { compact: true },
      transformStyle: (prev, next) => StyleGuard.sanitize(next),
    });

    // OpenFreeMap tham chiếu icon không có trong sprite → cấp ảnh trong suốt 1×1
    this.map.on("styleimagemissing", (e) => {
      const id = e.id;
      if (!id || this.map.hasImage(id)) return;
      try {
        this.map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
      } catch (err) {
        /* bỏ qua icon không hợp lệ */
      }
    });

    this.map.on("load", async () => {
      clearTimeout(this._watchdog);
      this.ready = true;
      $("#map-loading").style.display = "none";
      $("#map-error").style.display = "none";
      this.map.resize();
      this.applyBoundary();
      try {
        await MapMarkers.setup(this.map);
      } catch (err) {
        console.warn("Không dựng được lớp marker:", err);
      }
      this.applyFilter();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => this.fitRegion("all", false)),
      );
      this.consumePending();
    });

    this.map.on("error", (e) => {
      const err = e && e.error;
      if (StyleGuard.isExpressionError(err)) return; // không phải lỗi chết người
      if (!this.ready && !e.sourceId) {
        this.fail(
          "Không tải được bản đồ nền OpenFreeMap. Kiểm tra kết nối mạng rồi thử lại.",
        );
        return;
      }
      console.warn("Map error:", err);
    });
  },
  fail(msg) {
    clearTimeout(this._watchdog);
    $("#map-loading").style.display = "none";
    $("#map-error").style.display = "grid";
    $("#map-error-msg").textContent = msg;
  },
  retry() {
    clearTimeout(this._watchdog);
    this._bootId = (this._bootId || 0) + 1;
    this._booting = false;
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.ready = false;
    MapMarkers.ready = false;
    MapMarkers.popup = null;
    $("#map-error").style.display = "none";
    $("#map-loading").style.display = "grid";
    this.initMap();
  },

  applyBoundary() {
    if (!QUANG_NGAI_BOUNDARY_GEOJSON || !this.ready) return;
    const map = this.map;
    const rings = this.boundaryRings();
    const world = [
      [-180, -85],
      [180, -85],
      [180, 85],
      [-180, 85],
      [-180, -85],
    ];
    map.addSource("qn-boundary", {
      type: "geojson",
      data: QUANG_NGAI_BOUNDARY_GEOJSON,
    });
    map.addSource("qn-outside", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [world].concat(rings.map((p) => p[0])),
        },
      },
    });
    map.addLayer({
      id: "qn-outside-fill",
      type: "fill",
      source: "qn-outside",
      paint: { "fill-color": "#f7f5ef", "fill-opacity": 0.55 },
    });
    map.addLayer({
      id: "qn-boundary-fill",
      type: "fill",
      source: "qn-boundary",
      paint: { "fill-color": "#438d83", "fill-opacity": 0.05 },
    });
    map.addLayer({
      id: "qn-boundary-glow",
      type: "line",
      source: "qn-boundary",
      paint: {
        "line-color": "#bd7954",
        "line-width": 6,
        "line-blur": 5,
        "line-opacity": 0.4,
      },
    });
    map.addLayer({
      id: "qn-boundary-line",
      type: "line",
      source: "qn-boundary",
      paint: { "line-color": "#bd7954", "line-width": 2 },
    });
    const note = $(".map-bbox-note");
    if (note)
      note.innerHTML =
        '<i class="fa-solid fa-circle-check"></i> Đã nạp ranh giới tỉnh (GeoJSON được cung cấp).';
  },

  filtered() {
    const s = this.state,
      q = norm(s.query);
    return MapMarkers.all().filter((d) => {
      if (s.region !== "all" && d.region !== s.region) return false;
      if (
        s.cat !== "all" &&
        d.category !== s.cat &&
        d.categories.indexOf(s.cat) < 0
      )
        return false;
      if (q) {
        const hay = norm(
          [
            d.name,
            d.address.commune,
            d.address.localDescription,
            d.categories.map((c) => Store.catName(c)).join(" "),
            d.tags.join(" "),
            d.shortDescription,
          ].join(" "),
        );
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  },
  applyFilter() {
    const list = this.filtered();
    if (this.ready) MapMarkers.update(this.map, list);
    this.renderList(list);
    $("#map-count").innerHTML = "<strong>" + list.length + "</strong> địa điểm";
    $$("#map-regions .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.region === this.state.region),
    );
    $$("#map-cats .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.cat === this.state.cat),
    );
    const inp = $('[data-input="map-search"]');
    if (inp && inp.value !== this.state.query) inp.value = this.state.query;
    Translator.scheduleRefresh();
  },
  renderList(list) {
    const wrap = $("#map-list");
    if (!list.length) {
      wrap.innerHTML =
        '<div class="map-list-empty"><i class="fa-regular fa-compass"></i><p>Không có địa điểm khớp bộ lọc.</p></div>';
      return;
    }
    wrap.innerHTML = list
      .map((d) => {
        const cats = d.categories
          .slice(0, 2)
          .map((c) => Store.catName(c))
          .join(" · ");
        return (
          '<article class="map-card' +
          (this.state.selectedId === d.id ? " selected" : "") +
          '" data-action="map-marker" data-id="' +
          esc(d.id) +
          '">' +
          '<img src="' +
          esc(Store.img(d)) +
          '" alt="' +
          esc(d.name) +
          '" loading="lazy">' +
          '<div class="mc-body"><span class="mc-cat ' +
          esc(d.region) +
          '">' +
          esc(cats) +
          "</span>" +
          '<h3><button type="button" data-action="map-marker" data-id="' +
          esc(d.id) +
          '">' +
          esc(d.name) +
          "</button></h3>" +
          "<p>" +
          esc(d.shortDescription) +
          "</p>" +
          '<span class="mc-addr"><i class="fa-solid fa-location-dot"></i>' +
          esc(d.address.commune || d.address.localDescription) +
          "</span></div>" +
          '<button type="button" class="mc-go" data-action="map-directions" data-id="' +
          esc(d.id) +
          '" title="Chỉ đường" aria-label="Chỉ đường tới ' +
          esc(d.name) +
          '"><i class="fa-solid fa-diamond-turn-right"></i></button></article>'
        );
      })
      .join("");
  },

  focus(id, fromMap) {
    const d = Store.dest(id);
    if (!d || !d.coordinates || d.coordinates.lat == null || !this.map) return;
    this.state.selectedId = id;
    $$(".map-card").forEach((c) =>
      c.classList.toggle("selected", c.dataset.id === id),
    );
    const card = $('.map-card[data-id="' + id + '"]');
    if (card)
      card.scrollIntoView({
        block: "nearest",
        behavior: REDUCED || fromMap ? "auto" : "smooth",
      });
    MapMarkers.select(id);
    this.map.flyTo({
      center: [d.coordinates.lng, d.coordinates.lat],
      zoom: Math.max(this.map.getZoom(), 13.5),
      duration: REDUCED ? 0 : 900,
    });
  },
  clearSelection() {
    this.state.selectedId = null;
    $$(".map-card.selected").forEach((c) => c.classList.remove("selected"));
    MapMarkers.deselect();
  },
  closePanel() {
    this.clearSelection();
  },

  _fitPadding(desired) {
    const canvas = this.map ? this.map.getCanvas() : null;
    const w = canvas ? canvas.clientWidth : 0;
    const h = canvas ? canvas.clientHeight : 0;
    const p = Object.assign({ top: 0, bottom: 0, left: 0, right: 0 }, desired);
    const maxW = Math.max(60, Math.floor(w * 0.86));
    const maxH = Math.max(60, Math.floor(h * 0.86));
    const sx = p.left + p.right;
    const sy = p.top + p.bottom;
    if (sx > maxW) {
      const k = maxW / sx;
      p.left = Math.floor(p.left * k);
      p.right = Math.floor(p.right * k);
    }
    if (sy > maxH) {
      const k = maxH / sy;
      p.top = Math.floor(p.top * k);
      p.bottom = Math.floor(p.bottom * k);
    }
    return p;
  },

  _safeFitBounds(bounds, options) {
    const map = this.map;
    if (!map) return;
    map.resize();

    const canvas = map.getCanvas();
    const w = canvas ? canvas.clientWidth : 0;
    const h = canvas ? canvas.clientHeight : 0;
    const fallback = () =>
      map.jumpTo({
        center: bounds.getCenter(),
        zoom: Math.min(options.maxZoom || 11, 11),
      });

    if (w < 160 || h < 160) return fallback();

    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    if (Math.abs(ne.lng - sw.lng) < 1e-6 && Math.abs(ne.lat - sw.lat) < 1e-6) {
      bounds.extend([sw.lng - 0.03, sw.lat - 0.03]);
      bounds.extend([ne.lng + 0.03, ne.lat + 0.03]);
    }

    const opts = Object.assign({}, options, {
      padding: this._fitPadding(options.padding),
    });
    if (!map.cameraForBounds(bounds, opts)) return fallback();
    map.fitBounds(bounds, opts);
  },

  fitRegion(r, animate) {
    if (!this.ready) return;
    const pts = MapMarkers.all().filter((d) => r === "all" || d.region === r);
    const mob = window.matchMedia("(max-width: 900px)").matches;
    const routeOpen = $("#map-shell").classList.contains("route-open");
    const padding = mob
      ? { top: 60, left: 40, right: 40, bottom: 250 }
      : { top: 60, left: 60, right: routeOpen ? 400 : 60, bottom: 60 };

    if (!pts.length) {
      const cam = MAP_CONFIG.CAMERAS[r] || MAP_CONFIG.CAMERAS.all;
      this.map.easeTo({
        center: cam.center,
        zoom: cam.zoom,
        duration: animate ? 800 : 0,
      });
      return;
    }

    const b = pts.reduce(
      (acc, d) => acc.extend([d.coordinates.lng, d.coordinates.lat]),
      new maplibregl.LngLatBounds(),
    );
    this._safeFitBounds(b, {
      padding: padding,
      duration: animate && !REDUCED ? 900 : 0,
      maxZoom: 12,
    });
  },
  setRegion(r) {
    this.state.region = r;
    this.applyFilter();
    this.fitRegion(r, true);
  },
  zoom(step) {
    if (this.ready)
      this.map.zoomTo(this.map.getZoom() + step, { duration: 300 });
  },
  reset() {
    this.state.region = "all";
    this.state.cat = "all";
    this.state.query = "";
    MapDirections.close();
    this.clearSelection();
    this.applyFilter();
    this.fitRegion("all", true);
  },
  fullscreen() {
    const stage = $(".map-stage");
    if (document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    if (stage.requestFullscreen) {
      stage
        .requestFullscreen()
        .catch(() =>
          Toast.show("Trình duyệt không cho phép toàn màn hình.", "info"),
        );
    } else
      Toast.show("Trình duyệt của bạn không hỗ trợ toàn màn hình.", "info");
  },
  toggleSidebar() {
    $("#map-shell").classList.toggle("side-collapsed");
    setTimeout(() => this.map && this.map.resize(), 360);
  },
  openDirections(id) {
    this.focus(id);
    MapDirections.open(id);
  },

  consumePending() {
    if (!this.ready) return;
    const fid = this.state.focus,
      rid = this.state.routeTarget;
    this.state.focus = null;
    this.state.routeTarget = null;
    if (fid || rid) {
      this.state.region = "all";
      this.state.cat = "all";
      this.state.query = "";
      this.applyFilter();
    }
    if (fid) this.focus(fid);
    if (rid) this.openDirections(rid);
  },
  onShow() {
    requestAnimationFrame(() => {
      if (!this.map) this.initMap();
      if (this.map) {
        this.map.resize();
        this.consumePending();
      }
    });
  },
};

/* ---------- PAGE: ITINERARIES ---------- */
const ItinPage = {
  title: "Lịch trình",
  state: { group: "all", region: "all", theme: "all" },
  build(el) {
    const D = Store.data;
    const groups = [
      ["all", "Tất cả"],
      ["1", "1 ngày"],
      ["2", "2 ngày 1 đêm"],
      ["3", "3 ngày 2 đêm"],
      ["4", "4 ngày 3 đêm"],
    ];
    el.innerHTML =
      Tpl.pageHero(D.itinerariesPage.hero) +
      '<div class="toolbar"><div class="container toolbar-inner"><div class="toolbar-row">' +
      '<div class="chips-row" id="itin-groups">' +
      groups
        .map(
          (g) =>
            '<button type="button" class="chip" data-action="itin-group" data-group="' +
            g[0] +
            '">' +
            g[1] +
            "</button>",
        )
        .join("") +
      "</div>" +
      '<div class="chips-row" id="itin-regions"><button type="button" class="chip" data-action="itin-region" data-region="all">Mọi miền</button>' +
      '<button type="button" class="chip" data-action="itin-region" data-region="east">Đông</button><button type="button" class="chip" data-action="itin-region" data-region="west">Tây</button>' +
      '<button type="button" class="chip" data-action="itin-region" data-region="both">Xuyên vùng</button></div>' +
      '<div class="select-wrap"><select data-change="itin-theme" aria-label="Chủ đề"><option value="all">Mọi chủ đề</option><option value="nature">Thiên nhiên</option><option value="cultural">Văn hóa</option></select></div>' +
      "</div></div></div>" +
      '<div class="page-body"><div class="container"><p class="count-note" id="itin-count"></p><div class="itin-list" id="itin-list"></div></div></div>';
  },
  update() {
    const s = this.state;
    const list = Store.data.itineraries.filter((it) => {
      if (s.group !== "all" && String(it.duration.days) !== s.group)
        return false;
      if (s.region !== "all" && it.region !== s.region) return false;
      if (s.theme !== "all" && (it.themes || []).indexOf(s.theme) < 0)
        return false;
      return true;
    });
    $("#itin-list").innerHTML = list.length
      ? list.map((it) => Tpl.itinCard(it)).join("")
      : Tpl.empty("Chưa có lịch trình khớp bộ lọc.", "itin-reset");
    $("#itin-count").innerHTML =
      "<strong>" + list.length + "</strong> hành trình mẫu";
    $$("#itin-groups .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.group === s.group),
    );
    $$("#itin-regions .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.region === s.region),
    );
    const sel = $('[data-change="itin-theme"]');
    if (sel) sel.value = s.theme;
    Reveal.bind($("#itin-list"));
    Translator.scheduleRefresh();
  },
  onShow() {
    this.update();
  },
};

/* ---------- PAGE: SHOP ---------- */
const ShopPage = {
  title: "Đặc sản",
  state: { query: "", category: "all", sort: "default" },
  build(el) {
    const D = Store.data;
    const cats =
      '<button type="button" class="chip" data-action="shop-cat" data-cat="all"><i class="fa-solid fa-border-all"></i>Tất cả</button>' +
      D.productCategories
        .map(
          (c) =>
            '<button type="button" class="chip" data-action="shop-cat" data-cat="' +
            esc(c.id) +
            '"><i class="fa-solid ' +
            esc(c.icon) +
            '"></i>' +
            esc(c.label) +
            "</button>",
        )
        .join("");
    el.innerHTML =
      Tpl.pageHero(D.shop.hero) +
      '<div class="toolbar"><div class="container toolbar-inner">' +
      '<div class="toolbar-row"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i>' +
      '<input type="search" data-input="shop-search" placeholder="Tìm đặc sản… (toi, keo guong, mat ong)" aria-label="Tìm sản phẩm"></div>' +
      '<button type="button" class="search-clear" id="shop-clear" data-action="shop-clear" aria-label="Xóa từ khóa" hidden><i class="fa-solid fa-xmark"></i></button>' +
      '<div class="select-wrap"><select data-change="shop-sort" aria-label="Sắp xếp">' +
      '<option value="default">Sắp xếp: mặc định</option><option value="price-asc">Giá tăng dần</option>' +
      '<option value="price-desc">Giá giảm dần</option><option value="name">Tên A → Z</option><option value="name-desc">Tên Z → A</option></select></div></div>' +
      '<div class="chips-row" id="shop-cats">' +
      cats +
      "</div></div></div>" +
      '<div class="page-body"><div class="container">' +
      '<p class="count-note" id="shop-count"></p>' +
      '<div class="prod-grid" id="shop-grid" data-reveal-grid></div></div></div>';
  },
  update() {
    const s = this.state;
    const q = norm(s.query).replace(/\s+/g, " ").trim();
    const seen = {};
    let list = (Store.data.products || []).filter((p) => {
      if (!p || !p.id || !p.name || seen[p.id]) return false;
      seen[p.id] = 1;
      if (s.category !== "all" && p.category !== s.category) return false;
      if (q) {
        const hay = norm(
          p.name + " " + (p.summary || "") + " " + (p.origin || ""),
        ).replace(/\s+/g, " ");
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    const byName = (a, b) => a.name.localeCompare(b.name, "vi");
    const pr = (x) => (Number.isFinite(x.price) ? x.price : 0);
    if (s.sort === "price-asc")
      list = list.slice().sort((a, b) => pr(a) - pr(b));
    else if (s.sort === "price-desc")
      list = list.slice().sort((a, b) => pr(b) - pr(a));
    else if (s.sort === "name") list = list.slice().sort(byName);
    else if (s.sort === "name-desc")
      list = list.slice().sort((a, b) => byName(b, a));
    $("#shop-grid").innerHTML = list.length
      ? list.map((p) => Tpl.prodCard(p)).join("")
      : Tpl.empty("Không có sản phẩm khớp tìm kiếm/bộ lọc.", "shop-reset");
    $("#shop-count").innerHTML =
      "<strong>" + list.length + "</strong> sản phẩm · giá minh họa";
    $$("#shop-cats .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.cat === s.category),
    );
    const inp = $('[data-input="shop-search"]');
    if (inp && inp.value !== s.query) inp.value = s.query;
    const clr = $("#shop-clear");
    if (clr) clr.hidden = !s.query;
    const sel = $('[data-change="shop-sort"]');
    if (sel && sel.value !== s.sort) sel.value = s.sort;
    Reveal.bind($("#shop-grid"));
    Translator.scheduleRefresh();
  },
  onShow() {
    this.update();
  },
};

/* ---------- PAGE: ABOUT ---------- */
const AboutPage = {
  title: "Giới thiệu",
  build(el) {
    const D = Store.data,
      A = D.about;
    const timeline = A.history
      .map(
        (h) =>
          '<div class="tl-item" data-reveal><span class="tl-year">' +
          esc(h.year) +
          "</span><h3>" +
          esc(h.title) +
          "</h3><p>" +
          esc(h.text) +
          "</p></div>",
      )
      .join("");
    const culture = D.cultureArticles
      .map(
        (c, i) =>
          '<article class="culture-row' +
          (i % 2 ? " rev" : "") +
          '" data-reveal><div class="cr-media"><img src="' +
          esc(c.image) +
          '" alt="' +
          esc(c.title) +
          '" loading="lazy"></div>' +
          '<div class="cr-body"><span class="tag">' +
          esc(c.tag) +
          " · " +
          esc(c.region === "both" ? "Hai miền" : Store.regionName(c.region)) +
          "</span><h3>" +
          esc(c.title) +
          "</h3>" +
          '<p class="cr-summary">' +
          esc(c.summary) +
          "</p>" +
          c.content.map((p) => "<p>" + esc(p) + "</p>").join("") +
          "</div></article>",
      )
      .join("");
    const festivals = D.festivals
      .map(
        (f) =>
          '<div class="festival-row" data-reveal><span class="fv-time">' +
          esc(f.time.description) +
          "</span>" +
          "<div><h3>" +
          esc(f.name) +
          "</h3><p>" +
          esc(f.description) +
          "</p>" +
          '<span class="fv-type">' +
          (f.time.type === "lunar"
            ? "Lịch âm"
            : f.time.type === "seasonal"
              ? "Theo mùa"
              : "Lịch dương") +
          "</span></div>" +
          '<span class="fv-place"><i class="fa-solid fa-location-dot"></i> ' +
          esc(f.location) +
          "</span></div>",
      )
      .join("");
    const cuisine = A.cuisine
      .map(
        (c) =>
          '<div class="cuisine-item" data-reveal><i class="fa-solid ' +
          esc(c.icon) +
          '"></i><h3>' +
          esc(c.name) +
          "</h3><p>" +
          esc(c.desc) +
          "</p></div>",
      )
      .join("");
    const people = A.people.groups
      .map((g) => "<span>" + esc(g) + "</span>")
      .join("");
    const duo = ["east", "west"]
      .map((r) => {
        const reg = Store.region(r),
          aw = A.eastWest[r];
        return (
          '<div class="ad-panel" data-reveal><img src="' +
          esc(reg.image) +
          '" alt="' +
          esc(reg.name) +
          '" loading="lazy"><div class="ad-body"><h3>' +
          esc(aw.title) +
          "</h3><p>" +
          esc(aw.text) +
          "</p>" +
          '<button type="button" class="btn-link" data-action="goto" data-route="explore" data-region="' +
          r +
          '">Khám phá miền này <i class="fa-solid fa-arrow-right"></i></button></div></div>'
        );
      })
      .join("");
    el.innerHTML =
      '<div class="page-hero about-hero"><img src="' +
      esc(A.hero.image) +
      '" alt="' +
      esc(A.hero.title) +
      '" loading="lazy"><div class="container"><span class="kicker kicker--light">' +
      esc(A.hero.kicker) +
      "</span><h1>" +
      esc(A.hero.title) +
      "</h1><p>" +
      esc(A.hero.subtitle) +
      "</p></div></div>" +
      '<section class="section"><div class="container about-overview"><div class="ao-copy" data-reveal><span class="kicker">Tổng quan</span><h2 class="sec-title">' +
      esc(A.overview.title) +
      "</h2>" +
      A.overview.paragraphs.map((p) => "<p>" + esc(p) + "</p>").join("") +
      "</div>" +
      '<div class="ao-media" data-reveal><img src="' +
      esc(A.overview.image) +
      '" alt="Phong cảnh Việt Nam (minh họa)" loading="lazy"></div></div></section>' +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Dòng thời gian</span><h2 class="sec-title">Ba nghìn năm <em>một vùng đất</em></h2></div></div><div class="timeline">' +
      timeline +
      "</div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Bản sắc văn hóa</span><h2 class="sec-title">Những lớp <em>trầm tích</em></h2></div></div><div class="culture-rows">' +
      culture +
      "</div></div></section>" +
      '<section class="quote-band"><div class="container" data-reveal><p>“' +
      esc(A.quote.text) +
      "”</p><span>" +
      esc(A.quote.author) +
      "</span></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Lễ hội</span><h2 class="sec-title">Mùa của <em>tiếng chiêng & sóng biển</em></h2><p class="sec-sub">Lễ hội lịch âm ghi rõ lịch âm; ngày dương lịch thay đổi theo năm, chưa quy đổi cố định.</p></div></div>' +
      festivals +
      "</div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Ẩm thực</span><h2 class="sec-title">Ăn để <em>hiểu đất</em></h2></div></div><div class="cuisine-grid" data-reveal-grid>' +
      cuisine +
      "</div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Con người</span><h2 class="sec-title">' +
      esc(A.people.title) +
      '</h2><p class="sec-sub">' +
      esc(A.people.text) +
      '</p></div></div><div class="people-chips" data-reveal>' +
      people +
      "</div></div></section>" +
      '<section class="section"><div class="container"><div class="section-head"><div><span class="kicker">Hai miền</span><h2 class="sec-title">Đông & Tây - <em>một hành trình</em></h2></div></div><div class="about-duo">' +
      duo +
      "</div></div></section>";
  },
  onShow() {},
};

/* ---------- FAVORITES (demo localStorage) ---------- */
const Favorites = {
  list: [],
  load() {
    try {
      this.list = JSON.parse(localStorage.getItem(CONFIG.FAVORITES_KEY)) || [];
    } catch (e) {
      this.list = [];
    }
    if (!Array.isArray(this.list)) this.list = [];
  },
  save() {
    try {
      localStorage.setItem(CONFIG.FAVORITES_KEY, JSON.stringify(this.list));
    } catch (e) {}
  },
  has(id) {
    return this.list.indexOf(id) >= 0;
  },
  toggle(id) {
    if (this.has(id)) {
      this.list = this.list.filter((x) => x !== id);
      Toast.show("Đã bỏ lưu yêu thích.", "info");
    } else {
      this.list.push(id);
      Toast.show("Đã lưu vào yêu thích (demo trên trình duyệt).", "success");
    }
    this.save();
    $$('[data-action="fav-toggle"][data-id="' + id + '"]').forEach((b) => {
      const on = this.has(id);
      b.classList.toggle("active", on);
      b.innerHTML =
        '<i class="' +
        (on ? "fa-solid" : "fa-regular") +
        ' fa-heart"></i> ' +
        (on ? "Đã lưu" : "Lưu yêu thích");
    });
  },
};

/* ---------- SHARE ---------- */
const Share = {
  async do(title) {
    const url = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: title, url: url });
        return;
      } catch (e) {}
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
        Toast.show("Đã sao chép liên kết.", "success");
        return;
      } catch (e) {}
    }
    Toast.show("Liên kết: " + url, "info");
  },
};

/* ---------- LIGHTBOX ---------- */
const Lightbox = {
  images: [],
  index: 0,
  isOpen: false,
  open(images, index) {
    this.images = images;
    this.index = index || 0;
    this.isOpen = true;
    let root = $("#lightbox-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "lightbox-root";
      document.body.appendChild(root);
    }
    root.innerHTML =
      '<div class="lb-backdrop" data-action="lightbox-close"></div>' +
      '<button type="button" class="lb-close" data-action="lightbox-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      '<button type="button" class="lb-nav lb-prev" data-action="lightbox-prev" aria-label="Ảnh trước"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<figure class="lb-figure"><img id="lb-img" src="" alt=""><figcaption id="lb-cap"></figcaption></figure>' +
      '<button type="button" class="lb-nav lb-next" data-action="lightbox-next" aria-label="Ảnh sau"><i class="fa-solid fa-chevron-right"></i></button>' +
      '<span class="lb-count" id="lb-count"></span>';
    root.classList.add("open");
    document.body.classList.add("modal-open");
    this.render();
  },
  render() {
    const im = this.images[this.index];
    if (!im) return;
    const img = $("#lb-img");
    img.src = im.url;
    img.alt = im.alt || "";
    $("#lb-cap").textContent =
      (im.alt || "") + (im.isIllustrative ? " · ảnh minh họa" : "");
    $("#lb-count").textContent = this.index + 1 + " / " + this.images.length;
    if (hasAnime())
      window.anime({
        targets: "#lb-img",
        opacity: [0.3, 1],
        scale: [0.98, 1],
        duration: 350,
        easing: "easeOutCubic",
      });
  },
  step(d) {
    this.index = (this.index + d + this.images.length) % this.images.length;
    this.render();
  },
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const r = $("#lightbox-root");
    if (r) {
      r.classList.remove("open");
      r.innerHTML = "";
    }
    document.body.classList.remove("modal-open");
  },
};

/* ---------- PAGE: DESTINATION DETAIL ---------- */
const DestinationPage = {
  title: "Chi tiết địa điểm",
  currentId: null,
  build(el) {
    el.innerHTML = "";
  },
  onShow(id) {
    const el = $("#page-destination");
    const d = Store.dest(id);
    if (!d) {
      el.innerHTML = Tpl.notFound("địa điểm");
      this.currentId = null;
      document.title = "Không tìm thấy - Quảng Ngãi";
      Reveal.bind(el);
      Translator.scheduleRefresh();
      return;
    }
    this.currentId = d.id;
    const imgs = d.images || [];
    const gallery = imgs.length ? this.gallery(d, imgs) : "";
    const cats = d.categories
      .map((c) => '<span class="mh-cat">' + esc(Store.catName(c)) + "</span>")
      .join("");
    const tags = d.tags
      .map((t) => '<span class="tag">#' + esc(t) + "</span>")
      .join(" ");
    const acts = d.activities
      .map((a) => '<li><i class="fa-solid fa-check"></i>' + esc(a) + "</li>")
      .join("");
    const notes = d.travelNotes.map((n) => "<li>" + esc(n) + "</li>").join("");
    const highlights = d.highlights
      .map((h) => "<li>" + esc(h) + "</li>")
      .join("");
    const related = Store.related(d.id, 4)
      .map((x) => Tpl.destCard(x))
      .join("");
    const sources = (d.verification.sources || [])
      .map((sid) => {
        const s = Store.source(sid);
        return s
          ? '<a href="' +
              esc(s.url) +
              '" target="_blank" rel="noopener">' +
              esc(s.publisher) +
              ' <i class="fa-solid fa-arrow-up-right-from-square"></i></a>'
          : "";
      })
      .join("");
    const favOn = Favorites.has(d.id);
    el.innerHTML =
      '<div class="dd-hero">' +
      gallery +
      '<div class="dd-hero-overlay"></div>' +
      '<div class="container dd-hero-content">' +
      '<button type="button" class="dd-back" data-action="goto" data-route="explore"><i class="fa-solid fa-arrow-left"></i> Quay lại Khám phá</button>' +
      '<div class="mh-badges">' +
      this.regionBadge(d.region) +
      cats +
      "</div>" +
      "<h1>" +
      esc(d.name) +
      "</h1>" +
      '<p class="dd-addr"><i class="fa-solid fa-location-dot"></i>' +
      esc(d.address.commune ? d.address.commune + " - " : "") +
      esc(d.address.localDescription) +
      "</p>" +
      "</div></div>" +
      '<div class="page-body"><div class="container dd-grid">' +
      '<div class="dd-main">' +
      '<div class="dd-actions">' +
      '<button type="button" class="btn btn-line btn-sm fav-btn' +
      (favOn ? " active" : "") +
      '" data-action="fav-toggle" data-id="' +
      esc(d.id) +
      '"><i class="' +
      (favOn ? "fa-solid" : "fa-regular") +
      ' fa-heart"></i> ' +
      (favOn ? "Đã lưu" : "Lưu yêu thích") +
      "</button>" +
      '<button type="button" class="btn btn-line btn-sm" data-action="share" data-title="' +
      esc(d.name) +
      '"><i class="fa-solid fa-share-nodes"></i> Chia sẻ</button>' +
      '<button type="button" class="btn btn-dark btn-sm" data-action="view-on-map" data-id="' +
      esc(d.id) +
      '"><i class="fa-solid fa-map-location-dot"></i> Xem trên bản đồ</button>' +
      '<button type="button" class="btn btn-line btn-sm" data-action="map-directions" data-id="' +
      esc(d.id) +
      '"><i class="fa-solid fa-diamond-turn-right"></i> Chỉ đường</button>' +
      "</div>" +
      '<p class="dd-lead">' +
      esc(d.shortDescription) +
      "</p>" +
      '<div class="dd-tags">' +
      tags +
      "</div>" +
      '<section class="dd-sec"><h2>Giới thiệu</h2><p>' +
      esc(d.description) +
      "</p></section>" +
      (highlights
        ? '<section class="dd-sec"><h2>Nét đặc trưng</h2><ul class="feature-list">' +
          highlights +
          "</ul></section>"
        : "") +
      (acts
        ? '<section class="dd-sec"><h2>Trải nghiệm đáng chú ý</h2><ul class="activity-list">' +
          acts +
          "</ul></section>"
        : "") +
      (notes
        ? '<section class="dd-sec"><h2>Lưu ý quan trọng</h2><ul class="note-list">' +
          notes +
          "</ul></section>"
        : "") +
      '<section class="dd-sec dd-verify">' +
      Tpl.verifyBadge(d.verification) +
      '<p class="dd-verify-note">Cập nhật: ' +
      esc(d.verification.lastChecked || "-") +
      ". Giá vé, giờ mở cửa và tọa độ chính xác có thể chưa xác minh.</p>" +
      (sources
        ? '<div class="dd-sources"><span>Nguồn tham khảo:</span>' +
          sources +
          "</div>"
        : "") +
      "</section>" +
      "</div>" +
      '<aside class="dd-side">' +
      this.infoPanel(d) +
      "</aside>" +
      "</div>" +
      (related
        ? '<div class="container dd-related"><div class="section-head"><div><span class="kicker">Gợi ý</span><h2 class="sec-title">Có thể bạn cũng sẽ thích</h2></div></div><div class="grid-dest" data-reveal-grid>' +
          related +
          "</div></div>"
        : "") +
      "</div>";
    document.title = d.name + " - Quảng Ngãi";
    Reveal.bind(el);
    Translator.scheduleRefresh();
    if (hasAnime())
      window.anime({
        targets: "#page-destination .dd-hero-content > *",
        opacity: [0, 1],
        translateY: [18, 0],
        duration: 600,
        easing: "easeOutCubic",
        delay: window.anime.stagger(70),
      });
  },
  regionBadge(r) {
    return Tpl.regionBadge(r);
  },
  gallery(d, imgs) {
    const main = imgs[0];
    const thumbs =
      imgs.length > 1
        ? '<div class="dd-thumbs">' +
          imgs
            .map(
              (im, i) =>
                '<button type="button" class="dd-thumb' +
                (i === 0 ? " active" : "") +
                '" data-action="gallery-set" data-index="' +
                i +
                '" aria-label="Ảnh ' +
                (i + 1) +
                '"><img src="' +
                esc(im.url) +
                '" alt="' +
                esc(im.alt) +
                '" loading="lazy"></button>',
            )
            .join("") +
          "</div>"
        : "";
    const illu = main.isIllustrative
      ? '<span class="dd-illu">Ảnh minh họa</span>'
      : "";
    return (
      '<div class="dd-gallery"><img id="dd-main-img" src="' +
      esc(main.url) +
      '" alt="' +
      esc(main.alt) +
      '" fetchpriority="high" decoding="async">' +
      illu +
      (imgs.length > 1
        ? '<button type="button" class="dd-viewall" data-action="lightbox-open"><i class="fa-solid fa-images"></i> Xem tất cả (' +
          imgs.length +
          ")</button>"
        : "") +
      thumbs +
      "</div>"
    );
  },
  infoPanel(d) {
    const t = d.ticket;
    const ticketText =
      t.price === null
        ? "Chưa có thông tin xác nhận"
        : t.price === 0
          ? "Miễn phí (đã xác nhận)"
          : money(t.price);
    const ticketNote = t.description
      ? "<em>" + esc(t.description) + "</em>"
      : "";
    const oh = d.openingHours.description
      ? esc(d.openingHours.description)
      : "Chưa có thông tin xác nhận";
    const bt = d.bestTimeToVisit;
    const tod = (bt.timeOfDay || [])
      .map(
        (x) =>
          ({
            morning: "Sáng",
            noon: "Trưa",
            afternoon: "Chiều",
            evening: "Tối",
            night: "Đêm",
          })[x] || x,
      )
      .join(", ");
    const vehicles = (d.transportation.recommendedVehicles || [])
      .map(
        (v) =>
          '<span class="veh"><i class="fa-solid ' +
          Tpl.vehicleIcon(v) +
          '"></i>' +
          Tpl.vehicleName(v) +
          "</span>",
      )
      .join("");
    const road = [d.transportation.roadType, d.transportation.roadCondition]
      .filter(Boolean)
      .map(esc)
      .join(" · ");
    const width =
      d.transportation.roadWidthMeters != null
        ? "<em>Lề/đường rộng ~" + d.transportation.roadWidthMeters + " m</em>"
        : "";
    const fact = (icon, label, value, extra) =>
      '<div class="fact"><i class="fa-solid ' +
      icon +
      '"></i><div><span>' +
      label +
      "</span><strong>" +
      value +
      "</strong>" +
      (extra || "") +
      "</div></div>";
    return (
      '<div class="info-panel"><h3><i class="fa-solid fa-circle-info"></i> Thông tin tham quan</h3>' +
      fact(
        "fa-location-dot",
        "Địa chỉ",
        esc(d.address.commune || "-"),
        "<em>" + esc(d.address.localDescription) + "</em>",
      ) +
      fact("fa-ticket", "Giá vé", ticketText, ticketNote) +
      fact(
        "fa-clock",
        "Giờ mở cửa",
        oh,
        d.openingHours.isVerified ? "" : "<em>Chưa xác minh chính thức</em>",
      ) +
      fact(
        "fa-calendar-check",
        "Thời điểm phù hợp",
        esc(Tpl.monthsText(bt.months)) + (tod ? " · " + esc(tod) : ""),
        "<em>" +
          esc(bt.seasonDescription || "") +
          (bt.weatherNotes ? " - " + esc(bt.weatherNotes) : "") +
          "</em>",
      ) +
      fact("fa-route", "Phương tiện", vehicles || "-", "") +
      fact(
        "fa-road",
        "Đường tiếp cận",
        road || "Chưa có thông tin",
        width +
          (d.transportation.notes
            ? "<em>" + esc(d.transportation.notes) + "</em>"
            : ""),
      ) +
      fact(
        "fa-crosshairs",
        "Tọa độ (WGS84)",
        d.coordinates.lat != null
          ? d.coordinates.lat +
              ", " +
              d.coordinates.lng +
              " (" +
              esc(d.coordinates.precision) +
              ")"
          : "Chưa có tọa độ",
        d.coordinates.note ? "<em>" + esc(d.coordinates.note) + "</em>" : "",
      ) +
      "</div>"
    );
  },
};

/* ---------- PAGE: ITINERARY DETAIL ---------- */
const ItineraryDetailPage = {
  title: "Chi tiết lịch trình",
  currentId: null,
  build(el) {
    el.innerHTML = "";
  },
  onShow(id) {
    const el = $("#page-itinerary");
    const it = Store.itin(id);
    if (!it) {
      el.innerHTML = Tpl.notFound("lịch trình");
      this.currentId = null;
      document.title = "Không tìm thấy - Quảng Ngãi";
      Reveal.bind(el);
      Translator.scheduleRefresh();
      return;
    }
    this.currentId = it.id;
    const stops = Store.getDestinationsByItinerary(it.id);
    const days = it.days
      .map(
        (day) =>
          '<div class="tl-day" data-reveal><div class="tl-day-head"><span class="tl-day-num">DAY ' +
          String(day.day).padStart(2, "0") +
          "</span><h3>" +
          esc(day.title) +
          "</h3></div>" +
          '<div class="tl-acts">' +
          day.activities
            .map((a) => {
              const d = a.destinationId ? Store.dest(a.destinationId) : null;
              const link = d
                ? '<button type="button" class="tl-dest" data-action="open-destination" data-id="' +
                  esc(d.id) +
                  '"><img src="' +
                  esc(Store.img(d)) +
                  '" alt="' +
                  esc(d.name) +
                  '" loading="lazy"><span>' +
                  esc(d.name) +
                  '</span><i class="fa-solid fa-arrow-right"></i></button>'
                : "";
              const dur = a.durationMinutes
                ? '<span class="tl-dur"><i class="fa-regular fa-clock"></i>~' +
                  a.durationMinutes +
                  " phút</span>"
                : "";
              return (
                '<div class="tl-act"><span class="tl-time">' +
                esc(a.time) +
                '</span><div class="tl-act-body">' +
                link +
                "<p>" +
                esc(a.activity) +
                "</p>" +
                dur +
                (a.notes ? "<em>" + esc(a.notes) + "</em>" : "") +
                "</div></div>"
              );
            })
            .join("") +
          "</div></div>",
      )
      .join("");
    const notes = it.importantNotes
      .map((n) => "<li>" + esc(n) + "</li>")
      .join("");
    const budget =
      it.estimatedBudget.min != null
        ? money(it.estimatedBudget.min) + " – " + money(it.estimatedBudget.max)
        : "Chưa ước tính";
    const firstStop = stops[0];
    el.innerHTML =
      '<div class="page-hero"><img src="' +
      esc(it.coverImage) +
      '" alt="' +
      esc(it.title) +
      '" loading="lazy">' +
      '<div class="container"><button type="button" class="dd-back" data-action="goto" data-route="itineraries"><i class="fa-solid fa-arrow-left"></i> Tất cả lịch trình</button>' +
      '<span class="kicker kicker--light">' +
      esc(it.region === "both" ? "Đông + Tây" : Store.regionName(it.region)) +
      "</span><h1>" +
      esc(it.title) +
      "</h1><p>" +
      esc(it.shortDescription) +
      "</p></div></div>" +
      '<div class="page-body"><div class="container">' +
      '<div class="itin-meta-bar"><span><i class="fa-regular fa-clock"></i>' +
      it.duration.days +
      " ngày" +
      (it.duration.nights ? " " + it.duration.nights + " đêm" : "") +
      "</span>" +
      '<span><i class="fa-solid fa-location-dot"></i>' +
      stops.length +
      " địa điểm</span>" +
      '<span><i class="fa-solid fa-wallet"></i>' +
      budget +
      "</span>" +
      (firstStop
        ? '<button type="button" class="btn btn-dark btn-sm" data-action="view-on-map" data-id="' +
          esc(firstStop.id) +
          '"><i class="fa-solid fa-map-location-dot"></i> Xem trên bản đồ</button>'
        : "") +
      "</div>" +
      '<div class="timeline-v2">' +
      days +
      "</div>" +
      (notes
        ? '<div class="tips-box"><h4>Lưu ý cho chuyến đi</h4><ul>' +
          notes +
          "</ul></div>"
        : "") +
      '<div class="dd-verify" style="margin-top:24px">' +
      Tpl.verifyBadge(it.verification) +
      "</div>" +
      "</div></div>";
    document.title = it.title + " - Quảng Ngãi";
    Reveal.bind(el);
    Translator.scheduleRefresh();
  },
};

/* ---------- PHASE 5: SUPABASE AUTH ---------- */
const AUTH_CONFIG = {
  URL: APP_KEYS.SUPABASE_URL || "",
  ANON_KEY: APP_KEYS.SUPABASE_ANON_KEY || "",
  MIN_PASSWORD: 6, // sàn mặc định của Supabase; policy mạnh hơn do Dashboard quyết định (server trả lỗi, UI hiển thị)
  RESEND_COOLDOWN_MS: 60000,
};

const Auth = {
  client: null,
  ready: false,
  disabled: false,
  user: null,
  session: null,
  profile: null,
  profileLoading: false,
  profileError: null,
  _profilePromise: null,
  profileErrorInfo: null,
  _resendAt: 0,
  _hadCode: false,
  _bootError: null,
  _signingOut: false,

  configured() {
    return !!(AUTH_CONFIG.URL && AUTH_CONFIG.ANON_KEY);
  },
  redirectBase() {
    return location.origin + location.pathname;
  }, // không kèm hash → khớp Redirect URLs
  displayName() {
    const meta = (this.user && this.user.user_metadata) || {};
    return (
      (this.profile && this.profile.full_name) ||
      meta.full_name ||
      (this.user ? this.user.email.split("@")[0] : "")
    );
  },
  initials() {
    const n = this.displayName().trim();
    if (!n) return "U";
    const p = n.split(/\s+/);
    return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
  },
  providers() {
    return (
      (this.user &&
        this.user.app_metadata &&
        this.user.app_metadata.providers) ||
      []
    );
  },
  isEmailAccount() {
    if (!this.user) return false;
    const ids = this.user.identities || [];
    return (
      ids.some((i) => i.provider === "email") ||
      this.providers().indexOf("email") >= 0
    );
  },

  async init() {
    // Đọc tham số xác thực TRƯỚC khi tạo client (PKCE trả ?code=..., lỗi trả ?error=...)
    const q = new URLSearchParams(location.search);
    const h = new URLSearchParams((location.hash || "").split("?")[1] || "");
    const err = q.get("error") || h.get("error");
    this._hadCode = !!(q.get("code") || h.get("code"));
    this._bootError = err
      ? {
          code: q.get("error_code") || h.get("error_code") || err,
          desc: q.get("error_description") || h.get("error_description") || "",
        }
      : null;

    if (!window.supabase || !window.supabase.createClient) {
      this.disabled = true;
      this.ready = true;
      console.warn(
        "[auth] Chưa tải được Supabase JS (CDN) - kiểm tra thẻ script trong index.html.",
      );
      this.applyState();
      return;
    }
    if (!this.configured()) {
      this.disabled = true;
      this.ready = true;
      console.warn(
        "[auth] Thiếu SUPABASE_URL / SUPABASE_ANON_KEY trong APP_KEYS.",
      );
      this.applyState();
      return;
    }

    // MỘT client duy nhất. PKCE để không đụng hash router.
    this.client = window.supabase.createClient(
      AUTH_CONFIG.URL,
      AUTH_CONFIG.ANON_KEY,
      {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      },
    );

    // Dọn URL sau khi SDK đã đọc tham số - GIỮ hash để SPA không mất route
    const dirtyHash = location.hash && location.hash.indexOf("=") >= 0;
    if (location.search || dirtyHash) {
      const keepHash = location.hash && !dirtyHash ? location.hash : "";
      try {
        history.replaceState(null, "", this.redirectBase() + keepHash);
      } catch (e) {}
    }

    // MỘT listener duy nhất cho toàn vòng đời app
    this.client.auth.onAuthStateChange((event, session) => {
      const prevId = this.user && this.user.id;
      this.session = session || null;
      this.user = (session && session.user) || null;
      if (!this.user || (prevId && prevId !== this.user.id)) {
        this.profile = null;
        this.profileError = null;
      }
      this.ready = true;
      this.applyState();
      // Không gọi API Supabase khác trực tiếp trong callback (tránh deadlock SDK)
      setTimeout(() => this.afterChange(event, prevId), 0);
    });

    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) console.warn("[auth] getSession:", error.message);
      this.session = (data && data.session) || null;
      this.user = (this.session && this.session.user) || null;
    } catch (e) {
      console.warn("[auth] getSession:", e);
    }
    this.ready = true;
    this.applyState();
    if (this.user) this.ensureProfile();

    if (this._bootError) {
      const c = this._bootError.code;
      const msg =
        c === "otp_expired"
          ? "Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại yêu cầu mới."
          : c === "access_denied"
            ? "Bạn đã hủy đăng nhập Google."
            : "Xác thực không thành công. Vui lòng thử lại.";
      Toast.show(msg, c === "access_denied" ? "info" : "error");
      if (c !== "access_denied")
        console.warn("[auth] callback:", this._bootError);
      this._bootError = null;
    }
  },

  async afterChange(event, prevId) {
    if (event === "PASSWORD_RECOVERY") {
      AuthUI.open("reset");
      return;
    }
    if (event === "SIGNED_IN") {
      if (this.user) this.ensureProfile();
      if (this._hadCode) {
        // quay về từ link email / OAuth
        this._hadCode = false;
        Toast.show(
          "Xác thực thành công. Xin chào " + this.displayName() + "!",
          "success",
        );
      }
      try {
        // khôi phục route dự định trước khi rời trang đi OAuth
        const back = sessionStorage.getItem("qn_auth_return");
        if (back) {
          sessionStorage.removeItem("qn_auth_return");
          if (
            (!location.hash || location.hash === "#home") &&
            /^#[a-z-]+(\/[a-z0-9-]+)?$/i.test(back)
          )
            location.hash = back;
        }
      } catch (e) {}
      AuthUI.onSignedIn();
    }
    if (event === "SIGNED_OUT" && prevId && !this._signingOut) {
      Toast.show(
        "Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.",
        "info",
      );
    }
    if (event === "USER_UPDATED") this.applyState();
  },

  applyState() {
    AuthUI.renderNav();
    if (Router.current === "account" && Pages.built.account)
      AccountPage.render();
    const slot = $("#co-save-profile-slot"); // checkout đang mở → cập nhật khối lưu hồ sơ
    if (slot && $("#checkout-form"))
      slot.innerHTML = Checkout.saveProfileBlock();
  },

  ensureProfile() {
    if (!this.client || !this.user) return Promise.resolve(null);
    if (this.profile) return Promise.resolve(this.profile);
    if (this._profilePromise) return this._profilePromise;
    const uid = this.user.id;
    this.profileLoading = true;
    this.profileError = null;
    this.applyState();
    this._profilePromise = (async () => {
      try {
        let { data, error } = await this.client
          .from("profiles")
          .select("*")
          .eq("id", uid)
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          // lần đầu đăng nhập → tạo hồ sơ của CHÍNH mình (RLS with check)
          const meta = this.user.user_metadata || {};
          const ins = await this.client
            .from("profiles")
            .insert({ id: uid, full_name: meta.full_name || "" })
            .select()
            .single();
          if (ins.error) {
            if (ins.error.code === "23505") {
              // tab khác vừa tạo → đọc lại
              const re = await this.client
                .from("profiles")
                .select("*")
                .eq("id", uid)
                .maybeSingle();
              if (re.error) throw re.error;
              data = re.data;
            } else throw ins.error;
          } else data = ins.data;
        }
        if (this.user && this.user.id === uid) {
          this.profile = data;
          this.profileError = null;
        }
      } catch (e) {
        this.profile = null;
        this.profileError = this.profileErrorCode(e);
        this.profileErrorInfo = {
          code: (e && e.code) || "",
          message: (e && e.message) || "",
        };
        console.warn(
          "[auth] profiles:",
          e && e.code,
          e && e.message,
          e && e.hint,
        );
      } finally {
        this.profileLoading = false;
        this._profilePromise = null;
        this.applyState();
      }
      return this.profile;
    })();
    return this._profilePromise;
  },

  async updateProfile(fields) {
    if (!this.client || !this.user) throw { message: "Chưa đăng nhập." };
    const payload = {
      id: this.user.id, // RLS: auth.uid() = id
      full_name: (fields.full_name || "").trim(),
      phone: (fields.phone || "").trim(),
      address: (fields.address || "").trim(),
      ward: (fields.ward || "").trim(),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await this.client
      .from("profiles")
      .upsert(payload, { onConflict: "id" })
      .select()
      .single();
    if (error) throw error;
    this.profile = data;
    return data;
  },

  prefillCheckout() {
    if (!this.user) return;
    const d = Checkout.draft;
    const fill = () => {
      const p = this.profile || {};
      const map = {
        name: this.displayName(),
        email: this.user.email,
        phone: p.phone || "",
        address: [p.address, p.ward].filter(Boolean).join(", "),
      };
      Object.keys(map).forEach((k) => {
        if (!d[k] && map[k]) {
          // KHÔNG đè giá trị khách đang gõ
          d[k] = map[k];
          const inp = $("#co-" + k);
          if (inp && !inp.value) inp.value = map[k];
        }
      });
    };
    fill();
    if (!this.profile && !this.profileError)
      this.ensureProfile().then(() => {
        if ($("#checkout-form") && this.user) fill();
      });
  },

  async saveProfileFromCheckout(v) {
    try {
      // address lúc này đã gồm phường/xã → xóa ward để lần autofill sau không bị lặp
      await this.updateProfile({
        full_name: v.name,
        phone: v.phone,
        address: v.address,
        ward: "",
      });
      this.applyState();
      Toast.show("Đã lưu thông tin nhận hàng vào hồ sơ tài khoản.", "success");
    } catch (e) {
      Toast.show(
        "Đơn đã gửi nhưng chưa lưu được hồ sơ: " + this.dbMessage(e),
        "error",
      );
    }
  },

  async resend(email, btn) {
    if (!this.client) {
      Toast.show("Hệ thống xác thực chưa sẵn sàng.", "error");
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Toast.show("Email không hợp lệ để gửi lại thư.", "error");
      return;
    }
    const wait = AUTH_CONFIG.RESEND_COOLDOWN_MS - (Date.now() - this._resendAt);
    if (wait > 0) {
      Toast.show(
        "Vui lòng đợi " + Math.ceil(wait / 1000) + " giây rồi gửi lại.",
        "info",
      );
      return;
    }
    this._resendAt = Date.now();
    const orig = btn ? btn.innerHTML : "";
    if (btn) {
      btn.disabled = true;
      btn.innerHTML =
        '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang gửi…';
    }
    try {
      const { error } = await this.client.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: this.redirectBase() },
      });
      if (error) throw error;
      Toast.show(
        "Đã gửi lại thư xác minh tới " + email + ". Kiểm tra cả mục Spam.",
        "success",
      );
    } catch (e) {
      this._resendAt = 0;
      Toast.show(this.message(e), "error");
    } finally {
      if (btn && btn.isConnected) {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }
  },

  async signOut() {
    if (!this.client || !this.user || this._signingOut) return;
    this._signingOut = true;
    AuthUI.closeMenu();
    try {
      const { error } = await this.client.auth.signOut();
      if (error) throw error;
      this.user = null;
      this.session = null;
      this.profile = null;
      this.profileError = null;
      this.applyState(); // listener SIGNED_OUT cũng chạy - idempotent
      Toast.show("Đã đăng xuất. Giỏ hàng của bạn vẫn được giữ.", "success");
      if (Modal.isOpen && $("#auth-modal")) Modal.close();
      if (Router.current === "account") Router.go("home");
    } catch (e) {
      Toast.show(this.message(e), "error");
    } finally {
      this._signingOut = false;
    }
  },

  message(e) {
    const code = (e && (e.code || e.error_code)) || "";
    const msg = String((e && e.message) || e || "").toLowerCase();
    if (e && e.name === "TypeError")
      return "Không thể kết nối máy chủ xác thực. Kiểm tra Internet rồi thử lại.";
    if (code === "invalid_credentials" || msg.includes("invalid login"))
      return "Email hoặc mật khẩu chưa đúng.";
    if (code === "email_not_confirmed" || msg.includes("email not confirmed"))
      return "Email chưa được xác minh. Mở thư xác minh hoặc bấm gửi lại bên dưới.";
    if (
      code === "over_email_send_rate_limit" ||
      code === "over_request_rate_limit" ||
      (e && e.status === 429)
    )
      return "Bạn thao tác quá nhanh. Vui lòng đợi khoảng 1 phút rồi thử lại.";
    if (
      code === "weak_password" ||
      msg.includes("weak password") ||
      msg.includes("password should")
    )
      return "Mật khẩu chưa đạt yêu cầu bảo mật của hệ thống (tối thiểu 6 ký tự; có thể bị yêu cầu mạnh hơn).";
    if (code === "same_password" || msg.includes("different from the old"))
      return "Mật khẩu mới phải khác mật khẩu hiện tại.";
    if (code === "otp_expired" || msg.includes("expired"))
      return "Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại yêu cầu mới.";
    if (code === "reauthentication_needed")
      return "Vì bảo mật, vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.";
    if (msg.includes("provider is not enabled") || code === "validation_failed")
      return "Đăng nhập Google chưa được bật/cấu hình trên Supabase. Xem hướng dẫn Dashboard.";
    if (msg.includes("already") && msg.includes("confirm"))
      return "Email này đã được xác minh. Bạn có thể đăng nhập.";
    if (code === "user_already_exists" || msg.includes("already registered"))
      return "Đăng ký chưa hoàn tất. Nếu bạn đã có tài khoản, hãy đăng nhập hoặc dùng Quên mật khẩu.";
    return this.dbMessage(e);
  },
  dbMessage(e) {
    const code = (e && e.code) || "";
    if (code === "42P01" || code === "PGRST205")
      return "Bảng hồ sơ chưa được khởi tạo. Quản trị cần chạy SQL tạo bảng profiles (mục VI).";
    if (code === "42501" || (e && e.status === 403))
      return "Bạn không có quyền thao tác trên hồ sơ này (RLS từ chối). Kiểm tra chính sách trên Supabase.";
    if (e && e.name === "TypeError")
      return "Không thể kết nối cơ sở dữ liệu. Kiểm tra Internet rồi thử lại.";
    return "Có lỗi xảy ra. Vui lòng thử lại.";
  },
  profileErrorCode(e) {
    const c = (e && e.code) || "";
    if (c === "42P01" || c === "PGRST205") return "missing";
    if (c === "42501" || (e && (e.status === 403 || e.status === 401)))
      return "denied";
    return "network";
  },
};

/* ---------- PHASE 5: AUTH UI (modal dùng chung + navbar) ---------- */
const AuthUI = {
  view: "login",
  busy: false,
  pendingEmail: "",
  lastLoginEmail: "",
  _resumeCheckout: false,
  _menuOpen: false,
  G: '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',

  modalOpen() {
    return Modal.isOpen && !!$("#auth-modal");
  },
  open(view) {
    if (Auth.disabled || !Auth.client) {
      Toast.show(
        Auth.configured()
          ? "Không tải được thư viện Supabase (cần Internet). Tải lại trang để thử."
          : "Chưa cấu hình Supabase: thêm SUPABASE_URL và SUPABASE_ANON_KEY vào APP_KEYS.",
        "error",
      );
      return;
    }
    this._resumeCheckout = !!$("#checkout-form"); // mở auth từ checkout → quay lại checkout sau khi đăng nhập
    this.view = view || "login";
    Modal.open(
      '<div class="auth-modal" id="auth-modal">' +
        '<div class="auth-head"><span class="auth-logo"><i class="fa-solid fa-mountain-sun"></i></span>' +
        "<div><strong>QUẢNG NGÃI</strong><em>Tài khoản du lịch của bạn</em></div></div>" +
        '<div id="auth-body">' +
        this.body() +
        "</div></div>",
    );
    this.focusFirst();
    Translator.scheduleRefresh();
  },
  setView(v) {
    if (!this.modalOpen()) return this.open(v);
    this.view = v;
    const b = $("#auth-body");
    if (b) {
      b.innerHTML = this.body();
      this.focusFirst();
      Translator.scheduleRefresh();
    }
  },
  focusFirst() {
    const f = $("#auth-body input");
    if (f) f.focus();
  },

  body() {
    switch (this.view) {
      case "register":
        return this.vRegister();
      case "forgot":
        return this.vForgot();
      case "forgot-sent":
        return this.vForgotSent();
      case "sent":
        return this.vSent();
      case "reset":
        return this.vReset();
      case "reset-done":
        return this.vResetDone();
      default:
        return this.vLogin();
    }
  },
  tabs(active) {
    return (
      '<div class="auth-tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' +
      (active === "login") +
      '" class="auth-tab' +
      (active === "login" ? " active" : "") +
      '" data-action="auth-view" data-view="login">Đăng nhập</button>' +
      '<button type="button" role="tab" aria-selected="' +
      (active === "register") +
      '" class="auth-tab' +
      (active === "register" ? " active" : "") +
      '" data-action="auth-view" data-view="register">Đăng ký</button></div>'
    );
  },
  field(id, label, type, ph, auto, val) {
    const eye = type === "password";
    return (
      '<div class="co-field" data-field="' +
      id +
      '"><label for="auth-' +
      id +
      '">' +
      label +
      "</label>" +
      '<div class="auth-input-wrap"><input id="auth-' +
      id +
      '" name="' +
      id +
      '" type="' +
      type +
      '" autocomplete="' +
      auto +
      '" placeholder="' +
      ph +
      '" value="' +
      esc(val || "") +
      '">' +
      (eye
        ? '<button type="button" class="auth-eye" data-action="auth-toggle-pass" data-target="auth-' +
          id +
          '" aria-label="Hiện/ẩn mật khẩu"><i class="fa-regular fa-eye"></i></button>'
        : "") +
      '</div><span class="co-err" data-err="' +
      id +
      '"></span></div>'
    );
  },
  submitBtn(label) {
    return (
      '<button type="submit" id="auth-submit" class="btn btn-primary btn-block cf-submit">' +
      '<i class="fa-solid fa-paper-plane btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i>' +
      '<span class="btn-label">' +
      label +
      "</span></button>"
    );
  },
  googleBtn() {
    return (
      '<div class="auth-or"><span>hoặc</span></div>' +
      '<button type="button" class="btn-google" data-action="auth-google">' +
      this.G +
      "<span>Tiếp tục với Google</span></button>"
    );
  },
  vLogin() {
    return (
      this.tabs("login") +
      '<form id="auth-form" data-mode="login" novalidate>' +
      this.field(
        "email",
        "Email",
        "email",
        "ban@email.com",
        "email",
        this.lastLoginEmail,
      ) +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "••••••••",
        "current-password",
      ) +
      '<div class="auth-links-row"><button type="button" class="btn-link" data-action="auth-view" data-view="forgot">Quên mật khẩu?</button></div>' +
      '<p class="form-status" id="auth-status"></p><div id="auth-extra"></div>' +
      this.submitBtn("Đăng nhập") +
      "</form>" +
      this.googleBtn() +
      '<p class="auth-foot">Chưa có tài khoản? <button type="button" data-action="auth-view" data-view="register">Đăng ký ngay</button></p>'
    );
  },
  vRegister() {
    return (
      this.tabs("register") +
      '<form id="auth-form" data-mode="register" novalidate>' +
      this.field("name", "Họ và tên", "text", "Nguyễn Văn A", "name") +
      this.field("email", "Email", "email", "ban@email.com", "email") +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "Tối thiểu 6 ký tự",
        "new-password",
      ) +
      this.field(
        "confirm",
        "Nhập lại mật khẩu",
        "password",
        "Nhập lại mật khẩu",
        "new-password",
      ) +
      '<p class="auth-note"><i class="fa-solid fa-circle-info"></i> Sau khi đăng ký, bạn cần mở thư xác minh gửi tới email trước khi đăng nhập.</p>' +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Tạo tài khoản") +
      "</form>" +
      this.googleBtn() +
      '<p class="auth-foot">Đã có tài khoản? <button type="button" data-action="auth-view" data-view="login">Đăng nhập</button></p>'
    );
  },
  vForgot() {
    return (
      '<h2 class="auth-title">Khôi phục mật khẩu</h2>' +
      '<p class="auth-sub">Nhập email tài khoản - chúng tôi sẽ gửi liên kết đặt lại mật khẩu.</p>' +
      '<form id="auth-form" data-mode="forgot" novalidate>' +
      this.field(
        "email",
        "Email",
        "email",
        "ban@email.com",
        "email",
        this.lastLoginEmail,
      ) +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Gửi thư khôi phục") +
      "</form>" +
      '<p class="auth-foot"><button type="button" data-action="auth-view" data-view="login"><i class="fa-solid fa-arrow-left"></i> Quay lại đăng nhập</button></p>'
    );
  },
  vForgotSent() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico"><i class="fa-solid fa-paper-plane"></i></span>' +
      "<h2>Kiểm tra hộp thư</h2>" +
      "<p>Nếu địa chỉ <strong>" +
      esc(this.pendingEmail) +
      "</strong> có trong hệ thống, thư khôi phục đã được gửi. Kiểm tra cả mục Spam/Quảng cáo.</p>" +
      '<div class="auth-sent-actions"><button type="button" class="btn btn-dark" data-action="auth-view" data-view="login">Quay lại đăng nhập</button></div></div>'
    );
  },
  vSent() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico"><i class="fa-regular fa-envelope"></i></span>' +
      "<h2>Xác minh email của bạn</h2>" +
      "<p>Yêu cầu đăng ký đã được ghi nhận. Vui lòng mở thư xác minh gửi tới <strong>" +
      esc(this.pendingEmail) +
      "</strong> để kích hoạt tài khoản. Không thấy thư? Kiểm tra Spam hoặc gửi lại.</p>" +
      '<p class="auth-note">Bạn chưa đăng nhập cho tới khi xác minh email thành công.</p>' +
      '<div class="auth-sent-actions">' +
      '<button type="button" class="btn btn-dark" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư xác minh</button>' +
      '<button type="button" class="btn btn-line" data-action="auth-view" data-view="login">Quay lại đăng nhập</button></div></div>'
    );
  },
  vReset() {
    if (!Auth.user)
      return '<div class="auth-sent"><h2>Liên kết không hợp lệ</h2><p>Phiên khôi phục không tồn tại hoặc đã hết hạn. Hãy gửi lại yêu cầu quên mật khẩu.</p><div class="auth-sent-actions"><button type="button" class="btn btn-dark" data-action="auth-view" data-view="forgot">Gửi lại yêu cầu</button></div></div>';
    return (
      '<h2 class="auth-title">Đặt lại mật khẩu</h2>' +
      '<p class="auth-sub">Tạo mật khẩu mới cho <strong>' +
      esc(Auth.user.email) +
      "</strong>.</p>" +
      '<form id="auth-form" data-mode="reset" novalidate>' +
      this.field(
        "password",
        "Mật khẩu mới",
        "password",
        "Tối thiểu 6 ký tự",
        "new-password",
      ) +
      this.field(
        "confirm",
        "Xác nhận mật khẩu mới",
        "password",
        "Nhập lại mật khẩu",
        "new-password",
      ) +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Cập nhật mật khẩu") +
      "</form>"
    );
  },
  vResetDone() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico ok"><i class="fa-solid fa-circle-check"></i></span>' +
      "<h2>Mật khẩu đã được cập nhật</h2><p>Bạn có thể tiếp tục sử dụng website với phiên đăng nhập hiện tại.</p>" +
      '<div class="auth-sent-actions"><button type="button" class="btn btn-primary" data-action="auth-continue">Tiếp tục sử dụng website</button>' +
      '<button type="button" class="btn btn-line" data-action="goto" data-route="account">Về tài khoản</button></div></div>'
    );
  },

  status(type, msg) {
    const s = $("#auth-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  setBusy(on) {
    this.busy = on;
    const b = $("#auth-submit");
    if (!b) return;
    b.disabled = on;
    b.classList.toggle("loading", on);
    const labels = {
      login: "Đăng nhập",
      register: "Tạo tài khoản",
      forgot: "Gửi thư khôi phục",
      reset: "Cập nhật mật khẩu",
    };
    b.querySelector(".btn-label").textContent = on
      ? "Đang xử lý…"
      : labels[this.view] || "Gửi";
  },

  async submit() {
    if (this.busy || !Auth.client) return;
    const f = $("#auth-form");
    if (!f) return;
    const mode = f.dataset.mode;
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const email = get("email");
    const errs = {};
    if (mode !== "reset" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errs.email = "Email chưa hợp lệ.";
    if (mode === "register" && get("name").length < 2)
      errs.name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    if (mode !== "forgot") {
      const p = f.elements.password ? f.elements.password.value : "";
      if (p.length < AUTH_CONFIG.MIN_PASSWORD)
        errs.password =
          "Mật khẩu tối thiểu " + AUTH_CONFIG.MIN_PASSWORD + " ký tự.";
      if (
        (mode === "register" || mode === "reset") &&
        f.elements.confirm.value !== p
      )
        errs.confirm = "Mật khẩu xác nhận chưa khớp.";
    }
    let first = null;
    ["name", "email", "password", "confirm"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first && f.elements[n]) first = f.elements[n];
    });
    if (first) {
      this.status("err", "Vui lòng kiểm tra các trường được đánh dấu.");
      first.focus();
      return;
    }
    this.setBusy(true);
    try {
      if (mode === "login")
        await this.doLogin(email, f.elements.password.value);
      else if (mode === "register")
        await this.doRegister(get("name"), email, f.elements.password.value);
      else if (mode === "forgot") await this.doForgot(email);
      else if (mode === "reset") await this.doReset(f.elements.password.value);
    } catch (e) {
      this.status("err", Auth.message(e));
      console.warn("[auth] submit:", e && e.code, e && e.message);
    } finally {
      this.setBusy(false);
    }
  },

  async doLogin(email, password) {
    this.status("info", "Đang đăng nhập…");
    const { data, error } = await Auth.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      this.lastLoginEmail = email; // giữ email, không reset form
      this.status("err", Auth.message(error));
      if (error.code === "email_not_confirmed") {
        this.pendingEmail = email;
        const ex = $("#auth-extra");
        if (ex)
          ex.innerHTML =
            '<button type="button" class="btn btn-line btn-sm" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư xác minh</button>';
      }
      return;
    }
    Auth.session = data.session;
    Auth.user = data.user;
    Auth.applyState();
    Toast.show(
      "Đăng nhập thành công. Xin chào " + (Auth.displayName() || email) + "!",
      "success",
    );
    this.finishAuth();
  },
  async doRegister(name, email, password) {
    this.status("info", "Đang tạo tài khoản…");
    const { data, error } = await Auth.client.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: Auth.redirectBase(),
      },
    });
    if (error) {
      this.status("err", Auth.message(error));
      return;
    }
    if (data.session) {
      // Dashboard đang TẮT email confirmation → theo đúng phản hồi thật
      Auth.session = data.session;
      Auth.user = data.user;
      Auth.applyState();
      Toast.show("Tạo tài khoản thành công. Xin chào " + name + "!", "success");
      this.finishAuth();
      return;
    }
    // Cần xác minh (kể cả email đã tồn tại - Supabase trả user "mờ hoá", không lộ tài khoản)
    this.pendingEmail = email;
    this.setView("sent");
  },
  async doForgot(email) {
    this.status("info", "Đang gửi thư khôi phục…");
    const { error } = await Auth.client.auth.resetPasswordForEmail(email, {
      redirectTo: Auth.redirectBase(),
    });
    if (error) {
      this.status("err", Auth.message(error));
      return;
    }
    this.pendingEmail = email;
    this.setView("forgot-sent"); // thông báo trung tính, không tiết lộ tài khoản tồn tại hay không
  },
  async doReset(password) {
    this.status("info", "Đang cập nhật mật khẩu…");
    const { data, error } = await Auth.client.auth.updateUser({ password });
    if (error) {
      this.status("err", Auth.message(error));
      return;
    }
    if (data.user) {
      Auth.user = data.user;
      Auth.applyState();
    }
    this.setView("reset-done");
    Toast.show("Mật khẩu đã được cập nhật.", "success");
  },

  async google(btn) {
    if (this.busy || !Auth.client) return;
    this.busy = true;
    const label = btn ? btn.querySelector("span") : null;
    const old = label ? label.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.classList.add("loading");
      if (label) label.textContent = "Đang chuyển tới Google…";
    }
    try {
      sessionStorage.setItem("qn_auth_return", location.hash || "#home");
    } catch (e) {}
    const { data, error } = await Auth.client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: Auth.redirectBase(), skipBrowserRedirect: true },
    });
    if (error || !data || !data.url) {
      this.busy = false;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("loading");
        if (label) label.textContent = old;
      }
      const m = Auth.message(
        error || { message: "Không tạo được phiên OAuth." },
      );
      this.status("err", m);
      Toast.show(m, "error");
      return;
    }
    location.assign(data.url);
  },

  finishAuth() {
    const resume = this._resumeCheckout;
    this._resumeCheckout = false;
    Modal.close();
    if (resume && Cart.items.length) Checkout.open(); // draft còn nguyên trong RAM
  },
  onSignedIn() {
    if (this.modalOpen() && this.view !== "reset" && this.view !== "reset-done")
      this.finishAuth();
  },

  renderNav() {
    const box = $("#nav-account");
    if (box) {
      if (!Auth.ready) {
        box.innerHTML =
          '<span class="nav-auth-skeleton" aria-hidden="true"></span>';
      } else if (!Auth.user) {
        box.innerHTML =
          '<button type="button" class="nav-register" data-action="auth-register">Đăng ký</button>' +
          '<button type="button" class="nav-login" data-action="login"><i class="fa-regular fa-user"></i> Đăng nhập</button>';
      } else {
        const name = Auth.displayName();
        box.innerHTML =
          '<button type="button" class="nav-acct-chip" data-action="account-menu" aria-haspopup="true" aria-expanded="' +
          this._menuOpen +
          '">' +
          '<span class="nav-acct-avatar">' +
          esc(Auth.initials()) +
          "</span>" +
          '<span class="nav-acct-name">' +
          esc(name) +
          "</span>" +
          '<i class="fa-solid fa-chevron-down"></i></button>' +
          '<div class="nav-acct-menu' +
          (this._menuOpen ? " open" : "") +
          '" role="menu">' +
          '<div class="nav-acct-head"><strong>' +
          esc(name) +
          "</strong><span>" +
          esc(Auth.user.email) +
          "</span></div>" +
          '<button type="button" role="menuitem" data-action="goto" data-route="account"><i class="fa-regular fa-user"></i> Tài khoản của tôi</button>' +
          '<button type="button" role="menuitem" data-action="account-edit-nav"><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa hồ sơ</button>' +
          '<button type="button" role="menuitem" class="nav-acct-out" data-action="auth-signout"><i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng xuất</button>' +
          "</div>";
      }
    }
    const mm = $("#mm-auth-btn");
    if (mm) {
      if (Auth.ready && Auth.user) {
        mm.dataset.action = "goto";
        mm.dataset.route = "account";
        mm.innerHTML = '<i class="fa-regular fa-user"></i> Tài khoản của tôi';
      } else {
        mm.dataset.action = "login";
        delete mm.dataset.route;
        mm.innerHTML = '<i class="fa-regular fa-user"></i> Đăng nhập / Đăng ký';
      }
    }
  },
  toggleMenu() {
    this._menuOpen = !this._menuOpen;
    this.renderNav();
  },
  closeMenu() {
    if (this._menuOpen) {
      this._menuOpen = false;
      this.renderNav();
    }
  },
};

/* ---------- PHASE 5: PAGE ACCOUNT (#account) ---------- */
const AccountPage = {
  title: "Tài khoản",
  el: null,
  editing: false,
  saving: false,
  pendingEdit: false,
  _pwBusy: false,
  _pwMsg: null,

  build(el) {
    this.el = el;
    this.render();
  },
  onShow() {
    this.render();
    if (this.pendingEdit && Auth.user) {
      this.pendingEdit = false;
      this.startEdit();
    }
    if (
      Auth.user &&
      !Auth.profile &&
      !Auth.profileLoading &&
      !Auth.profileError
    )
      Auth.ensureProfile();
  },

  render() {
    const el = this.el || $("#page-account");
    if (!el) return;
    if (Auth.disabled) {
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="acct-gate-ico"><i class="fa-solid fa-triangle-exclamation"></i></span><h2>Hệ thống tài khoản chưa sẵn sàng</h2><p>' +
        (Auth.configured()
          ? "Không tải được thư viện Supabase (cần Internet). Tải lại trang để thử."
          : "Quản trị cần thêm SUPABASE_URL và SUPABASE_ANON_KEY vào APP_KEYS trong index.html.") +
        '</p><button type="button" class="btn btn-dark" data-action="retry-boot"><i class="fa-solid fa-rotate-left"></i> Tải lại</button></div></div>';
      return;
    }
    if (!Auth.ready) {
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="ml-spin"></span><p>Đang kiểm tra phiên đăng nhập…</p></div></div>';
      return;
    }
    if (!Auth.user) {
      this.editing = false;
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="acct-gate-ico"><i class="fa-solid fa-user-lock"></i></span><h2>Khu vực tài khoản</h2><p>Đăng nhập để quản lý hồ sơ, địa chỉ nhận hàng và bảo mật. Bạn vẫn có thể đặt hàng không cần tài khoản.</p><div class="acct-gate-actions"><button type="button" class="btn btn-primary" data-action="login"><i class="fa-regular fa-user"></i> Đăng nhập</button><button type="button" class="btn btn-line" data-action="auth-register">Tạo tài khoản</button></div></div></div>';
      Translator.scheduleRefresh();
      return;
    }
    const u = Auth.user,
      name = Auth.displayName(),
      verified = !!u.email_confirmed_at;
    const provs = Auth.providers();
    const chips =
      (Auth.isEmailAccount()
        ? '<span class="acct-prov"><i class="fa-regular fa-envelope"></i> Email</span>'
        : "") +
      (provs.indexOf("google") >= 0
        ? '<span class="acct-prov"><i class="fa-brands fa-google"></i> Google</span>'
        : "") +
      '<span class="acct-prov"><i class="fa-regular fa-calendar"></i> Tham gia ' +
      esc(new Date(u.created_at).toLocaleDateString("vi-VN")) +
      "</span>";
    el.innerHTML =
      '<div class="acct-hero"><div class="container acct-hero-inner">' +
      '<span class="acct-avatar">' +
      esc(Auth.initials()) +
      "</span>" +
      '<div class="acct-hero-main"><span class="kicker kicker--light">Tài khoản</span><h1>Xin chào, ' +
      esc(name) +
      "!</h1>" +
      '<p class="acct-email"><i class="fa-regular fa-envelope"></i> ' +
      esc(u.email) +
      (verified
        ? ' <span class="acct-verify ok"><i class="fa-solid fa-circle-check"></i> Đã xác minh</span>'
        : ' <span class="acct-verify no"><i class="fa-solid fa-circle-exclamation"></i> Chưa xác minh</span>') +
      '</p><div class="acct-provs">' +
      chips +
      "</div></div>" +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="auth-signout"><i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng xuất</button>' +
      "</div></div>" +
      (verified
        ? ""
        : '<div class="container"><div class="acct-verify-banner"><i class="fa-solid fa-envelope-circle-check"></i><div><strong>Email chưa được xác minh.</strong> Mở thư chúng tôi đã gửi tới ' +
          esc(u.email) +
          " (kiểm tra cả Spam) để bảo vệ tài khoản.</div>" +
          '<button type="button" class="btn btn-dark btn-sm" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư</button></div></div>') +
      '<div class="page-body"><div class="container acct-grid">' +
      this.profileCard() +
      this.securityCard() +
      "</div></div>";
    Reveal.bind(el);
    Translator.scheduleRefresh();
  },

  profileCard() {
    const head =
      '<h3><i class="fa-solid fa-address-card"></i> Hồ sơ cá nhân</h3>';
    if (Auth.profileError) {
      const map = {
        missing: [
          "Bảng hồ sơ chưa được khởi tạo",
          "Chạy SQL tạo bảng public.profiles trong Supabase Dashboard → SQL Editor.",
        ],
        schema: [
          "Bảng profiles thiếu cột",
          "Chạy ALTER TABLE bổ sung full_name / phone / address / ward / updated_at rồi tải lại trang.",
        ],
        grants: [
          "Thiếu quyền truy cập bảng (GRANT)",
          "RLS có thể đã đúng, nhưng role authenticated chưa được GRANT SELECT/INSERT/UPDATE trên public.profiles.",
        ],
        denied: [
          "RLS đang từ chối thao tác",
          "Thường do thiếu policy INSERT (bắt buộc WITH CHECK) hoặc policy UPDATE sai điều kiện. Kiểm tra pg_policies.",
        ],
        network: [
          "Chưa tải được hồ sơ",
          "Kiểm tra kết nối Internet rồi thử lại.",
        ],
      };
      const m = map[Auth.profileError] || map.network;
      const info = Auth.profileErrorInfo;
      return (
        '<div class="acct-card">' +
        head +
        '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> <strong>' +
        m[0] +
        ".</strong> " +
        m[1] +
        "</div>" +
        (info && info.code
          ? '<p class="acct-hint"><i class="fa-solid fa-bug"></i> Chi tiết kỹ thuật: <code>' +
            esc(info.code) +
            "</code> - " +
            esc(info.message) +
            "</p>"
          : "") +
        '<button type="button" class="btn btn-line btn-sm acct-retry" data-action="account-retry-profile"><i class="fa-solid fa-rotate-left"></i> Thử lại</button></div>'
      );
    }
    if (Auth.profileLoading && !Auth.profile) {
      return (
        '<div class="acct-card">' +
        head +
        '<div class="acct-skel"></div><div class="acct-skel"></div><div class="acct-skel"></div><div class="acct-skel"></div><p class="acct-hint">Đang tải hồ sơ…</p></div>'
      );
    }
    const p = Auth.profile || {};
    if (this.editing) {
      const f = (id, label, val, ph, type) =>
        '<div class="co-field" data-field="' +
        id +
        '"><label for="pf-' +
        id +
        '">' +
        label +
        '</label><input id="pf-' +
        id +
        '" name="' +
        id +
        '" type="' +
        (type || "text") +
        '" value="' +
        esc(val || "") +
        '" placeholder="' +
        ph +
        '"><span class="co-err" data-err="' +
        id +
        '"></span></div>';
      return (
        '<div class="acct-card"><h3><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa hồ sơ</h3><form id="profile-form" novalidate>' +
        f("full_name", "Họ và tên *", p.full_name, "Nguyễn Văn A") +
        f("phone", "Số điện thoại", p.phone, "09xx xxx xxx", "tel") +
        f(
          "address",
          "Địa chỉ nhận hàng",
          p.address,
          "Số nhà, đường, thôn/tổ…",
        ) +
        f("ward", "Phường / Xã", p.ward, "VD: Phường Kon Tum") +
        '<p class="form-status" id="profile-status"></p>' +
        '<div class="acct-form-actions"><button type="submit" id="profile-save-btn" class="btn btn-primary cf-submit"><i class="fa-solid fa-floppy-disk btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i><span class="btn-label">Lưu thay đổi</span></button>' +
        '<button type="button" class="btn btn-line" data-action="account-cancel">Hủy</button></div></form></div>'
      );
    }
    const row = (icon, label, val) =>
      '<div class="fact"><i class="fa-solid ' +
      icon +
      '"></i><div><span>' +
      label +
      "</span><strong>" +
      esc(val || "Chưa cập nhật") +
      "</strong></div></div>";
    return (
      '<div class="acct-card"><div class="acct-card-head">' +
      head +
      '<button type="button" class="btn btn-line btn-sm" data-action="account-edit"><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa</button></div>' +
      row("fa-user", "Họ và tên", p.full_name) +
      row("fa-phone", "Số điện thoại", p.phone) +
      row("fa-location-dot", "Địa chỉ nhận hàng", p.address) +
      row("fa-map-pin", "Phường / Xã", p.ward) +
      '<p class="acct-hint"><i class="fa-solid fa-circle-info"></i> Thông tin này dùng để tự điền khi đặt hàng. Email đăng nhập do Supabase Auth quản lý.</p></div>'
    );
  },

  securityCard() {
    const head =
      '<h3><i class="fa-solid fa-shield-halved"></i> Bảo mật tài khoản</h3>';
    if (!Auth.isEmailAccount()) {
      return (
        '<div class="acct-card">' +
        head +
        '<div class="co-warn"><i class="fa-brands fa-google"></i> Tài khoản đăng nhập bằng Google. Mật khẩu do Google quản lý - website không thể đổi mật khẩu Google giúp bạn. Hãy quản lý tại myaccount.google.com.</div></div>'
      );
    }
    const pw = (id, label) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="' +
      id +
      '">' +
      label +
      '</label><div class="auth-input-wrap"><input id="' +
      id +
      '" name="' +
      id +
      '" type="password" autocomplete="new-password" placeholder="••••••••">' +
      '<button type="button" class="auth-eye" data-action="auth-toggle-pass" data-target="' +
      id +
      '" aria-label="Hiện/ẩn mật khẩu"><i class="fa-regular fa-eye"></i></button></div><span class="co-err" data-err="' +
      id +
      '"></span></div>';
    const msg = this._pwMsg;
    this._pwMsg = null;
    return (
      '<div class="acct-card">' +
      head +
      '<form id="password-form" novalidate>' +
      pw("acct-pass", "Mật khẩu mới") +
      pw("acct-pass2", "Xác nhận mật khẩu mới") +
      '<p class="form-status' +
      (msg ? " " + msg.type : "") +
      '" id="acct-pass-status">' +
      (msg ? esc(msg.text) : "") +
      "</p>" +
      '<button type="submit" id="acct-pass-btn" class="btn btn-dark cf-submit"><i class="fa-solid fa-key btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i><span class="btn-label">Cập nhật mật khẩu</span></button></form></div>'
    );
  },

  startEdit() {
    if (!Auth.user) return;
    if (!Auth.profile) {
      Toast.show("Hồ sơ đang tải, vui lòng đợi giây lát.", "info");
      Auth.ensureProfile();
      return;
    }
    this.editing = true;
    this.render();
    const f = $("#pf-full_name");
    if (f) f.focus();
  },
  cancelEdit() {
    this.editing = false;
    this.render();
  },
  reloadProfile() {
    Auth.profile = null;
    Auth.profileError = null;
    Auth._profilePromise = null;
    Auth.ensureProfile();
  },

  async save() {
    if (this.saving || !Auth.user) return;
    const f = $("#profile-form");
    if (!f) return;
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const v = {
      full_name: get("full_name"),
      phone: get("phone"),
      address: get("address"),
      ward: get("ward"),
    };
    const errs = {};
    if (v.full_name.length < 2)
      errs.full_name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    if (v.phone && !/^(?:0|\+84)\d{9,10}$/.test(v.phone.replace(/[\s.-]/g, "")))
      errs.phone = "SĐT chưa hợp lệ (VD: 0912345678).";
    let first = null;
    ["full_name", "phone", "address", "ward"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first) first = f.elements[n];
    });
    if (first) {
      const s = $("#profile-status");
      if (s) {
        s.className = "form-status err";
        s.textContent = "Vui lòng kiểm tra các trường được đánh dấu.";
      }
      first.focus();
      return;
    }
    this.saving = true;
    const b = $("#profile-save-btn");
    if (b) {
      b.disabled = true;
      b.classList.add("loading");
      b.querySelector(".btn-label").textContent = "Đang lưu…";
    }
    try {
      await Auth.updateProfile(v);
      this.editing = false;
      Toast.show("Đã lưu hồ sơ cá nhân.", "success");
      Auth.applyState(); // render lại trang + navbar với dữ liệu mới
    } catch (e) {
      const s = $("#profile-status");
      if (s) {
        s.className = "form-status err";
        s.textContent = Auth.dbMessage(e);
      }
      console.warn("[auth] update profile:", e && e.code, e && e.message);
    } finally {
      this.saving = false;
      const bb = $("#profile-save-btn");
      if (bb) {
        bb.disabled = false;
        bb.classList.remove("loading");
        bb.querySelector(".btn-label").textContent = "Lưu thay đổi";
      }
    }
  },

  async changePassword() {
    if (this._pwBusy || !Auth.client || !Auth.user) return;
    const f = $("#password-form");
    if (!f) return;
    const p = f.elements["acct-pass"].value,
      p2 = f.elements["acct-pass2"].value;
    const errs = {};
    if (p.length < AUTH_CONFIG.MIN_PASSWORD)
      errs["acct-pass"] =
        "Mật khẩu tối thiểu " + AUTH_CONFIG.MIN_PASSWORD + " ký tự.";
    if (p2 !== p) errs["acct-pass2"] = "Mật khẩu xác nhận chưa khớp.";
    let first = null;
    ["acct-pass", "acct-pass2"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first) first = f.elements[n];
    });
    const st = $("#acct-pass-status");
    if (first) {
      if (st) {
        st.className = "form-status err";
        st.textContent = "Vui lòng kiểm tra các trường được đánh dấu.";
      }
      first.focus();
      return;
    }
    this._pwBusy = true;
    const b = $("#acct-pass-btn");
    if (b) {
      b.disabled = true;
      b.classList.add("loading");
      b.querySelector(".btn-label").textContent = "Đang cập nhật…";
    }
    try {
      const { error } = await Auth.client.auth.updateUser({ password: p });
      if (error) throw error;
      this._pwMsg = {
        type: "ok",
        text: "Mật khẩu đã được cập nhật thành công.",
      };
      Toast.show("Đã đổi mật khẩu tài khoản.", "success");
      this.render();
    } catch (e) {
      if (st) {
        st.className = "form-status err";
        st.textContent = Auth.message(e);
      }
      console.warn("[auth] updateUser:", e && e.code, e && e.message);
    } finally {
      this._pwBusy = false;
      const bb = $("#acct-pass-btn");
      if (bb) {
        bb.disabled = false;
        bb.classList.remove("loading");
        bb.querySelector(".btn-label").textContent = "Cập nhật mật khẩu";
      }
    }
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

/* ---------- CONTACT FORM (Web3Forms) ---------- */
const ContactForm = {
  init() {
    const f = $("#contact-form");
    if (!f) return;
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit(f);
    });
    if (
      !CONFIG.WEB3FORMS_ACCESS_KEY ||
      CONFIG.WEB3FORMS_ACCESS_KEY === "YOUR_WEB3FORMS_ACCESS_KEY"
    ) {
      $("#form-config-note").hidden = false;
    }
  },
  val(f, n) {
    const el = f.elements[n];
    return el ? el.value.trim() : "";
  },
  setError(f, n, msg) {
    const el = f.elements[n];
    const wrap = el.closest(".field");
    wrap.classList.toggle("invalid", !!msg);
    wrap.querySelector(".field-error").textContent = msg || "";
  },
  validate(f) {
    let ok = true;
    const name = this.val(f, "name"),
      email = this.val(f, "email"),
      subject = this.val(f, "subject"),
      message = this.val(f, "message");
    this.setError(
      f,
      "name",
      name.length >= 2 ? "" : "Vui lòng nhập họ tên (≥ 2 ký tự).",
    );
    this.setError(
      f,
      "email",
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Email chưa hợp lệ.",
    );
    this.setError(
      f,
      "subject",
      subject.length >= 3 ? "" : "Chủ đề tối thiểu 3 ký tự.",
    );
    this.setError(
      f,
      "message",
      message.length >= 10 ? "" : "Nội dung tối thiểu 10 ký tự.",
    );
    ["name", "email", "subject", "message"].forEach((n) => {
      if (f.elements[n].closest(".field").classList.contains("invalid"))
        ok = false;
    });
    return ok;
  },
  status(type, msg) {
    const s = $("#form-status");
    s.className = "form-status " + type;
    s.textContent = msg;
  },
  async submit(f) {
    if (this.val(f, "botcheck")) return; // honeypot
    if (!this.validate(f)) {
      this.status("err", "Vui lòng kiểm tra lại các trường được đánh dấu.");
      return;
    }
    const key = CONFIG.WEB3FORMS_ACCESS_KEY;
    if (!key || key === "YOUR_WEB3FORMS_ACCESS_KEY") {
      this.status(
        "warn",
        "Form chưa được cấu hình Access Key. Mở script.js, thay CONFIG.WEB3FORMS_ACCESS_KEY bằng key của bạn (đăng ký miễn phí tại web3forms.com) để gửi email thật.",
      );
      return;
    }
    const btn = f.querySelector(".cf-submit");
    btn.disabled = true;
    btn.classList.add("loading");
    btn.querySelector(".btn-label").textContent = "Đang gửi…";
    this.status("info", "Đang gửi lời nhắn của bạn…");
    const payload = {
      access_key: key,
      subject: "[Quảng Ngãi Tourism] " + this.val(f, "subject"),
      from_name: "Website Du lịch Quảng Ngãi",
      name: this.val(f, "name"),
      email: this.val(f, "email"),
      message: this.val(f, "message"),
      botcheck: "",
    };
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        this.status(
          "ok",
          "Cảm ơn bạn! Lời nhắn đã được gửi thành công. Chúng tôi sẽ phản hồi sớm nhất.",
        );
        f.reset();
        Toast.show("Đã gửi liên hệ thành công!", "success");
      } else {
        this.status(
          "err",
          "Gửi thất bại: " + (data.message || "Vui lòng thử lại sau."),
        );
      }
    } catch (err) {
      this.status(
        "err",
        "Không thể kết nối máy chủ gửi. Kiểm tra Internet và thử lại.",
      );
    } finally {
      btn.disabled = false;
      btn.classList.remove("loading");
      btn.querySelector(".btn-label").textContent = "Gửi liên hệ";
    }
  },
};

/* ---------- FOOTER BINDINGS ---------- */
const Footer = {
  bind() {
    const get = (path) =>
      path.split(".").reduce((o, k) => (o ? o[k] : ""), Store.data);
    $$("[data-bind]").forEach((el) => {
      el.textContent = get(el.dataset.bind) || "";
    });
    $("#year").textContent = new Date().getFullYear();
  },
};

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

/* ---------- PHASE 4: CHECKOUT (VietQR / COD + Web3Forms) ---------- */
const Checkout = {
  sending: false,
  method: "cod",
  code: null,
  codes: new Set(), // chống trùng mã trong phiên
  draft: {}, // chỉ giữ trong RAM, không localStorage
  proof: null, // { file, url, name }
  success: null,

  bankReady() {
    return !!(
      ORDER_CONFIG.BANK_BIN &&
      ORDER_CONFIG.ACCOUNT_NO &&
      ORDER_CONFIG.ACCOUNT_NAME
    );
  },
  lines() {
    return Cart.items
      .map((i) => {
        const p = Store.prod(i.id);
        return p
          ? {
              p: p,
              qty: i.qty,
              sum: (Number.isFinite(p.price) ? p.price : 0) * i.qty,
            }
          : null;
      })
      .filter(Boolean);
  },
  subtotal() {
    return this.lines().reduce((s, l) => s + l.sum, 0);
  },
  hasShipping() {
    return Number.isFinite(ORDER_CONFIG.SHIPPING_FEE);
  },
  total() {
    return (
      this.subtotal() + (this.hasShipping() ? ORDER_CONFIG.SHIPPING_FEE : 0)
    );
  },
  shipText() {
    return this.hasShipping()
      ? money(ORDER_CONFIG.SHIPPING_FEE)
      : "Sẽ xác nhận khi liên hệ";
  },
  memo() {
    return "THANHTOAN " + this.code;
  },
  newCode() {
    const d = new Date();
    const ymd =
      "" +
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, "0") +
      String(d.getDate()).padStart(2, "0");
    const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let c = "";
    do {
      c =
        "QNG-" +
        ymd +
        "-" +
        Array.from(
          { length: 4 },
          () => abc[Math.floor(Math.random() * abc.length)],
        ).join("");
    } while (this.codes.has(c));
    this.codes.add(c);
    return c;
  },
  qrUrl() {
    const q = new URLSearchParams({
      amount: String(this.total()),
      addInfo: this.memo(),
      accountName: ORDER_CONFIG.ACCOUNT_NAME,
    });
    return (
      "https://img.vietqr.io/image/" +
      ORDER_CONFIG.BANK_BIN +
      "-" +
      ORDER_CONFIG.ACCOUNT_NO +
      "-" +
      ORDER_CONFIG.QR_TEMPLATE +
      ".png?" +
      q.toString()
    );
  },

  open() {
    if (!Cart.items.length) {
      Toast.show(
        "Giỏ hàng đang trống - hãy thêm đặc sản trước khi đặt hàng.",
        "info",
      );
      return;
    }
    Cart.close();
    this.success = null;
    if (!this.code) this.code = this.newCode();
    Modal.open(this.shell());
    this.renderPay();
    this.renderSummary();
    Translator.scheduleRefresh();
  },

  shell() {
    const d = this.draft;
    const field = (id, label, type, ph, auto) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="co-' +
      id +
      '">' +
      label +
      "</label>" +
      '<input id="co-' +
      id +
      '" name="' +
      id +
      '" type="' +
      type +
      '" data-input="checkout" autocomplete="' +
      auto +
      '" placeholder="' +
      ph +
      '" value="' +
      esc(d[id] || "") +
      '">' +
      '<span class="co-err" data-err="' +
      id +
      '"></span></div>';
    const area = (id, label, ph) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="co-' +
      id +
      '">' +
      label +
      "</label>" +
      '<textarea id="co-' +
      id +
      '" name="' +
      id +
      '" rows="2" data-input="checkout" placeholder="' +
      ph +
      '">' +
      esc(d[id] || "") +
      "</textarea>" +
      '<span class="co-err" data-err="' +
      id +
      '"></span></div>';
    return (
      '<div class="checkout-modal">' +
      '<div class="co-head"><div><span class="kicker">Đặt hàng đặc sản</span><h2>Thông tin đặt hàng</h2>' +
      "<p>Đơn được gửi tới email quản trị qua Web3Forms. Chọn chuyển khoản QR hoặc thanh toán khi nhận hàng.</p></div>" +
      '<span class="co-code"><i class="fa-solid fa-receipt"></i>' +
      esc(this.code) +
      '<button type="button" data-action="checkout-copy" data-copy="code" aria-label="Sao chép mã đơn"><i class="fa-regular fa-copy"></i></button></span></div>' +
      '<form id="checkout-form" novalidate><div class="co-grid"><div class="co-form">' +
      '<div class="co-row">' +
      field("name", "Họ và tên *", "text", "Nguyễn Văn A", "name") +
      field("phone", "Số điện thoại *", "tel", "09xx xxx xxx", "tel") +
      "</div>" +
      field("email", "Email *", "email", "ban@email.com", "email") +
      area(
        "address",
        "Địa chỉ nhận hàng *",
        "Số nhà, đường, thôn/tổ, phường/xã…",
      ) +
      field(
        "province",
        "Tỉnh / Thành phố *",
        "text",
        "VD: Quảng Ngãi",
        "address-level1",
      ) +
      area(
        "note",
        "Ghi chú cho đơn hàng (không bắt buộc)",
        "Thời gian nhận mong muốn, lưu ý giao hàng…",
      ) +
      '<div id="co-save-profile-slot">' +
      this.saveProfileBlock() +
      "</div>" +
      '<div><span class="co-label">Phương thức thanh toán *</span><div class="co-pay-opts" role="radiogroup" aria-label="Phương thức thanh toán">' +
      this.payOpt(
        "cod",
        "fa-truck-fast",
        "Thanh toán khi nhận hàng (COD)",
        "Trả tiền mặt cho bên giao hàng",
      ) +
      this.payOpt(
        "qr",
        "fa-qrcode",
        "Chuyển khoản ngân hàng (VietQR)",
        "Quét mã - đúng số tiền & nội dung",
      ) +
      "</div></div>" +
      '<div id="co-pay-panel"></div>' +
      '<input type="text" name="botcheck" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="submit" id="co-submit-btn" class="btn btn-primary btn-block cf-submit co-submit">' +
      '<i class="fa-solid fa-paper-plane btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i>' +
      '<span class="btn-label">Xác nhận đặt hàng</span></button>' +
      '<p class="form-status" id="co-status"></p>' +
      '<p class="co-secure"><i class="fa-solid fa-shield-halved"></i> Thông tin chỉ dùng để xử lý đơn này, gửi qua Web3Forms tới quản trị. Không lưu thẻ/mật khẩu. Mã đơn là mã tham chiếu sinh trên trình duyệt, chưa phải hệ thống quản lý đơn hàng tập trung.</p>' +
      '</div><aside class="co-side" id="co-summary"></aside></div></form></div>'
    );
  },
  saveProfileBlock() {
    if (!Auth.user) {
      return '<div class="co-save-profile co-save-guest"><i class="fa-regular fa-user"></i> <span>Đang đặt hàng với tư cách khách.</span> <button type="button" class="btn-link" data-action="checkout-login">Đăng nhập để tự điền thông tin</button></div>';
    }
    return '<label class="co-save-profile"><input type="checkbox" name="save_profile"> <span>Lưu thông tin này vào hồ sơ tài khoản</span></label>';
  },
  payOpt(m, icon, title, sub) {
    const on = this.method === m;
    return (
      '<button type="button" class="co-pay-opt' +
      (on ? " active" : "") +
      '" role="radio" aria-checked="' +
      on +
      '" data-action="checkout-method" data-method="' +
      m +
      '"><i class="fa-solid ' +
      icon +
      '"></i>' +
      "<span><strong>" +
      title +
      "</strong><em>" +
      sub +
      "</em></span></button>"
    );
  },
  setMethod(m) {
    if (m !== "cod" && m !== "qr") return;
    this.method = m;
    $$(".co-pay-opt").forEach((b) => {
      const on = b.dataset.method === m;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    this.renderPay();
    this.renderSummary();
  },

  renderPay() {
    const el = $("#co-pay-panel");
    if (!el) return;
    if (this.method === "cod") {
      el.innerHTML =
        '<div class="co-panel"><ul class="co-steps">' +
        "<li>Kiểm tra tổng tạm tính (phí vận chuyển sẽ được quản trị xác nhận khi liên hệ).</li>" +
        "<li>Quản trị gọi điện xác nhận đơn, địa chỉ và phí giao hàng.</li>" +
        "<li>Bạn thanh toán tiền mặt khi nhận hàng. Đơn chưa được coi là đã giao hay đã thanh toán.</li>" +
        "</ul></div>";
      return;
    }
    if (!this.bankReady()) {
      el.innerHTML =
        '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Chưa cấu hình tài khoản ngân hàng.</strong> Quản trị website cần điền ORDER_CONFIG (BIN, số tài khoản, tên chủ tài khoản) trong script.js. Hiện vui lòng chọn phương thức COD.</div>';
      return;
    }
    const row = (label, val, key) =>
      '<div class="co-bank-row"><span>' +
      label +
      "</span><strong>" +
      esc(val) +
      "</strong>" +
      (key
        ? '<button type="button" class="co-copy" data-action="checkout-copy" data-copy="' +
          key +
          '" aria-label="Sao chép"><i class="fa-regular fa-copy"></i></button>'
        : "") +
      "</div>";
    el.innerHTML =
      '<div class="co-panel">' +
      '<div id="checkout-qr-fallback" class="co-warn" hidden>Không tải được ảnh QR (cần Internet hoặc dịch vụ VietQR tạm gián đoạn). Bạn có thể chuyển khoản thủ công theo thông tin bên dưới, đúng số tiền và nội dung.</div>' +
      '<div class="co-qr-wrap"><img id="checkout-qr-img" class="co-qr-img" src="' +
      esc(this.qrUrl()) +
      '" alt="Mã QR chuyển khoản VietQR cho đơn ' +
      esc(this.code) +
      '">' +
      '<div class="co-bank">' +
      row("Ngân hàng", ORDER_CONFIG.BANK_NAME || ORDER_CONFIG.BANK_BIN, "") +
      row("Chủ tài khoản", ORDER_CONFIG.ACCOUNT_NAME, "") +
      row("Số tài khoản", ORDER_CONFIG.ACCOUNT_NO, "account") +
      row("Số tiền", money(this.total()), "amount") +
      row("Nội dung CK", this.memo(), "memo") +
      "</div></div>" +
      '<ul class="co-steps">' +
      "<li>Mở app ngân hàng, quét QR (số tiền và nội dung đã điền sẵn) hoặc chuyển khoản thủ công.</li>" +
      "<li>Giữ nguyên nội dung chuyển khoản để quản trị đối chiếu theo mã đơn.</li>" +
      "<li>Gửi đơn - trạng thái là “Chờ xác nhận thanh toán”. Quản trị đối chiếu sao kê rồi mới xác nhận; website không tự xác nhận đã nhận tiền.</li>" +
      "</ul>" +
      this.proofBlock() +
      "</div>";
    this.renderProof();
  },
  proofBlock() {
    const note = ORDER_CONFIG.SEND_PROOF_ATTACHMENT
      ? "Ảnh sẽ được gửi kèm đơn hàng tới email quản trị (tối đa " +
        ORDER_CONFIG.PROOF_MAX_MB +
        " MB)."
      : "Ảnh chỉ xem trước trên trình duyệt, KHÔNG gửi kèm đơn (chưa bật SEND_PROOF_ATTACHMENT). Sau khi đặt hàng, vui lòng gửi ảnh cho quản trị qua email/Zalo để đối chiếu nhanh hơn.";
    return (
      '<div class="co-proof"><span class="co-label">Ảnh minh chứng chuyển khoản (không bắt buộc)</span>' +
      '<label class="co-proof-drop" for="co-proof-input"><i class="fa-solid fa-cloud-arrow-up"></i> Chọn ảnh JPG / PNG / WebP ≤ ' +
      ORDER_CONFIG.PROOF_MAX_MB +
      " MB</label>" +
      '<input id="co-proof-input" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" data-change="checkout-proof">' +
      '<div class="co-proof-preview" id="co-proof-preview" hidden><img id="co-proof-thumb" alt="Xem trước ảnh minh chứng"><p id="co-proof-name"></p>' +
      '<button type="button" class="ci-remove" data-action="checkout-proof-remove" aria-label="Xóa ảnh"><i class="fa-regular fa-trash-can"></i></button></div>' +
      '<p class="co-proof-note">' +
      note +
      "</p></div>"
    );
  },
  setProof(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const okType =
      ORDER_CONFIG.PROOF_TYPES.indexOf(f.type) >= 0 ||
      /\.(jpe?g|png|webp)$/i.test(f.name);
    if (!okType) {
      Toast.show("Ảnh minh chứng phải là JPG, PNG hoặc WebP.", "error");
      input.value = "";
      return;
    }
    if (f.size > ORDER_CONFIG.PROOF_MAX_MB * 1024 * 1024) {
      Toast.show(
        "Ảnh vượt quá " +
          ORDER_CONFIG.PROOF_MAX_MB +
          " MB - vui lòng chọn ảnh nhỏ hơn.",
        "error",
      );
      input.value = "";
      return;
    }
    this.clearProof(false);
    this.proof = { file: f, url: URL.createObjectURL(f), name: f.name };
    this.renderProof();
    Toast.show("Đã chọn ảnh minh chứng: " + f.name, "success");
  },
  renderProof() {
    const box = $("#co-proof-preview");
    if (!box) return;
    if (!this.proof) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    $("#co-proof-thumb").src = this.proof.url;
    $("#co-proof-name").textContent = this.proof.name;
  },
  clearProof(toast) {
    if (this.proof) {
      URL.revokeObjectURL(this.proof.url);
      this.proof = null;
    }
    const inp = $("#co-proof-input");
    if (inp) inp.value = "";
    this.renderProof();
    if (toast) Toast.show("Đã xóa ảnh minh chứng.", "info");
  },

  renderSummary() {
    const el = $("#co-summary");
    if (!el) return;
    const lines = this.lines();
    el.innerHTML =
      '<h3><i class="fa-solid fa-basket-shopping"></i>Tóm tắt đơn hàng</h3><div class="co-lines">' +
      lines
        .map(
          (l) =>
            '<div class="co-line"><img src="' +
            esc(l.p.image || CONFIG.FALLBACK_IMG) +
            '" alt="' +
            esc(l.p.name) +
            '" loading="lazy">' +
            '<span class="cl-name">' +
            esc(l.p.name) +
            "<em>" +
            l.qty +
            " × " +
            Tpl.price(l.p.price) +
            " / " +
            esc(l.p.unit || "sp") +
            "</em></span>" +
            "<strong>" +
            Tpl.price(l.sum) +
            "</strong></div>",
        )
        .join("") +
      "</div>" +
      '<div class="co-totals">' +
      "<div><span>Tổng tiền hàng (" +
      Cart.count() +
      " sản phẩm)</span><strong>" +
      money(this.subtotal()) +
      "</strong></div>" +
      "<div><span>Phí vận chuyển</span><strong>" +
      esc(this.shipText()) +
      "</strong></div>" +
      '<div class="co-grand"><span>' +
      (this.hasShipping() ? "Tổng thanh toán" : "Tổng tạm tính") +
      "</span><strong>" +
      money(this.total()) +
      "</strong></div>" +
      (this.hasShipping()
        ? ""
        : '<p class="co-ship-note">Chưa gồm phí vận chuyển - quản trị sẽ xác nhận khi liên hệ. Số tiền QR là tổng tạm tính này.</p>') +
      "</div>" +
      (this.method === "qr" && this.bankReady()
        ? '<div class="co-memo"><span>Nội dung CK: <strong>' +
          esc(this.memo()) +
          "</strong></span>" +
          '<button type="button" class="co-copy" data-action="checkout-copy" data-copy="memo" aria-label="Sao chép nội dung"><i class="fa-regular fa-copy"></i></button></div>'
        : "");
  },

  copy(what) {
    const map = {
      code: this.code || (this.success && this.success.code),
      account: ORDER_CONFIG.ACCOUNT_NO,
      amount: String(this.total()),
      memo: this.memo(),
    };
    const val = map[what];
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(
        () => Toast.show("Đã sao chép: " + val, "success"),
        () =>
          Toast.show("Không sao chép được - vui lòng tự nhập: " + val, "info"),
      );
    } else Toast.show("Nội dung: " + val, "info");
  },

  status(type, msg) {
    const s = $("#co-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  validate(f) {
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const v = {
      name: get("name"),
      phone: get("phone"),
      email: get("email"),
      address: get("address"),
      province: get("province"),
      note: get("note"),
    };
    const errs = {};
    if (v.name.length < 2) errs.name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    const phone = v.phone.replace(/[\s.-]/g, "");
    if (!/^(?:0|\+84)\d{9,10}$/.test(phone))
      errs.phone = "SĐT chưa hợp lệ (VD: 0912345678 hoặc +84912345678).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
      errs.email = "Email chưa hợp lệ.";
    if (v.address.length < 5)
      errs.address = "Vui lòng nhập địa chỉ nhận hàng cụ thể.";
    if (v.province.length < 2) errs.province = "Vui lòng nhập tỉnh/thành phố.";
    let first = null;
    ["name", "phone", "email", "address", "province"].forEach((n) => {
      const wrap = f.querySelector('[data-field="' + n + '"]');
      const err = f.querySelector('[data-err="' + n + '"]');
      if (wrap) wrap.classList.toggle("invalid", !!errs[n]);
      if (err) err.textContent = errs[n] || "";
      if (errs[n] && !first && f.elements[n]) first = f.elements[n];
    });
    v.phone = phone;
    return { ok: !Object.keys(errs).length, v: v, first: first };
  },

  emailText(v, lines, methodLabel, statusLabel) {
    const L = [];
    L.push("=== ĐƠN HÀNG ĐẶC SẢN QUẢNG NGÃI ===");
    L.push("Mã đơn (tham chiếu): " + this.code);
    L.push("Thời gian gửi: " + new Date().toLocaleString("vi-VN"));
    L.push("Phương thức thanh toán: " + methodLabel);
    L.push("Trạng thái ban đầu: " + statusLabel);
    L.push("");
    L.push("--- NGƯỜI ĐẶT ---");
    L.push("Họ tên: " + v.name);
    L.push("Điện thoại: " + v.phone);
    L.push("Email: " + v.email);
    L.push("Địa chỉ: " + v.address + ", " + v.province);
    L.push("Ghi chú: " + (v.note || "(không có)"));
    L.push("");
    L.push("--- SẢN PHẨM ---");
    lines.forEach((l, i) =>
      L.push(
        i +
          1 +
          ". " +
          l.p.name +
          " [" +
          l.p.id +
          "] × " +
          l.qty +
          " - đơn giá " +
          money(l.p.price) +
          " / " +
          (l.p.unit || "sp") +
          " = " +
          money(l.sum),
      ),
    );
    L.push("");
    L.push("Tổng tiền hàng: " + money(this.subtotal()));
    L.push("Phí vận chuyển: " + this.shipText());
    L.push(
      (this.hasShipping()
        ? "Tổng thanh toán: "
        : "Tổng tạm tính (chưa gồm vận chuyển): ") + money(this.total()),
    );
    if (this.method === "qr") {
      L.push("");
      L.push("--- CHUYỂN KHOẢN ---");
      L.push(
        "Ngân hàng: " +
          (ORDER_CONFIG.BANK_NAME || ORDER_CONFIG.BANK_BIN) +
          " · STK " +
          ORDER_CONFIG.ACCOUNT_NO +
          " · " +
          ORDER_CONFIG.ACCOUNT_NAME,
      );
      L.push("Nội dung CK dự kiến: " + this.memo());
      L.push(
        "Ảnh minh chứng: " +
          (this.proof
            ? ORDER_CONFIG.SEND_PROOF_ATTACHMENT
              ? "gửi kèm (attachment): " + this.proof.name
              : "khách có ảnh (" +
                this.proof.name +
                ") - sẽ gửi qua kênh liên hệ, KHÔNG kèm email này"
            : "không có"),
      );
      L.push(
        "Lưu ý: chỉ xác nhận đã thanh toán sau khi đối chiếu sao kê thực tế.",
      );
    }
    L.push("");
    L.push(
      "(Đơn gửi từ website du lịch Quảng Ngãi - mã tham chiếu sinh trên trình duyệt, chưa có backend quản lý đơn hàng.)",
    );
    return L.join("\n");
  },

  async submit() {
    if (this.sending || this.success) return;
    const f = $("#checkout-form");
    if (!f) return;
    if (f.elements.botcheck && f.elements.botcheck.value) return; // honeypot
    if (!Cart.items.length) {
      this.status("err", "Giỏ hàng đang trống - không thể gửi đơn.");
      return;
    }
    const lines = this.lines();
    if (!lines.length || lines.length !== Cart.items.length) {
      Cart.sanitize();
      Cart.badge();
      Cart.render();
      this.renderSummary();
      this.status(
        "err",
        "Một số sản phẩm không còn tồn tại. Giỏ đã được làm mới, vui lòng kiểm tra lại.",
      );
      return;
    }
    const bad = lines.find(
      (l) => !Number.isFinite(l.p.price) || l.qty < 1 || l.qty > 99,
    );
    if (bad) {
      this.status(
        "err",
        "Sản phẩm “" +
          bad.p.name +
          "” có giá/số lượng không hợp lệ - vui lòng chỉnh hoặc xóa khỏi giỏ.",
      );
      return;
    }
    const res = this.validate(f);
    if (!res.ok) {
      this.status("err", "Vui lòng kiểm tra các trường được đánh dấu.");
      if (res.first) res.first.focus();
      return;
    }
    const saveProfile = !!(
      Auth.user &&
      f.elements.save_profile &&
      f.elements.save_profile.checked
    );
    if (this.method === "qr" && !this.bankReady()) {
      this.status(
        "err",
        "Chưa cấu hình ngân hàng cho QR - vui lòng chọn COD hoặc báo quản trị website.",
      );
      return;
    }
    const key = CONFIG.WEB3FORMS_ACCESS_KEY;
    if (!key || key === "YOUR_WEB3FORMS_ACCESS_KEY") {
      this.status(
        "warn",
        "Chưa cấu hình Web3Forms Access Key (CONFIG.WEB3FORMS_ACCESS_KEY trong script.js). Không thể gửi đơn lúc này.",
      );
      return;
    }
    const methodLabel =
      this.method === "qr"
        ? "Chuyển khoản ngân hàng (VietQR)"
        : "Thanh toán khi nhận hàng (COD)";
    const statusLabel =
      this.method === "qr"
        ? "Chờ xác nhận thanh toán"
        : "Đã gửi yêu cầu đặt hàng, chờ xử lý";
    const payload = {
      access_key: key,
      subject:
        "[Đơn hàng " +
        this.code +
        "] " +
        res.v.name +
        " · " +
        money(this.total()) +
        " · " +
        (this.method === "qr" ? "QR" : "COD"),
      from_name: "Cửa hàng đặc sản Quảng Ngãi",
      name: res.v.name,
      email: res.v.email,
      phone: res.v.phone,
      address: res.v.address + ", " + res.v.province,
      order_code: this.code,
      order_time: new Date().toLocaleString("vi-VN"),
      payment_method: methodLabel,
      payment_status: statusLabel,
      subtotal: money(this.subtotal()),
      shipping: this.shipText(),
      total: money(this.total()),
      transfer_memo: this.method === "qr" ? this.memo() : "(không áp dụng)",
      customer_note: res.v.note || "(không có)",
      message: this.emailText(res.v, lines, methodLabel, statusLabel),
      botcheck: "",
    };
    this.sending = true;
    const btn = $("#co-submit-btn");
    if (btn) {
      btn.disabled = true;
      btn.classList.add("loading");
      btn.querySelector(".btn-label").textContent = "Đang gửi đơn…";
    }
    this.status("info", "Đang gửi đơn hàng tới quản trị…");
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => ctrl.abort(),
      ORDER_CONFIG.SUBMIT_TIMEOUT_MS,
    );
    try {
      let opts;
      if (this.proof && ORDER_CONFIG.SEND_PROOF_ATTACHMENT) {
        const fd = new FormData();
        Object.keys(payload).forEach((k) => fd.append(k, payload[k]));
        fd.append("attachment", this.proof.file, this.proof.name);
        opts = {
          method: "POST",
          headers: { Accept: "application/json" },
          body: fd,
          signal: ctrl.signal,
        };
      } else {
        opts = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        };
      }
      const resp = await fetch("https://api.web3forms.com/submit", opts);
      const data = await resp.json().catch(() => null);
      if (resp.ok && data && data.success) {
        this.success = {
          code: this.code,
          method: this.method,
          total: this.total(),
          memo: this.memo(),
          status: statusLabel,
        };
        Cart.items = [];
        Cart.save();
        Cart.badge();
        Cart.render(); // chỉ xóa giỏ SAU phản hồi thành công
        this.clearProof(false);
        this.draft = {};
        Modal.open(this.successView());
        Toast.show(
          "Đã gửi đơn " + this.success.code + " tới email quản trị.",
          "success",
        );
        this.code = null;
        if (saveProfile) Auth.saveProfileFromCheckout(res.v);
      } else {
        this.status(
          "err",
          "Gửi đơn thất bại: " +
            ((data && data.message) || "HTTP " + resp.status) +
            ". Giỏ hàng và thông tin của bạn được giữ nguyên - có thể thử gửi lại.",
        );
      }
    } catch (err) {
      this.status(
        "err",
        err && err.name === "AbortError"
          ? "Gửi đơn quá thời gian - kiểm tra kết nối rồi thử lại. Đơn chưa được gửi."
          : "Không thể kết nối máy chủ gửi (mất mạng hoặc bị chặn). Đơn chưa được gửi - thử lại sau.",
      );
    } finally {
      clearTimeout(timer);
      this.sending = false;
      const b = $("#co-submit-btn");
      if (b) {
        b.disabled = false;
        b.classList.remove("loading");
        b.querySelector(".btn-label").textContent = "Xác nhận đặt hàng";
      }
    }
  },

  successView() {
    const s = this.success;
    const qr = s.method === "qr";
    return (
      '<div class="co-success"><div class="cs-ico"><i class="fa-solid fa-circle-check"></i></div>' +
      "<h2>Đã gửi đơn hàng thành công</h2>" +
      '<span class="co-code cs-code"><i class="fa-solid fa-receipt"></i>' +
      esc(s.code) +
      '<button type="button" data-action="checkout-copy" data-copy="code" aria-label="Sao chép mã đơn"><i class="fa-regular fa-copy"></i></button></span>' +
      '<div><span class="cs-status ' +
      (qr ? "qr" : "cod") +
      '"><i class="fa-solid ' +
      (qr ? "fa-clock" : "fa-truck-fast") +
      '"></i>' +
      esc(s.status) +
      "</span></div>" +
      "<p>" +
      (qr
        ? "Nếu chưa chuyển khoản, hãy chuyển " +
          money(s.total) +
          " với nội dung <strong>" +
          esc(s.memo) +
          "</strong>. Quản trị sẽ đối chiếu sao kê và liên hệ xác nhận - website không tự xác nhận đã nhận tiền."
        : "Quản trị sẽ liên hệ qua số điện thoại để xác nhận đơn và phí giao hàng. Bạn thanh toán tiền mặt khi nhận hàng.") +
      "</p>" +
      "<p>Đơn đã được gửi tới email quản trị qua Web3Forms. Đây chưa phải hệ thống quản lý đơn hàng tập trung - vui lòng giữ mã đơn để đối chiếu.</p>" +
      '<div class="cs-actions"><button type="button" class="btn btn-primary" data-action="checkout-done"><i class="fa-solid fa-store"></i> Tiếp tục mua sắm</button>' +
      '<button type="button" class="btn btn-line" data-action="modal-close">Đóng</button></div></div>'
    );
  },
};

/* ---------- GLOBAL EVENTS (delegation) ---------- */
const Events = {
  _deb: {},
  debounce(key, fn, ms) {
    clearTimeout(this._deb[key]);
    this._deb[key] = setTimeout(fn, ms || 240);
  },
  init() {
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#nav-account")) AuthUI.closeMenu();
      const t = e.target.closest("[data-action]");
      if (!t) return;
      const a = t.dataset.action,
        id = t.dataset.id;
      if (a !== "account-menu") AuthUI.closeMenu();
      switch (a) {
        case "lang":
          Translator.set(t.dataset.lang);
          break;
        case "login":
          Details.login();
          break;
        case "auth-register":
          AuthUI.open("register");
          break;
        case "auth-view":
          AuthUI.setView(t.dataset.view);
          break;
        case "auth-google":
          AuthUI.google(t);
          break;
        case "auth-toggle-pass": {
          const inp = document.getElementById(t.dataset.target);
          if (inp) {
            const show = inp.type === "password";
            inp.type = show ? "text" : "password";
            const ic = t.querySelector("i");
            if (ic)
              ic.className = show
                ? "fa-regular fa-eye-slash"
                : "fa-regular fa-eye";
          }
          break;
        }
        case "auth-resend":
          Auth.resend(
            (Auth.user && Auth.user.email) ||
              AuthUI.pendingEmail ||
              AuthUI.lastLoginEmail,
            t,
          );
          break;
        case "auth-signout":
          Auth.signOut();
          break;
        case "auth-continue":
          Modal.close();
          break;
        case "account-menu":
          AuthUI.toggleMenu();
          break;
        case "account-edit":
          AccountPage.startEdit();
          break;
        case "account-cancel":
          AccountPage.cancelEdit();
          break;
        case "account-retry-profile":
          AccountPage.reloadProfile();
          break;
        case "account-edit-nav":
          AccountPage.pendingEdit = true;
          Menu.close();
          Router.go("account");
          break;
        case "checkout-login":
          AuthUI.open("login");
          break;
        case "menu-open":
          if (Menu.isOpen) Menu.close();
          else Menu.open();
          break;
        case "menu-close":
          Menu.close();
          break;
        case "cart-open":
          Menu.close();
          Modal.close(true);
          Cart.open();
          break;
        case "cart-close":
          Cart.close();
          break;
        case "checkout-demo":
        case "checkout-open":
          Menu.close();
          Checkout.open();
          break;
        case "checkout-method":
          Checkout.setMethod(t.dataset.method);
          break;
        case "checkout-copy":
          Checkout.copy(t.dataset.copy);
          break;
        case "checkout-proof-remove":
          Checkout.clearProof(true);
          break;
        case "checkout-done":
          Modal.close();
          Router.go("shop");
          break;
        case "cart-go-shop":
          Cart.close();
          Router.go("shop");
          break;
        case "shop-clear":
          ShopPage.state.query = "";
          ShopPage.update();
          break;
        case "social":
          Toast.show(
            "Kênh " + t.dataset.network + " chính thức đang được cập nhật.",
            "info",
          );
          break;
        case "retry-boot":
          location.reload();
          break;
        case "scroll-down": {
          const s = $("#home-intro");
          if (s) s.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
          break;
        }
        case "goto":
          Menu.close();
          Router.go(t.dataset.route, {
            region: t.dataset.region,
            category: t.dataset.category,
            group: t.dataset.group,
          });
          break;
        case "open-destination":
          Menu.close();
          Modal.close(true);
          Router.goDetail("destination", id);
          break;
        case "open-itinerary":
          Menu.close();
          Modal.close(true);
          Router.goDetail("itinerary", id);
          break;
        case "open-product":
          Details.product(id);
          break;
        case "modal-close":
          Modal.close();
          break;
        case "fav-toggle":
          Favorites.toggle(id);
          break;
        case "share":
          Share.do(t.dataset.title || "Quảng Ngãi");
          break;
        case "map-directions":
          Menu.close();
          Modal.close(true);
          if (Router.current === "map" && MapPage.ready)
            MapPage.openDirections(id);
          else {
            MapPage.state.routeTarget = id;
            Router.go("map");
          }
          break;
        case "view-on-map":
          Modal.close(true);
          MapPage.state.focus = id;
          Router.go("map");
          break;
        case "gallery-set": {
          const d = Store.dest(DestinationPage.currentId);
          if (!d) break;
          const i = parseInt(t.dataset.index, 10);
          const im = d.images[i];
          if (im) {
            const main = $("#dd-main-img");
            main.src = im.url;
            main.alt = im.alt;
            $$(".dd-thumb").forEach((x) =>
              x.classList.toggle("active", x === t),
            );
            if (hasAnime())
              window.anime({ targets: main, opacity: [0.4, 1], duration: 350 });
          }
          break;
        }
        case "lightbox-open": {
          const d = Store.dest(DestinationPage.currentId);
          if (d && d.images.length) Lightbox.open(d.images, 0);
          break;
        }
        case "lightbox-close":
          Lightbox.close();
          break;
        case "lightbox-prev":
          Lightbox.step(-1);
          break;
        case "lightbox-next":
          Lightbox.step(1);
          break;
        case "add-cart": {
          const q = $("#modal-qty");
          Cart.add(id, q ? q.value : 1);
          const p = Store.prod(id);
          Toast.show(
            "Đã thêm “" + (p ? p.name : id) + "” vào giỏ hàng.",
            "success",
          );
          break;
        }
        case "qty-plus":
        case "qty-minus": {
          const q = $("#modal-qty");
          if (q)
            q.value = clamp(
              (parseInt(q.value, 10) || 1) + (a === "qty-plus" ? 1 : -1),
              1,
              99,
            );
          break;
        }
        case "cart-inc": {
          const it = Cart.items.find((i) => i.id === id);
          if (it) Cart.setQty(id, it.qty + 1);
          break;
        }
        case "cart-dec": {
          const it = Cart.items.find((i) => i.id === id);
          if (it) Cart.setQty(id, it.qty - 1);
          break;
        }
        case "cart-remove":
          Cart.remove(id);
          break;
        case "explore-region":
          ExplorePage.state.region = t.dataset.region;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-cat": {
          const c = t.dataset.cat,
            arr = ExplorePage.state.categories;
          const i = arr.indexOf(c);
          if (i >= 0) arr.splice(i, 1);
          else arr.push(c);
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        }
        case "explore-season":
          ExplorePage.state.season = t.dataset.season;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-suit": {
          const s = t.dataset.suit,
            arr = ExplorePage.state.suitable;
          const i = arr.indexOf(s);
          if (i >= 0) arr.splice(i, 1);
          else arr.push(s);
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        }
        case "explore-view":
          ExplorePage.state.view = t.dataset.view;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-clear":
          ExplorePage.state.query = "";
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-more":
          ExplorePage.state.shown += Store.data.explore.pageSize;
          ExplorePage.update();
          break;
        case "explore-reset":
          ExplorePage.state = {
            query: "",
            region: "all",
            categories: [],
            season: "all",
            suitable: [],
            sort: "featured",
            view: ExplorePage.state.view,
            shown: Store.data.explore.pageSize,
          };
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-filters-toggle":
          $("#explore-filters").classList.toggle("open");
          break;
        case "shop-cat":
          ShopPage.state.category = t.dataset.cat;
          ShopPage.update();
          break;
        case "shop-reset":
          ShopPage.state = { query: "", category: "all", sort: "default" };
          ShopPage.update();
          break;
        case "itin-group":
          ItinPage.state.group = t.dataset.group;
          ItinPage.update();
          break;
        case "itin-region":
          ItinPage.state.region = t.dataset.region;
          ItinPage.update();
          break;
        case "itin-reset":
          ItinPage.state = { group: "all", region: "all", theme: "all" };
          ItinPage.update();
          break;
        case "map-region":
          MapPage.setRegion(t.dataset.region);
          break;
        case "map-zoom":
          MapPage.zoom(parseFloat(t.dataset.step));
          break;
        case "map-reset":
          MapPage.reset();
          break;
        case "map-marker":
          MapPage.focus(id);
          break;
        case "map-panel-close":
          MapPage.closePanel();
          break;
        case "map-cat":
          MapPage.state.cat = t.dataset.cat;
          MapPage.applyFilter();
          break;
        case "map-locate":
          MapLocator.locate();
          break;
        case "map-fullscreen":
          MapPage.fullscreen();
          break;
        case "map-sidebar-toggle":
          MapPage.toggleSidebar();
          break;
        case "map-sheet-toggle":
          $("#map-shell").classList.toggle("sheet-open");
          break;
        case "map-retry":
          MapPage.retry();
          break;
        case "map-route-close":
          MapDirections.close();
          break;
        case "map-route-clear":
          MapDirections.clearRoute();
          break;
        case "map-route-origin-geo":
          MapLocator.locate((c) => {
            MapDirections.origin = {
              label: "Vị trí của tôi",
              coords: [c.lng, c.lat],
            };
            MapDirections.syncOriginUI();
          });
          break;
        case "map-route-profile":
          MapDirections.profile = t.dataset.profile;
          MapDirections.syncProfileUI();
          if (MapDirections.route && MapDirections.origin) MapDirections.calc();
          break;
        case "map-route-calc":
          MapDirections.calc();
          break;
        case "map-detail":
          Router.goDetail("destination", id);
          break;
      }
    });
    document.addEventListener("submit", (e) => {
      if (e.target.id === "checkout-form") {
        e.preventDefault();
        Checkout.submit();
      }
      if (e.target.id === "auth-form") {
        e.preventDefault();
        AuthUI.submit();
      }
      if (e.target.id === "profile-form") {
        e.preventDefault();
        AccountPage.save();
      }
      if (e.target.id === "password-form") {
        e.preventDefault();
        AccountPage.changePassword();
      }
    });
    document.addEventListener("input", (e) => {
      const k = e.target.dataset.input;
      if (!k) return;
      const v = e.target.value;
      if (k === "checkout") {
        Checkout.draft[e.target.name] = v;
        return;
      }
      this.debounce(k, () => {
        if (k === "explore-search") {
          ExplorePage.state.query = v;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          const c = $(".search-clear");
          if (c) c.hidden = !v;
          ExplorePage.update();
        }
        if (k === "shop-search") {
          ShopPage.state.query = v;
          ShopPage.update();
        }
        if (k === "map-search") {
          MapPage.state.query = v;
          MapPage.applyFilter();
        }
      });
    });
    document.addEventListener("change", (e) => {
      const k = e.target.dataset.change;
      if (k === "explore-sort") {
        ExplorePage.state.sort = e.target.value;
        ExplorePage.update();
      }
      if (k === "shop-sort") {
        ShopPage.state.sort = e.target.value;
        ShopPage.update();
      }
      if (k === "itin-theme") {
        ItinPage.state.theme = e.target.value;
        ItinPage.update();
      }
      if (k === "map-route-origin") {
        const d = e.target.value ? Store.dest(e.target.value) : null;
        MapDirections.origin =
          d && d.coordinates.lat != null
            ? {
                id: d.id,
                label: d.name,
                coords: [d.coordinates.lng, d.coordinates.lat],
              }
            : null;
        MapDirections.syncOriginUI();
      }
      if (k === "modal-qty") {
        e.target.value = clamp(parseInt(e.target.value, 10) || 1, 1, 99);
      }
      if (k === "checkout-proof") {
        Checkout.setProof(e.target);
      }
      if (e.target.closest(".gtranslate_wrapper"))
        Translator.syncUI(Translator.current());
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Tab" && Menu.isOpen) Menu.trap(e);
      if (e.key === "Escape") {
        if (Lightbox.isOpen) Lightbox.close();
        else {
          Modal.close();
          Cart.close();
          Menu.close();
          AuthUI.closeMenu();
          if (Router.current === "map") {
            MapPage.closePanel();
            MapDirections.close();
          }
        }
      }
      if (Lightbox.isOpen && e.key === "ArrowLeft") Lightbox.step(-1);
      if (Lightbox.isOpen && e.key === "ArrowRight") Lightbox.step(1);
    });
    document.addEventListener(
      "error",
      (e) => {
        const el = e.target;
        if (el && el.id === "checkout-qr-img") {
          el.hidden = true;
          const fb = $("#checkout-qr-fallback");
          if (fb) fb.hidden = false;
          return;
        }
        if (el && el.tagName === "IMG" && !el.dataset.fb) {
          el.dataset.fb = "1";
          el.src = CONFIG.FALLBACK_IMG;
        }
      },
      true,
    );
    $$(".mm-links a").forEach((a) =>
      a.addEventListener("click", () => Menu.close()),
    );
    window
      .matchMedia("(min-width: 901px)")
      .addEventListener("change", (q) => q.matches && Menu.close());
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
    Loader.hide();
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());
