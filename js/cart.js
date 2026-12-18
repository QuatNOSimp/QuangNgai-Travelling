"use strict";
/* ---------- CART (DEMO + localStorage) ---------- */
const Cart = {
  isOpen: false,
  lastFocus: null,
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
    if (!this.isOpen) this.lastFocus = document.activeElement;
    this.render();
    const drawer = $("#cart-drawer");
    drawer.classList.add("open");
    drawer.removeAttribute("inert");
    drawer.setAttribute("aria-hidden", "false");
    $("#cart-backdrop").classList.add("open");
    document.body.classList.add("cart-open");
    this.isOpen = true;
    const close = $(".icon-x", drawer);
    if (close) close.focus({ preventScroll: true });
  },
  close() {
    if (!this.isOpen) return;
    const drawer = $("#cart-drawer");
    drawer.classList.remove("open");
    drawer.setAttribute("inert", "");
    drawer.setAttribute("aria-hidden", "true");
    $("#cart-backdrop").classList.remove("open");
    document.body.classList.remove("cart-open");
    this.isOpen = false;
    if (this.lastFocus && this.lastFocus.focus) {
      try {
        this.lastFocus.focus({ preventScroll: true });
      } catch (e) {}
    }
  },
  trap(e) {
    const drawer = $("#cart-drawer");
    if (!drawer) return;
    const focusable = $$(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      drawer,
    ).filter((el) => el.getClientRects().length);
    if (!focusable.length) {
      e.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  },
};
