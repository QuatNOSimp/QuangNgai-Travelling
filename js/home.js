"use strict";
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
