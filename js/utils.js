"use strict";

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
