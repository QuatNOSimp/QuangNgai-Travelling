/* ============================================================
   QUẢNG NGÃI TOURISM - PHASE 1
   SPA thuần ES6+ · Hash routing · Data-driven từ các tệp JSON
   ============================================================ */
"use strict";

const APP_KEYS = window.APP_KEYS || {};
const CONFIG = {
  WEB3FORMS_ACCESS_KEY:
    APP_KEYS.WEB3FORMS_ACCESS_KEY || "YOUR_WEB3FORMS_ACCESS_KEY",
  CART_KEY: "qn_cart_v1",
  FAVORITES_KEY: "qn_favorites_v1",
  WATCH_LATER_KEY: "qn_watch_later_v1",
  PWA: {
    SW_URL: "sw.js",
    SCOPE: "./",
  },
  DATA_URLS: [
    "data/core.json",
    "data/destinations.json",
    "data/itineraries.json",
    "data/culture.json",
    "data/products.json",
  ],
  FALLBACK_IMG:
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=70",
};

/* ---------- PHASE 4: ORDER / CHECKOUT CONFIG ---------- */
const ORDER_CONFIG = {
  BANK_BIN: "970436",
  BANK_NAME: "Vietcombank",
  ACCOUNT_NO: "1057237867",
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
