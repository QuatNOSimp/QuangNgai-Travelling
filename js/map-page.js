"use strict";
/* ---------- PAGE: MAP (MapLibre + OpenFreeMap) ---------- */
const MapPage = {
  title: "Bản đồ",
  map: null,
  ready: false,
  _watchdog: null,
  state: {
    region: "all",
    query: "",
    cat: "all",
    focus: null,
    routeTarget: null,
    selectedId: null,
  },

  inBounds(lng, lat) {
    const b = MAP_CONFIG.MAX_BOUNDS;
    if (lng < b[0][0] || lng > b[1][0] || lat < b[0][1] || lat > b[1][1])
      return false;
    if (QUANG_NGAI_BOUNDARY_GEOJSON) return this.pointInBoundary(lng, lat);
    return true; // chỉ bbox - KHÔNG phải ranh giới hành chính thật
  },
  boundaryRings() {
    const g = QUANG_NGAI_BOUNDARY_GEOJSON;
    const geom = !g
      ? null
      : g.type === "Feature"
        ? g.geometry
        : g.type === "FeatureCollection"
          ? (g.features[0] || {}).geometry
          : g;
    if (!geom) return [];
    if (geom.type === "Polygon") return [geom.coordinates];
    if (geom.type === "MultiPolygon") return geom.coordinates;
    return [];
  },
  pointInBoundary(lng, lat) {
    const inRing = (ring) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0],
          yi = ring[i][1],
          xj = ring[j][0],
          yj = ring[j][1];
        if (
          yi > lat !== yj > lat &&
          lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
      return inside;
    };
    return this.boundaryRings().some(
      (p) => inRing(p[0]) && !p.slice(1).some(inRing),
    );
  },

  build(el) {
    const catChips =
      '<button type="button" class="chip active" data-action="map-cat" data-cat="all"><i class="fa-solid fa-border-all"></i>Tất cả</button>' +
      Store.data.categories
        .map(
          (c) =>
            '<button type="button" class="chip" data-action="map-cat" data-cat="' +
            esc(c.id) +
            '"><i class="' +
            esc(c.icon) +
            '"></i>' +
            esc(c.name) +
            "</button>",
        )
        .join("");
    el.innerHTML =
      '<div class="map-stage"><div class="map-shell" id="map-shell">' +
      '<aside class="map-side" id="map-side">' +
      '<button type="button" class="map-sheet-handle" data-action="map-sheet-toggle" aria-label="Mở rộng / thu gọn danh sách"><span></span></button>' +
      '<div class="map-side-head">' +
      '<div class="search-box"><i class="fa-solid fa-magnifying-glass"></i>' +
      '<input type="search" data-input="map-search" placeholder="Tìm địa điểm… (ly son, mang den, thac)" aria-label="Tìm địa điểm"></div>' +
      '<div class="chips-row" id="map-regions">' +
      '<button type="button" class="chip active" data-action="map-region" data-region="all">Tất cả</button>' +
      '<button type="button" class="chip" data-action="map-region" data-region="east"><i class="fa-solid fa-water"></i>Đông</button>' +
      '<button type="button" class="chip" data-action="map-region" data-region="west"><i class="fa-solid fa-mountain-sun"></i>Tây</button></div>' +
      '<div class="chips-row map-cats" id="map-cats">' +
      catChips +
      "</div>" +
      '<p class="map-count" id="map-count"></p></div>' +
      '<div class="map-list" id="map-list"></div></aside>' +
      '<button type="button" class="map-side-toggle" data-action="map-sidebar-toggle" title="Thu gọn / mở danh sách" aria-label="Thu gọn / mở danh sách"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<div class="map-canvas-wrap">' +
      '<div class="map-canvas" id="map-canvas"></div>' +
      '<div class="map-loading" id="map-loading"><span class="ml-spin"></span><p>Đang tải bản đồ…</p></div>' +
      '<div class="map-error" id="map-error" hidden><i class="fa-solid fa-triangle-exclamation"></i><p id="map-error-msg"></p>' +
      '<button type="button" class="btn btn-dark btn-sm" data-action="map-retry"><i class="fa-solid fa-rotate-left"></i> Thử lại</button></div>' +
      '<div class="map-ctrls">' +
      '<button type="button" data-action="map-zoom" data-step="1" title="Phóng to" aria-label="Phóng to"><i class="fa-solid fa-plus"></i></button>' +
      '<button type="button" data-action="map-zoom" data-step="-1" title="Thu nhỏ" aria-label="Thu nhỏ"><i class="fa-solid fa-minus"></i></button>' +
      '<button type="button" data-action="map-locate" id="map-locate-btn" title="Vị trí của tôi" aria-label="Vị trí của tôi"><i class="fa-solid fa-location-crosshairs"></i></button>' +
      '<button type="button" data-action="map-fullscreen" title="Toàn màn hình" aria-label="Toàn màn hình"><i class="fa-solid fa-expand"></i></button>' +
      '<button type="button" data-action="map-reset" title="Toàn cảnh tỉnh" aria-label="Toàn cảnh tỉnh"><i class="fa-solid fa-rotate-left"></i></button></div>' +
      '<p class="map-bbox-note"><i class="fa-solid fa-circle-info"></i> Khung nhìn giới hạn theo bounding box (chưa phải ranh giới hành chính chính thức).</p>' +
      '<aside class="map-route" id="map-route" aria-label="Chỉ đường"></aside>' +
      "</div></div></div>";
  },

  initMap() {
    if (this.map || this._booting) return;

    if (!window.maplibregl) {
      this.fail("Không tải được thư viện bản đồ (CDN). Kiểm tra kết nối mạng.");
      return;
    }
    const test = document.createElement("canvas");
    if (!(test.getContext("webgl2") || test.getContext("webgl"))) {
      this.fail(
        "Trình duyệt của bạn không hỗ trợ WebGL nên không hiển thị được bản đồ.",
      );
      return;
    }

    const boot = (this._bootId = (this._bootId || 0) + 1);
    this._booting = true;

    clearTimeout(this._watchdog);
    this._watchdog = setTimeout(() => {
      if (!this.ready) this.fail("Bản đồ tải quá lâu. Vui lòng thử lại.");
    }, 15000);

    StyleGuard.load(MAP_CONFIG.STYLE_URL).then((style) => {
      if (boot !== this._bootId) return; // đã retry hoặc đã huỷ
      this._booting = false;
      if (!$("#map-canvas")) return;
      this.createMap(style);
    });
  },
  createMap(style) {
    this.map = new maplibregl.Map({
      container: "map-canvas",
      style: style,
      center: MAP_CONFIG.CAMERAS.all.center,
      zoom: MAP_CONFIG.CAMERAS.all.zoom,
      maxBounds: MAP_CONFIG.MAX_BOUNDS,
      minZoom: MAP_CONFIG.MIN_ZOOM,
      maxZoom: MAP_CONFIG.MAX_ZOOM,
      attributionControl: { compact: true },
      transformStyle: (prev, next) => StyleGuard.sanitize(next),
    });

    // OpenFreeMap tham chiếu icon không có trong sprite → cấp ảnh trong suốt 1×1
    this.map.on("styleimagemissing", (e) => {
      const id = e.id;
      if (!id || this.map.hasImage(id)) return;
      try {
        this.map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
      } catch (err) {
        /* bỏ qua icon không hợp lệ */
      }
    });

    this.map.on("load", async () => {
      clearTimeout(this._watchdog);
      this.ready = true;
      $("#map-loading").style.display = "none";
      $("#map-error").style.display = "none";
      this.map.resize();
      this.applyBoundary();
      try {
        await MapMarkers.setup(this.map);
      } catch (err) {
        console.warn("Không dựng được lớp marker:", err);
      }
      this.applyFilter();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => this.fitRegion("all", false)),
      );
      this.consumePending();
    });

    this.map.on("error", (e) => {
      const err = e && e.error;
      if (StyleGuard.isExpressionError(err)) return; // không phải lỗi chết người
      if (!this.ready && !e.sourceId) {
        this.fail(
          "Không tải được bản đồ nền OpenFreeMap. Kiểm tra kết nối mạng rồi thử lại.",
        );
        return;
      }
      console.warn("Map error:", err);
    });
  },
  fail(msg) {
    clearTimeout(this._watchdog);
    $("#map-loading").style.display = "none";
    $("#map-error").style.display = "grid";
    $("#map-error-msg").textContent = msg;
  },
  retry() {
    clearTimeout(this._watchdog);
    this._bootId = (this._bootId || 0) + 1;
    this._booting = false;
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.ready = false;
    MapMarkers.ready = false;
    MapMarkers.popup = null;
    $("#map-error").style.display = "none";
    $("#map-loading").style.display = "grid";
    this.initMap();
  },

  applyBoundary() {
    if (!QUANG_NGAI_BOUNDARY_GEOJSON || !this.ready) return;
    const map = this.map;
    const rings = this.boundaryRings();
    const world = [
      [-180, -85],
      [180, -85],
      [180, 85],
      [-180, 85],
      [-180, -85],
    ];
    map.addSource("qn-boundary", {
      type: "geojson",
      data: QUANG_NGAI_BOUNDARY_GEOJSON,
    });
    map.addSource("qn-outside", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [world].concat(rings.map((p) => p[0])),
        },
      },
    });
    map.addLayer({
      id: "qn-outside-fill",
      type: "fill",
      source: "qn-outside",
      paint: { "fill-color": "#f7f5ef", "fill-opacity": 0.55 },
    });
    map.addLayer({
      id: "qn-boundary-fill",
      type: "fill",
      source: "qn-boundary",
      paint: { "fill-color": "#438d83", "fill-opacity": 0.05 },
    });
    map.addLayer({
      id: "qn-boundary-glow",
      type: "line",
      source: "qn-boundary",
      paint: {
        "line-color": "#bd7954",
        "line-width": 6,
        "line-blur": 5,
        "line-opacity": 0.4,
      },
    });
    map.addLayer({
      id: "qn-boundary-line",
      type: "line",
      source: "qn-boundary",
      paint: { "line-color": "#bd7954", "line-width": 2 },
    });
    const note = $(".map-bbox-note");
    if (note)
      note.innerHTML =
        '<i class="fa-solid fa-circle-check"></i> Đã nạp ranh giới tỉnh (GeoJSON được cung cấp).';
  },

  filtered() {
    const s = this.state,
      q = norm(s.query);
    return MapMarkers.all().filter((d) => {
      if (s.region !== "all" && d.region !== s.region) return false;
      if (
        s.cat !== "all" &&
        d.category !== s.cat &&
        d.categories.indexOf(s.cat) < 0
      )
        return false;
      if (q) {
        const hay = norm(
          [
            d.name,
            d.address.commune,
            d.address.localDescription,
            d.categories.map((c) => Store.catName(c)).join(" "),
            d.tags.join(" "),
            d.shortDescription,
          ].join(" "),
        );
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  },
  applyFilter() {
    const list = this.filtered();
    if (this.ready) MapMarkers.update(this.map, list);
    this.renderList(list);
    $("#map-count").innerHTML = "<strong>" + list.length + "</strong> địa điểm";
    $$("#map-regions .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.region === this.state.region),
    );
    $$("#map-cats .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.cat === this.state.cat),
    );
    const inp = $('[data-input="map-search"]');
    if (inp && inp.value !== this.state.query) inp.value = this.state.query;
    Translator.scheduleRefresh();
  },
  renderList(list) {
    const wrap = $("#map-list");
    if (!list.length) {
      wrap.innerHTML =
        '<div class="map-list-empty"><i class="fa-regular fa-compass"></i><p>Không có địa điểm khớp bộ lọc.</p></div>';
      return;
    }
    wrap.innerHTML = list
      .map((d) => {
        const cats = d.categories
          .slice(0, 2)
          .map((c) => Store.catName(c))
          .join(" · ");
        return (
          '<article class="map-card' +
          (this.state.selectedId === d.id ? " selected" : "") +
          '" data-action="map-marker" data-id="' +
          esc(d.id) +
          '">' +
          '<img src="' +
          esc(Store.img(d)) +
          '" alt="' +
          esc(d.name) +
          '" loading="lazy">' +
          '<div class="mc-body"><span class="mc-cat ' +
          esc(d.region) +
          '">' +
          esc(cats) +
          "</span>" +
          '<h3><button type="button" data-action="map-marker" data-id="' +
          esc(d.id) +
          '">' +
          esc(d.name) +
          "</button></h3>" +
          "<p>" +
          esc(d.shortDescription) +
          "</p>" +
          '<span class="mc-addr"><i class="fa-solid fa-location-dot"></i>' +
          esc(d.address.commune || d.address.localDescription) +
          "</span></div>" +
          '<button type="button" class="mc-go" data-action="map-directions" data-id="' +
          esc(d.id) +
          '" title="Chỉ đường" aria-label="Chỉ đường tới ' +
          esc(d.name) +
          '"><i class="fa-solid fa-diamond-turn-right"></i></button></article>'
        );
      })
      .join("");
  },

  focus(id, fromMap) {
    const d = Store.dest(id);
    if (!d || !d.coordinates || d.coordinates.lat == null || !this.map) return;
    this.state.selectedId = id;
    $$(".map-card").forEach((c) =>
      c.classList.toggle("selected", c.dataset.id === id),
    );
    const card = $('.map-card[data-id="' + id + '"]');
    if (card)
      card.scrollIntoView({
        block: "nearest",
        behavior: REDUCED || fromMap ? "auto" : "smooth",
      });
    MapMarkers.select(id);
    this.map.flyTo({
      center: [d.coordinates.lng, d.coordinates.lat],
      zoom: Math.max(this.map.getZoom(), 13.5),
      duration: REDUCED ? 0 : 900,
    });
  },
  clearSelection() {
    this.state.selectedId = null;
    $$(".map-card.selected").forEach((c) => c.classList.remove("selected"));
    MapMarkers.deselect();
  },
  closePanel() {
    this.clearSelection();
  },

  _fitPadding(desired) {
    const canvas = this.map ? this.map.getCanvas() : null;
    const w = canvas ? canvas.clientWidth : 0;
    const h = canvas ? canvas.clientHeight : 0;
    const p = Object.assign({ top: 0, bottom: 0, left: 0, right: 0 }, desired);
    const maxW = Math.max(60, Math.floor(w * 0.86));
    const maxH = Math.max(60, Math.floor(h * 0.86));
    const sx = p.left + p.right;
    const sy = p.top + p.bottom;
    if (sx > maxW) {
      const k = maxW / sx;
      p.left = Math.floor(p.left * k);
      p.right = Math.floor(p.right * k);
    }
    if (sy > maxH) {
      const k = maxH / sy;
      p.top = Math.floor(p.top * k);
      p.bottom = Math.floor(p.bottom * k);
    }
    return p;
  },

  _safeFitBounds(bounds, options) {
    const map = this.map;
    if (!map) return;
    map.resize();

    const canvas = map.getCanvas();
    const w = canvas ? canvas.clientWidth : 0;
    const h = canvas ? canvas.clientHeight : 0;
    const fallback = () =>
      map.jumpTo({
        center: bounds.getCenter(),
        zoom: Math.min(options.maxZoom || 11, 11),
      });

    if (w < 160 || h < 160) return fallback();

    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    if (Math.abs(ne.lng - sw.lng) < 1e-6 && Math.abs(ne.lat - sw.lat) < 1e-6) {
      bounds.extend([sw.lng - 0.03, sw.lat - 0.03]);
      bounds.extend([ne.lng + 0.03, ne.lat + 0.03]);
    }

    const opts = Object.assign({}, options, {
      padding: this._fitPadding(options.padding),
    });
    if (!map.cameraForBounds(bounds, opts)) return fallback();
    map.fitBounds(bounds, opts);
  },

  fitRegion(r, animate) {
    if (!this.ready) return;
    const pts = MapMarkers.all().filter((d) => r === "all" || d.region === r);
    const mob = window.matchMedia("(max-width: 900px)").matches;
    const routeOpen = $("#map-shell").classList.contains("route-open");
    const padding = mob
      ? { top: 60, left: 40, right: 40, bottom: 250 }
      : { top: 60, left: 60, right: routeOpen ? 400 : 60, bottom: 60 };

    if (!pts.length) {
      const cam = MAP_CONFIG.CAMERAS[r] || MAP_CONFIG.CAMERAS.all;
      this.map.easeTo({
        center: cam.center,
        zoom: cam.zoom,
        duration: animate ? 800 : 0,
      });
      return;
    }

    const b = pts.reduce(
      (acc, d) => acc.extend([d.coordinates.lng, d.coordinates.lat]),
      new maplibregl.LngLatBounds(),
    );
    this._safeFitBounds(b, {
      padding: padding,
      duration: animate && !REDUCED ? 900 : 0,
      maxZoom: 12,
    });
  },
  setRegion(r) {
    this.state.region = r;
    this.applyFilter();
    this.fitRegion(r, true);
  },
  zoom(step) {
    if (this.ready)
      this.map.zoomTo(this.map.getZoom() + step, { duration: 300 });
  },
  reset() {
    this.state.region = "all";
    this.state.cat = "all";
    this.state.query = "";
    MapDirections.close();
    this.clearSelection();
    this.applyFilter();
    this.fitRegion("all", true);
  },
  fullscreen() {
    const stage = $(".map-stage");
    if (document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    if (stage.requestFullscreen) {
      stage
        .requestFullscreen()
        .catch(() =>
          Toast.show("Trình duyệt không cho phép toàn màn hình.", "info"),
        );
    } else
      Toast.show("Trình duyệt của bạn không hỗ trợ toàn màn hình.", "info");
  },
  toggleSidebar() {
    $("#map-shell").classList.toggle("side-collapsed");
    setTimeout(() => this.map && this.map.resize(), 360);
  },
  openDirections(id) {
    this.focus(id);
    MapDirections.open(id);
  },

  consumePending() {
    if (!this.ready) return;
    const fid = this.state.focus,
      rid = this.state.routeTarget;
    this.state.focus = null;
    this.state.routeTarget = null;
    if (fid || rid) {
      this.state.region = "all";
      this.state.cat = "all";
      this.state.query = "";
      this.applyFilter();
    }
    if (fid) this.focus(fid);
    if (rid) this.openDirections(rid);
  },
  onShow() {
    requestAnimationFrame(() => {
      if (!this.map) this.initMap();
      if (this.map) {
        this.map.resize();
        this.consumePending();
      }
    });
  },
};
