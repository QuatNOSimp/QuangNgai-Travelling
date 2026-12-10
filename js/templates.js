"use strict";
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
