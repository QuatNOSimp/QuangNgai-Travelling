"use strict";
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
      '<button type="button" class="btn btn-line btn-sm gallery-3d-entry" data-action="gallery-open" hidden><i class="fa-solid fa-cubes"></i> 3D Gallery</button>' +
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
    if (typeof Gallery3D !== "undefined") Gallery3D.initEntry();
  },
};
