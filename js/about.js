"use strict";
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
