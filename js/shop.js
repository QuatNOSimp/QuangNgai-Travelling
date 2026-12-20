"use strict";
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
      '<input type="search" data-input="shop-search" placeholder="Tìm đặc sản… (toi, keo guong, mat ong)" aria-label="Tìm sản phẩm">' +
      '<button type="button" class="search-clear" id="shop-clear" data-action="shop-clear" aria-label="Xóa từ khóa" hidden><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="select-wrap"><select data-change="shop-sort" aria-label="Sắp xếp">' +
      '<option value="default">Sắp xếp: mặc định</option><option value="price-asc">Giá tăng dần</option>' +
      '<option value="price-desc">Giá giảm dần</option><option value="name">Tên A → Z</option><option value="name-desc">Tên Z → A</option></select></div>' +
      '<button type="button" class="btn btn-dark shop-3d-entry" data-action="shop-3d-open" hidden><i class="fa-solid fa-cube"></i> Cửa hàng 3D</button></div>' +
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
    if (typeof Shop3D !== "undefined") Shop3D.initEntry();
  },
};
