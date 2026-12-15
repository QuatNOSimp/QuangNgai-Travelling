"use strict";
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
      '<label class="fav-btn fav-bookmark-toggle' +
      (favOn ? " active" : "") +
      '" for="fav-checkbox-' +
      esc(d.id) +
      '" data-action="fav-toggle" data-id="' +
      esc(d.id) +
      '" aria-label="' +
      (favOn ? "Bỏ yêu thích" : "Thêm vào yêu thích") +
      '">' +
      '<input type="checkbox" id="fav-checkbox-' +
      esc(d.id) +
      '" class="fav-hidden-checkbox"' +
      (favOn ? " checked" : "") +
      " />" +
      '<span class="fav-ripple-ring"></span>' +
      '<span class="fav-bookmark-shadow">' +
      '<span class="fav-bookmark-shape">' +
      '<span class="fav-bookmark-inner"></span>' +
      '<span class="fav-highlight-sweep"></span>' +
      "</span></span></label>" +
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
