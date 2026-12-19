"use strict";
/* ---------- MAP: GEOLOCATION + GPS TRACKING ----------
   - Tự xin quyền 1 lần khi mở trang Map (autoStart), theo dõi liên tục bằng watchPosition.
   - Vị trí chỉ giữ trong bộ nhớ phiên - KHÔNG localStorage, KHÔNG gửi lên server.
   - Giữ nguyên API cũ: locate(onSuccess), showMarker(), coords, marker, busy. */
const MapLocator = {
  coords: null, // { lng, lat, accuracy, t } - chỉ trong phiên
  marker: null,
  busy: false,
  status: "idle", // idle | locating | watching | prompt | denied | error | unsupported | insecure
  watchId: null,
  ACC_SRC: "qn-user-acc",
  MOVE_MIN_M: 60, // di chuyển tối thiểu để tính lại danh sách
  LIST_MIN_MS: 3000, // giãn cách tối thiểu giữa 2 lần render danh sách
  LOW_ACC_M: 250, // ngưỡng coi là tín hiệu yếu
  _markerMap: null,
  _asked: false, // đã xin quyền trong phiên (không hỏi lại liên tục)
  _centered: false, // chỉ tự căn giữa ở lần định vị đầu tiên
  _permQuery: null,
  _visBound: false,
  _paused: false,
  _weak: false,
  _lastListPos: null,
  _lastListT: 0,
  _listTimer: null,
  _toastState: "",

  hasFix() {
    return !!this.coords;
  },

  /* Haversine: khoảng cách ĐƯỜNG THẲNG (mét) - không phải quãng đường di chuyển */
  _hav(lat1, lng1, lat2, lng2) {
    const rad = Math.PI / 180,
      R = 6371008.8;
    const dLat = (lat2 - lat1) * rad,
      dLng = (lng2 - lng1) * rad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) *
        Math.cos(lat2 * rad) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  },
  distanceTo(d) {
    if (!this.coords || !d || !d.coordinates) return null;
    const c = d.coordinates;
    if (typeof c.lat !== "number" || typeof c.lng !== "number") return null;
    return this._hav(this.coords.lat, this.coords.lng, c.lat, c.lng);
  },
  fmtDist(m) {
    if (m == null || !isFinite(m)) return "";
    if (m < 950) return Math.round(m / 10) * 10 + " m";
    if (m < 10000) return (m / 1000).toFixed(1).replace(".", ",") + " km";
    return Math.round(m / 1000) + " km";
  },

  /* Gọi từ MapPage.onShow - idempotent, không tạo watcher trùng */
  autoStart() {
    if (!("geolocation" in navigator)) {
      this.status = "unsupported";
      this.renderStatus();
      return;
    }
    if (!window.isSecureContext) {
      this.status = "insecure";
      this.renderStatus();
      return;
    }
    if (this.watchId != null || this.busy) {
      this.renderStatus();
      return;
    }
    if (this.status === "denied") {
      this.renderStatus();
      return;
    }
    this.queryPermission().then((st) => {
      if (st === "granted") this.startWatch();
      else if (st === "denied") {
        this.status = "denied";
        this.renderStatus();
      } else if (!this._asked) {
        this._asked = true;
        this.locate(null, true); // xin quyền đúng 1 lần, im lặng khi thành công
      } else {
        this.status = "prompt";
        this.renderStatus();
      }
    });
  },
  async queryPermission() {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        if (!this._permQuery) {
          this._permQuery = await navigator.permissions.query({
            name: "geolocation",
          });
          this._permQuery.onchange = () => {
            const st = this._permQuery.state;
            if (st === "granted" && Router.current === "map") this.startWatch();
            else if (st === "denied") {
              this.stop();
              this.status = "denied";
              this.renderStatus();
            }
          };
        }
        return this._permQuery.state;
      }
    } catch (e) {
      /* iOS Safari cũ không có Permissions API cho geolocation */
    }
    return "prompt";
  },

  /* API cũ - nút "Vị trí của tôi" và chọn điểm xuất phát trong panel chỉ đường */
  locate(onSuccess, silent) {
    if (this.busy) return;
    if (!("geolocation" in navigator)) {
      Toast.show("Trình duyệt của bạn không hỗ trợ định vị.", "error");
      this.status = "unsupported";
      this.renderStatus();
      return;
    }
    if (!window.isSecureContext) {
      Toast.show("Định vị cần chạy trên HTTPS (hoặc localhost).", "error");
      this.status = "insecure";
      this.renderStatus();
      return;
    }
    // Đã có vị trí mới (<15s): dùng lại ngay, không xin lại
    if (this.coords && Date.now() - this.coords.t < 15000) {
      this.centerOnUser(14);
      this.startWatch();
      if (typeof onSuccess === "function") onSuccess(this.coords);
      return;
    }
    this.busy = true;
    this.status = "locating";
    this.renderStatus();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.busy = false;
        this.applyFix(pos);
        this.centerOnUser(14);
        if (!silent) Toast.show("Đã xác định vị trí của bạn.", "success");
        this.startWatch();
        if (typeof onSuccess === "function") onSuccess(this.coords);
      },
      (err) => {
        this.busy = false;
        this.handleError(err, true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  },

  startWatch() {
    if (
      this.watchId != null ||
      this.status === "denied" ||
      !("geolocation" in navigator) ||
      !window.isSecureContext
    )
      return;
    this._paused = false;
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => {
        this.applyFix(pos);
        if (!this._centered) this.centerOnUser(0); // chỉ căn giữa lần đầu
      },
      (err) => this.handleError(err, false),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 },
    );
    this.status = "watching";
    this.renderStatus();
    this.bindLifecycle();
  },
  stop() {
    if (this.watchId != null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    clearTimeout(this._listTimer);
    if (this.status === "watching") this.status = "idle";
    this.renderStatus();
  },
  bindLifecycle() {
    if (this._visBound) return;
    this._visBound = true;
    // Tab ẩn: tạm dừng watcher để tiết kiệm pin; hiện lại + đang ở Map: chạy tiếp
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (this.watchId != null) {
          this._paused = true;
          navigator.geolocation.clearWatch(this.watchId);
          this.watchId = null;
        }
      } else if (
        this._paused &&
        Router.current === "map" &&
        this.status !== "denied"
      )
        this.startWatch();
    });
    window.addEventListener("pagehide", () => this.stop());
  },

  applyFix(pos) {
    const c = pos.coords;
    this.coords = {
      lng: c.longitude,
      lat: c.latitude,
      accuracy: c.accuracy || 0,
      t: Date.now(),
    };
    this._weak = false;
    this.showMarker();
    this.updateAccuracyCircle();
    this.scheduleListUpdate();
    this.renderStatus();
  },
  centerOnUser(minZoom) {
    if (!this.coords || !MapPage.map || !MapPage.ready) return;
    if (!MapPage.inBounds(this.coords.lng, this.coords.lat)) {
      if (this._toastState !== "outside") {
        this._toastState = "outside";
        Toast.show(
          "Vị trí của bạn nằm ngoài phạm vi bản đồ Quảng Ngãi - vẫn có thể dùng làm điểm xuất phát.",
          "info",
        );
      }
      return;
    }
    this._centered = true;
    const acc = this.coords.accuracy || 0;
    const accZoom = acc <= 60 ? 15 : acc <= this.LOW_ACC_M ? 13.5 : 12;
    MapPage.map.flyTo({
      center: [this.coords.lng, this.coords.lat],
      zoom: Math.max(accZoom, minZoom || 0),
      duration: REDUCED ? 0 : 1100,
    });
  },

  /* Chỉ tính lại danh sách khi di chuyển đủ xa, giãn cách tối thiểu 3s */
  scheduleListUpdate() {
    const moved = this._lastListPos
      ? this._hav(
          this._lastListPos.lat,
          this._lastListPos.lng,
          this.coords.lat,
          this.coords.lng,
        )
      : Infinity;
    if (moved < Math.max(this.MOVE_MIN_M, (this.coords.accuracy || 0) * 0.4)) {
      this.updateAccBadge();
      return;
    }
    const wait = this.LIST_MIN_MS - (Date.now() - this._lastListT);
    clearTimeout(this._listTimer);
    if (wait <= 0) this.flushListUpdate();
    else this._listTimer = setTimeout(() => this.flushListUpdate(), wait);
  },
  flushListUpdate() {
    this._lastListPos = this.coords;
    this._lastListT = Date.now();
    if (typeof MapPage !== "undefined" && MapPage.onUserLocation)
      MapPage.onUserLocation();
  },

  handleError(err, manual) {
    let msg;
    if (err && err.code === 1) {
      this.stop();
      this.status = "denied";
      msg =
        "Bạn chưa cấp quyền truy cập vị trí. Mở cài đặt trang (biểu tượng ổ khóa cạnh địa chỉ) → Vị trí → Cho phép, rồi bấm Thử lại.";
      if (this._toastState !== "denied") {
        this._toastState = "denied";
        Toast.show(msg, "info");
      }
    } else if (err && err.code === 3) {
      msg =
        "Hết thời gian chờ định vị - tín hiệu GPS yếu. Hãy thử lại ở nơi thoáng hơn.";
      if (manual) Toast.show(msg, "error");
      this._weak = true;
      if (this.watchId == null) this.status = "error";
    } else {
      msg = "Không thể xác định vị trí hiện tại. Vui lòng thử lại.";
      if (manual) Toast.show(msg, "error");
      this._weak = true;
      if (this.watchId == null) this.status = "error";
    }
    const el = $("#map-route-geo-status");
    if (el) el.textContent = msg;
    this.renderStatus();
  },

  /* Marker DOM luôn nằm TRÊN các layer địa điểm; tái sử dụng, không tạo trùng */
  showMarker() {
    const map = MapPage.map;
    if (!map || !MapPage.ready || !this.coords) return;
    if (this.marker && this._markerMap === map) {
      this.marker.setLngLat([this.coords.lng, this.coords.lat]);
      return;
    }
    if (this.marker) {
      this.marker.remove();
      this.marker = null;
    }
    const el = document.createElement("div");
    el.className = "map-user-marker";
    el.innerHTML = '<span class="um-ring"></span><span class="um-dot"></span>';
    this.marker = new maplibregl.Marker({ element: el })
      .setLngLat([this.coords.lng, this.coords.lat])
      .addTo(map);
    this._markerMap = map;
  },
  /* Vòng tròn sai số GPS: polygon 64 đỉnh, không cần thư viện mới */
  circleFeature() {
    const c = this.coords,
      r = clamp(c.accuracy || 0, 15, 3000),
      steps = 64,
      ring = [];
    const dLat = r / 111320,
      dLng = r / (111320 * Math.cos((c.lat * Math.PI) / 180));
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      ring.push([c.lng + dLng * Math.cos(a), c.lat + dLat * Math.sin(a)]);
    }
    return {
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [ring] },
    };
  },
  updateAccuracyCircle() {
    const map = MapPage.map;
    if (!map || !MapPage.ready || !this.coords) return;
    const acc = this.coords.accuracy || 0;
    const show =
      acc > 0 &&
      acc <= 1500 &&
      MapPage.inBounds(this.coords.lng, this.coords.lat);
    const data = show
      ? this.circleFeature()
      : { type: "FeatureCollection", features: [] };
    if (map.getSource(this.ACC_SRC)) {
      map.getSource(this.ACC_SRC).setData(data);
      return;
    }
    map.addSource(this.ACC_SRC, { type: "geojson", data: data });
    const below = map.getLayer("qn-hover") ? "qn-hover" : undefined;
    map.addLayer(
      {
        id: "qn-user-acc-fill",
        type: "fill",
        source: this.ACC_SRC,
        paint: { "fill-color": "#2f6fb2", "fill-opacity": 0.1 },
      },
      below,
    );
    map.addLayer(
      {
        id: "qn-user-acc-line",
        type: "line",
        source: this.ACC_SRC,
        paint: {
          "line-color": "#2f6fb2",
          "line-width": 1,
          "line-opacity": 0.35,
        },
      },
      below,
    );
  },
  /* Gọi sau mỗi lần bản đồ khởi tạo / retry: gắn lại marker, không tạo watcher mới */
  onMapReady(map) {
    if (this.marker && this._markerMap !== map) {
      this.marker.remove();
      this.marker = null;
      this._markerMap = null;
    }
    if (this.coords) {
      this.showMarker();
      this.updateAccuracyCircle();
    }
    this.renderStatus();
  },

  renderStatus() {
    const btn = $("#map-locate-btn");
    if (btn) {
      btn.classList.toggle("locating", this.busy);
      btn.classList.toggle(
        "active",
        this.hasFix() && this.status === "watching",
      );
      btn.classList.toggle("denied", this.status === "denied");
    }
    let html = "",
      warn = false;
    if (this.status === "unsupported")
      html =
        '<i class="fa-solid fa-circle-exclamation"></i> Trình duyệt không hỗ trợ định vị.';
    else if (this.status === "insecure")
      html =
        '<i class="fa-solid fa-lock"></i> Định vị cần chạy trên HTTPS (hoặc localhost).';
    else if (this.status === "denied") {
      warn = true;
      html =
        '<i class="fa-solid fa-location-dot"></i> Quyền vị trí đang tắt. Bật lại trong cài đặt trang rồi thử lại. <button type="button" class="gps-retry" data-action="map-locate">Thử lại</button>';
    } else if (this.status === "prompt")
      html =
        '<i class="fa-solid fa-location-crosshairs"></i> Bật định vị để khám phá địa điểm gần bạn. <button type="button" class="gps-retry" data-action="map-locate">Bật định vị</button>';
    else if (this.status === "locating")
      html =
        '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lấy vị trí của bạn…';
    else if (this.status === "error") {
      warn = true;
      html =
        '<i class="fa-solid fa-triangle-exclamation"></i> Chưa lấy được vị trí (tín hiệu yếu hoặc hết thời gian). <button type="button" class="gps-retry" data-action="map-locate">Thử lại</button>';
    } else if (
      this.status === "watching" &&
      this.hasFix() &&
      (this.coords.accuracy || 0) > this.LOW_ACC_M
    )
      html =
        '<i class="fa-solid fa-satellite-dish"></i> Tín hiệu GPS yếu (±' +
        Math.round(this.coords.accuracy) +
        " m) - vị trí chỉ mang tính tham khảo.";
    else if (this.status === "watching" && this._weak)
      html =
        '<i class="fa-solid fa-satellite-dish"></i> Đang chờ tín hiệu GPS…';
    const note = $("#map-gps-note");
    if (note) {
      note.innerHTML = html;
      note.hidden = !html;
    }
    const shell = $("#map-shell");
    if (shell) shell.classList.toggle("gps-warn", warn);
    if (typeof MapPage !== "undefined" && MapPage.renderDistanceChips)
      MapPage.renderDistanceChips();
    this.updateAccBadge();
  },
  updateAccBadge() {
    const el = $("#map-nearby-acc");
    if (el && this.coords)
      el.textContent = "±" + Math.round(this.coords.accuracy || 0) + " m";
  },
};
