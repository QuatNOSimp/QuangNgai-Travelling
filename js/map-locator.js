"use strict";
/* ---------- MAP: GEOLOCATION (chỉ xin quyền khi bấm nút) ---------- */
const MapLocator = {
  coords: null,
  marker: null,
  busy: false,
  locate(onSuccess) {
    if (this.busy) return;
    if (!("geolocation" in navigator)) {
      Toast.show("Trình duyệt của bạn không hỗ trợ định vị.", "error");
      return;
    }
    if (!window.isSecureContext) {
      Toast.show("Định vị cần chạy trên HTTPS (hoặc localhost).", "error");
      return;
    }
    this.busy = true;
    const btn = $("#map-locate-btn");
    if (btn) btn.classList.add("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.busy = false;
        if (btn) btn.classList.remove("locating");
        this.coords = { lng: pos.coords.longitude, lat: pos.coords.latitude };
        if (MapPage.inBounds(this.coords.lng, this.coords.lat)) {
          this.showMarker();
          MapPage.map.flyTo({
            center: [this.coords.lng, this.coords.lat],
            zoom: 14,
            duration: REDUCED ? 0 : 1200,
          });
          Toast.show("Đã xác định vị trí của bạn.", "success");
        } else {
          Toast.show(
            "Vị trí của bạn nằm ngoài phạm vi bản đồ Quảng Ngãi - vẫn có thể dùng làm điểm xuất phát.",
            "info",
          );
        }
        if (typeof onSuccess === "function") onSuccess(this.coords);
      },
      (err) => {
        this.busy = false;
        if (btn) btn.classList.remove("locating");
        const msg =
          err.code === 1
            ? "Bạn chưa cấp quyền truy cập vị trí. Bạn vẫn có thể khám phá bản đồ bình thường."
            : "Không thể xác định vị trí hiện tại. Vui lòng thử lại.";
        Toast.show(msg, err.code === 1 ? "info" : "error");
        const el = $("#map-route-geo-status");
        if (el) el.textContent = msg;
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  },
  showMarker() {
    const map = MapPage.map;
    if (!map || !this.coords) return;
    if (!this.marker) {
      const el = document.createElement("div");
      el.className = "map-user-marker";
      el.innerHTML =
        '<span class="um-ring"></span><span class="um-dot"></span>';
      this.marker = new maplibregl.Marker({ element: el })
        .setLngLat([this.coords.lng, this.coords.lat])
        .addTo(map);
    } else this.marker.setLngLat([this.coords.lng, this.coords.lat]);
  },
};
