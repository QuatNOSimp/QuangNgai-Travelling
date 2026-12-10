"use strict";
/* ---------- MAP: DIRECTIONS (ORS Standard) ---------- */
const MapDirections = {
  destId: null,
  origin: null,
  profile: "driving-car",
  route: null,
  loading: false,
  aborter: null,
  cache: new Map(),
  calls: [],
  dayCount: 0,
  PROFILES: [
    ["driving-car", "fa-car", "Ô tô"],
    ["cycling-regular", "fa-bicycle", "Xe đạp"],
    ["foot-walking", "fa-person-walking", "Đi bộ"],
  ],
  stepIcon(t) {
    if ([0, 2, 4, 12].indexOf(t) >= 0) return "fa-arrow-left";
    if ([1, 3, 5, 13].indexOf(t) >= 0) return "fa-arrow-right";
    if (t === 7 || t === 8) return "fa-rotate";
    if (t === 9) return "fa-rotate-left";
    if (t === 10) return "fa-flag-checkered";
    if (t === 11) return "fa-location-dot";
    return "fa-arrow-up";
  },
  fmtKm(m) {
    return m >= 10000
      ? Math.round(m / 1000) + " km"
      : (m / 1000).toFixed(1) + " km";
  },
  fmtDur(s) {
    const total = Math.round(s / 60),
      h = Math.floor(total / 60),
      m = total % 60;
    return h ? h + " giờ " + m + " phút" : m + " phút";
  },
  open(destId) {
    const d = Store.dest(destId);
    if (!d || !d.coordinates || d.coordinates.lat == null) {
      Toast.show("Địa điểm chưa có tọa độ để định tuyến.", "error");
      return;
    }
    this.destId = d.id;
    this.origin = null;
    this.route = null;
    this.removeRouteLayers();
    $("#map-shell").classList.add("route-open");
    $("#map-shell").classList.remove("sheet-open");
    this.renderPanel(d);
  },
  renderPanel(d) {
    const opts = MapMarkers.all()
      .filter((x) => x.id !== d.id)
      .map(
        (x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>",
      )
      .join("");
    $("#map-route").innerHTML =
      '<div class="mr-head"><h3><i class="fa-solid fa-diamond-turn-right"></i> Chỉ đường</h3>' +
      '<button type="button" class="icon-x" data-action="map-route-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="mr-body">' +
      '<p class="mr-dest"><i class="fa-solid fa-location-dot"></i> Đến: <strong>' +
      esc(d.name) +
      "</strong></p>" +
      '<div class="mr-block"><span class="mr-label">Điểm xuất phát</span>' +
      '<button type="button" class="btn btn-line btn-sm" data-action="map-route-origin-geo"><i class="fa-solid fa-location-crosshairs"></i> Vị trí của tôi</button>' +
      '<p class="mr-geo-status" id="map-route-geo-status"></p>' +
      '<div class="select-wrap mr-select"><select data-change="map-route-origin" id="map-route-origin-select" aria-label="Chọn điểm xuất phát">' +
      '<option value="">- Hoặc chọn một địa điểm -</option>' +
      opts +
      "</select></div>" +
      '<p class="mr-origin" id="map-route-origin-label">Chưa chọn điểm xuất phát</p></div>' +
      '<div class="mr-block"><span class="mr-label">Phương tiện</span><div class="chips-row" id="map-route-profiles">' +
      this.PROFILES.map(
        (p) =>
          '<button type="button" class="chip" data-action="map-route-profile" data-profile="' +
          p[0] +
          '"><i class="fa-solid ' +
          p[1] +
          '"></i>' +
          p[2] +
          "</button>",
      ).join("") +
      "</div></div>" +
      '<button type="button" class="btn btn-primary btn-block mr-calc" id="map-route-calc-btn" data-action="map-route-calc">' +
      '<i class="fa-solid fa-route"></i> <span class="mr-calc-label">Tính tuyến đường</span></button>' +
      '<p class="form-status" id="map-route-status"></p>' +
      '<div id="map-route-result"></div>' +
      '<p class="mr-note"><i class="fa-solid fa-circle-info"></i> Tọa độ địa điểm ở mức ước lượng (approximate). Thời gian do ORS ước tính theo mô hình, không phải giao thông thời gian thực. Chỉ dẫn bằng tiếng Anh (ORS chưa hỗ trợ tiếng Việt).</p>' +
      "</div>";
    $("#map-route").classList.add("open");
    this.syncProfileUI();
    this.syncOriginUI();
  },
  syncProfileUI() {
    $$("#map-route-profiles .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.profile === this.profile),
    );
  },
  syncOriginUI() {
    const el = $("#map-route-origin-label");
    if (el)
      el.textContent = this.origin
        ? "Từ: " + this.origin.label
        : "Chưa chọn điểm xuất phát";
    const sel = $("#map-route-origin-select");
    if (sel && this.origin && this.origin.id) sel.value = this.origin.id;
    if (this.origin) {
      const g = $("#map-route-geo-status");
      if (g) g.textContent = "";
    }
  },
  setStatus(type, msg) {
    const s = $("#map-route-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  setLoading(on) {
    this.loading = on;
    const btn = $("#map-route-calc-btn");
    if (btn) {
      btn.disabled = on;
      btn.classList.toggle("loading", on);
      btn.querySelector(".mr-calc-label").textContent = on
        ? "Đang tính tuyến…"
        : "Tính tuyến đường";
    }
    if (on) this.setStatus("info", "Đang gửi yêu cầu tới OpenRouteService…");
  },
  httpMessage(status) {
    if (status === 400)
      return "Dữ liệu gửi đi không hợp lệ (400). Có thể điểm nằm ngoài vùng đường bộ.";
    if (status === 401 || status === 403)
      return "API key ORS không hợp lệ hoặc chưa được cấp quyền (401/403).";
    if (status === 404)
      return "Không tìm thấy tuyến hoặc phương tiện không được hỗ trợ (404).";
    if (status === 429)
      return "Đã vượt giới hạn yêu cầu ORS (429). Vui lòng đợi rồi thử lại.";
    if (status >= 500)
      return "Máy chủ định tuyến đang gặp sự cố. Vui lòng thử lại sau.";
    return "Hiện chưa thể tính toán tuyến đường. Vui lòng thử lại sau.";
  },
  async calc() {
    if (this.loading) return;
    const d = Store.dest(this.destId);
    if (!d || !MapPage.ready) return;
    if (!this.origin) {
      this.setStatus(
        "warn",
        "Hãy chọn điểm xuất phát: bấm “Vị trí của tôi” hoặc chọn một địa điểm.",
      );
      return;
    }
    if (!ORS_CONFIG.API_KEY || ORS_CONFIG.API_KEY === "YOUR_ORS_API_KEY") {
      this.setStatus(
        "warn",
        "Chưa cấu hình API key. Mở script.js và thay ORS_CONFIG.API_KEY bằng key của bạn (đăng ký tại account.heigit.org).",
      );
      return;
    }
    const dest = [d.coordinates.lng, d.coordinates.lat]; // [lng, lat] - không đảo
    const key =
      this.profile +
      "|" +
      this.origin.coords.map((n) => n.toFixed(5)).join(",") +
      "|" +
      dest.map((n) => n.toFixed(5)).join(",");
    if (this.cache.has(key)) {
      this.drawRoute(this.cache.get(key), d);
      return;
    }
    const now = Date.now();
    this.calls = this.calls.filter((t) => now - t < 60000);
    if (
      this.calls.length &&
      now - this.calls[this.calls.length - 1] < ORS_CONFIG.MIN_GAP_MS
    ) {
      Toast.show(
        "Bạn thao tác hơi nhanh - vui lòng đợi vài giây rồi thử lại.",
        "info",
      );
      return;
    }
    if (
      this.calls.length >= ORS_CONFIG.MAX_PER_MIN ||
      this.dayCount >= ORS_CONFIG.MAX_PER_DAY
    ) {
      this.setStatus(
        "err",
        "Đã chạm giới hạn yêu cầu định tuyến của phiên làm việc. Vui lòng thử lại sau.",
      );
      return;
    }
    this.setLoading(true);
    this.setStatus("info", "Đang gửi yêu cầu tới OpenRouteService…");
    this.aborter = new AbortController();
    const timer = setTimeout(() => this.aborter.abort(), ORS_CONFIG.TIMEOUT_MS);
    this.calls.push(now);
    this.dayCount++;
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
            coordinates: [this.origin.coords, dest],
            instructions: true,
            preference: "recommended",
          }),
          signal: this.aborter.signal,
        },
      );
      if (!res.ok) {
        this.setStatus("err", this.httpMessage(res.status));
        return;
      }
      const gj = await res.json();
      const f = gj.features && gj.features[0];
      if (!f || !f.geometry || !f.geometry.coordinates.length) {
        this.setStatus(
          "err",
          "Không tìm được tuyến đường phù hợp cho cặp điểm này.",
        );
        return;
      }
      this.cache.set(key, f);
      this.drawRoute(f, d);
    } catch (err) {
      this.setStatus(
        "err",
        err.name === "AbortError"
          ? "Yêu cầu định tuyến quá thời gian. Vui lòng thử lại."
          : "Không thể kết nối máy chủ định tuyến. Kiểm tra Internet và thử lại.",
      );
    } finally {
      clearTimeout(timer);
      this.setLoading(false);
    }
  },
  removeRouteLayers() {
    const map = MapPage.map;
    if (!map || !MapPage.ready) return;
    ["qn-route-pts", "qn-route-line", "qn-route-casing"].forEach((id) => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    ["qn-route", "qn-route-pts"].forEach((id) => {
      if (map.getSource(id)) map.removeSource(id);
    });
  },
  drawRoute(f, d) {
    const map = MapPage.map;
    this.removeRouteLayers();
    this.route = f;
    const below = map.getLayer("qn-hover") ? "qn-hover" : undefined; // tuyến nằm DƯỚI marker
    map.addSource("qn-route", { type: "geojson", data: f });
    map.addLayer(
      {
        id: "qn-route-casing",
        type: "line",
        source: "qn-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": 9,
          "line-opacity": 0.95,
        },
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
    const coords = f.geometry.coordinates;
    const pts = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { role: "start" },
          geometry: { type: "Point", coordinates: coords[0] },
        },
        {
          type: "Feature",
          properties: { role: "end" },
          geometry: { type: "Point", coordinates: coords[coords.length - 1] },
        },
      ],
    };
    map.addSource("qn-route-pts", { type: "geojson", data: pts });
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
            "#a05f3d",
          ],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#fff",
        },
      },
      below,
    );
    const b = coords.reduce(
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
    this.renderResult(f, d);
    this.setStatus("ok", "");
  },
  renderResult(f, d) {
    const sum = (f.properties && f.properties.summary) || {};
    const steps = [];
    ((f.properties && f.properties.segments) || []).forEach((seg) =>
      (seg.steps || []).forEach((s) => steps.push(s)),
    );
    const profileLabel =
      (this.PROFILES.find((p) => p[0] === this.profile) || [])[2] ||
      this.profile;
    const osm =
      "https://www.openstreetmap.org/directions?route=" +
      this.origin.coords[1] +
      "," +
      this.origin.coords[0] +
      ";" +
      d.coordinates.lat +
      "," +
      d.coordinates.lng;
    $("#map-route-result").innerHTML =
      '<div class="mr-summary">' +
      '<p class="mr-path">' +
      esc(this.origin.label) +
      ' <i class="fa-solid fa-arrow-right"></i> ' +
      esc(d.name) +
      "</p>" +
      '<div class="mr-meta"><span><i class="fa-solid fa-car"></i>' +
      esc(profileLabel) +
      "</span>" +
      "<span><strong>" +
      this.fmtKm(sum.distance || 0) +
      "</strong></span>" +
      "<span><strong>" +
      this.fmtDur(sum.duration || 0) +
      "</strong></span></div>" +
      '<button type="button" class="btn btn-line btn-sm" data-action="map-route-clear"><i class="fa-solid fa-eraser"></i> Xóa tuyến</button></div>' +
      (steps.length
        ? '<ol class="mr-steps">' +
          steps
            .map(
              (s, i) =>
                '<li><span class="mr-step-num">' +
                String(i + 1).padStart(2, "0") +
                "</span>" +
                '<i class="fa-solid ' +
                this.stepIcon(s.type) +
                '"></i>' +
                "<div><p>" +
                esc(s.instruction) +
                "</p><em>" +
                this.fmtKm(s.distance || 0) +
                "</em></div></li>",
            )
            .join("") +
          "</ol>"
        : "") +
      '<a class="mr-osm" href="' +
      esc(osm) +
      '" target="_blank" rel="noopener">Mở tuyến trên OpenStreetMap <i class="fa-solid fa-arrow-up-right-from-square"></i></a>';
  },
  clearRoute() {
    this.removeRouteLayers();
    this.route = null;
    const r = $("#map-route-result");
    if (r) r.innerHTML = "";
    this.setStatus("", "");
  },
  close() {
    if (this.aborter) this.aborter.abort();
    this.clearRoute();
    const p = $("#map-route");
    if (p) p.classList.remove("open");
    const shell = $("#map-shell");
    if (shell) shell.classList.remove("route-open");
  },
};
