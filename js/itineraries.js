"use strict";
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
