"use strict";
/* ---------- ORS CHAIN: gán THÊM method vào MapDirections (không sửa code cũ) ---------- */
MapDirections.openChain = function (stops) {
  if (!ORS_CONFIG.API_KEY || ORS_CONFIG.API_KEY === "YOUR_ORS_API_KEY") {
    Toast.show(
      "Chưa cấu hình ORS_API_KEY nên không thể tính tuyến đường.",
      "info",
    );
    return;
  }
  if (!Array.isArray(stops) || stops.length < 2) {
    Toast.show("Cần ít nhất 2 địa điểm để tính tuyến.", "info");
    return;
  }
  this._chain = stops.slice(0, 8);
  this._chainTruncated = stops.length > 8;
  if (this.aborter) this.aborter.abort();
  this.origin = null;
  this.destId = null;
  this.route = null;
  this.removeRouteLayers();
  const shell = $("#map-shell");
  shell.classList.add("route-open");
  shell.classList.remove("sheet-open");
  const panel = $("#map-route");
  const profileLabel =
    (this.PROFILES.find((p) => p[0] === this.profile) || [])[2] || "Ô tô";
  panel.innerHTML =
    '<div class="mr-head"><h3><i class="fa-solid fa-route"></i> Tuyến lịch trình AI</h3>' +
    '<button type="button" class="icon-x" data-action="map-route-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>' +
    '<div class="mr-body">' +
    '<p class="mr-dest"><i class="fa-solid fa-location-dot"></i> ' +
    this._chain.length +
    " điểm theo thứ tự lịch trình · <strong>" +
    esc(profileLabel) +
    "</strong></p>" +
    '<ol class="ai-chain-stops">' +
    this._chain.map((s) => "<li>" + esc(s.name) + "</li>").join("") +
    "</ol>" +
    '<div class="mr-block"><span class="mr-label">Phương tiện</span><div class="chips-row" id="ai-chain-profiles">' +
    this.PROFILES.map(
      (p) =>
        '<button type="button" class="chip' +
        (p[0] === this.profile ? " active" : "") +
        '" data-profile="' +
        p[0] +
        '"><i class="fa-solid ' +
        p[1] +
        '"></i>' +
        p[2] +
        "</button>",
    ).join("") +
    "</div></div>" +
    '<div id="map-route-result"></div>' +
    '<p class="mr-note"><i class="fa-solid fa-circle-info"></i> Tọa độ địa điểm ở mức ước lượng (approximate). Khoảng cách/thời gian do OpenRouteService ước tính, không phải giao thông thời gian thực.</p>' +
    "</div>";
  panel.classList.add("open");
  const self = this;
  $$("#ai-chain-profiles .chip").forEach((c) =>
    c.addEventListener("click", () => {
      self.profile = c.dataset.profile;
      $$("#ai-chain-profiles .chip").forEach((x) =>
        x.classList.toggle("active", x === c),
      );
      self.calcChain();
    }),
  );
  this.calcChain();
};
MapDirections.calcChain = async function () {
  const stops = this._chain,
    out = $("#map-route-result");
  if (!stops || stops.length < 2 || !out || this._chainLoading) return;
  const now = Date.now();
  this.calls = this.calls.filter((t) => now - t < 60000);
  if (
    this.calls.length &&
    now - this.calls[this.calls.length - 1] < ORS_CONFIG.MIN_GAP_MS
  ) {
    Toast.show(
      "Bạn thao tác hơi nhanh — vui lòng đợi vài giây rồi thử lại.",
      "info",
    );
    return;
  }
  if (
    this.calls.length >= ORS_CONFIG.MAX_PER_MIN ||
    this.dayCount >= ORS_CONFIG.MAX_PER_DAY
  ) {
    out.innerHTML =
      '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> Đã chạm giới hạn request định tuyến của phiên. Vui lòng thử lại sau.</div>';
    return;
  }
  const key =
    "chain|" +
    this.profile +
    "|" +
    stops.map((s) => s.coords.map((n) => n.toFixed(5)).join(",")).join(";");
  const cached = this.cache.get(key);
  if (cached) {
    this._drawChain(cached);
    return;
  } // mở lại kết quả cũ: KHÔNG gọi API
  this._chainLoading = true;
  out.innerHTML =
    '<div class="mr-summary"><p class="mr-path"><i class="fa-solid fa-circle-notch fa-spin"></i> Đang tính tuyến qua ' +
    stops.length +
    " điểm…</p></div>";
  this.calls.push(now);
  this.dayCount++;
  this.aborter = new AbortController();
  const timer = setTimeout(() => this.aborter.abort(), ORS_CONFIG.TIMEOUT_MS);
  try {
    const res = await fetch(
      ORS_CONFIG.BASE_URL + "/v2/directions/" + this.profile + "/geojson",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: ORS_CONFIG.API_KEY,
        },
        body: JSON.stringify({
          coordinates: stops.map((s) => s.coords),
          instructions: false,
          preference: "recommended",
        }),
        signal: this.aborter.signal,
      },
    );
    if (!res.ok) {
      this._chainError(this.httpMessage(res.status));
      return;
    }
    const gj = await res.json();
    const f = gj.features && gj.features[0];
    if (!f || !f.geometry || !f.geometry.coordinates.length) {
      this._chainError("Không tìm được tuyến phù hợp cho chuỗi điểm này.");
      return;
    }
    this.cache.set(key, f);
    this._drawChain(f);
  } catch (err) {
    this._chainError(
      err && err.name === "AbortError"
        ? "Yêu cầu quá thời gian hoặc đã bị hủy."
        : "Không thể kết nối máy chủ định tuyến. Lịch trình và địa điểm vẫn được giữ.",
    );
  } finally {
    clearTimeout(timer);
    this._chainLoading = false;
  }
};
MapDirections._drawChain = function (f) {
  const map = MapPage.map,
    stops = this._chain;
  if (!map || !stops) return;
  this.removeRouteLayers();
  this.route = f;
  const below = map.getLayer("qn-hover") ? "qn-hover" : undefined;
  map.addSource("qn-route", { type: "geojson", data: f });
  map.addLayer(
    {
      id: "qn-route-casing",
      type: "line",
      source: "qn-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.95 },
    },
    below,
  );
  map.addLayer(
    {
      id: "qn-route-line",
      type: "line",
      source: "qn-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#bd7954", "line-width": 5 },
    },
    below,
  );
  map.addSource("qn-route-pts", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: stops.map((s, i) => ({
        type: "Feature",
        properties: {
          role: i === 0 ? "start" : i === stops.length - 1 ? "end" : "mid",
        },
        geometry: { type: "Point", coordinates: s.coords },
      })),
    },
  });
  map.addLayer(
    {
      id: "qn-route-pts",
      type: "circle",
      source: "qn-route-pts",
      paint: {
        "circle-radius": 7,
        "circle-color": [
          "match",
          ["get", "role"],
          "start",
          "#2f6d64",
          "end",
          "#a05f3d",
          "#bd7954",
        ],
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#fff",
      },
    },
    below,
  );
  const b = f.geometry.coordinates.reduce(
    (acc, c) => acc.extend(c),
    new maplibregl.LngLatBounds(),
  );
  const mob = window.matchMedia("(max-width: 900px)").matches;
  MapPage._safeFitBounds(b, {
    padding: mob
      ? {
          top: 70,
          left: 30,
          right: 30,
          bottom: Math.min(360, window.innerHeight * 0.45),
        }
      : { top: 70, left: 60, right: 400, bottom: 60 },
    duration: REDUCED ? 0 : 900,
    maxZoom: 14,
  });
  const sum = (f.properties && f.properties.summary) || {};
  const segs = (f.properties && f.properties.segments) || [];
  const profileLabel =
    (this.PROFILES.find((p) => p[0] === this.profile) || [])[2] || this.profile;
  const out = $("#map-route-result");
  if (!out) return;
  out.innerHTML =
    '<div class="mr-summary">' +
    '<p class="mr-path">' +
    esc(stops[0].name) +
    ' <i class="fa-solid fa-arrow-right"></i> ' +
    esc(stops[stops.length - 1].name) +
    "</p>" +
    '<div class="mr-meta"><span><i class="fa-solid fa-route"></i>' +
    esc(profileLabel) +
    "</span>" +
    "<span><strong>" +
    this.fmtKm(sum.distance || 0) +
    "</strong></span>" +
    "<span><strong>" +
    this.fmtDur(sum.duration || 0) +
    "</strong></span></div>" +
    '<button type="button" class="btn btn-line btn-sm" data-action="map-route-clear"><i class="fa-solid fa-eraser"></i> Xóa tuyến</button></div>' +
    (segs.length
      ? '<ol class="mr-steps">' +
        segs
          .map(
            (s, i) =>
              '<li><span class="mr-step-num">' +
              String(i + 1).padStart(2, "0") +
              '</span><i class="fa-solid fa-arrow-right"></i>' +
              "<div><p>" +
              esc(stops[i] ? stops[i].name : "Điểm " + (i + 1)) +
              " → " +
              esc(stops[i + 1] ? stops[i + 1].name : "Điểm " + (i + 2)) +
              "</p>" +
              "<em>" +
              this.fmtKm(s.distance || 0) +
              " · " +
              this.fmtDur(s.duration || 0) +
              "</em></div></li>",
          )
          .join("") +
        "</ol>"
      : "") +
    (this._chainTruncated
      ? '<p class="mr-note"><i class="fa-solid fa-circle-info"></i> Lịch trình có nhiều hơn 8 điểm — tuyến chỉ tính 8 điểm đầu để tiết kiệm request.</p>'
      : "");
};
MapDirections._chainError = function (msg) {
  const out = $("#map-route-result");
  if (!out) return;
  out.innerHTML =
    '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> ' +
    esc(msg) +
    "</div>" +
    '<button type="button" class="btn btn-line btn-sm" id="ai-chain-retry" style="margin-top:10px"><i class="fa-solid fa-rotate-left"></i> Thử lại</button>';
  const btn = $("#ai-chain-retry"),
    self = this;
  if (btn) btn.addEventListener("click", () => self.calcChain()); // phần tử mới mỗi lần render → không trùng listener
};
