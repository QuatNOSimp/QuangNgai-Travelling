"use strict";
/* ---------- MAP BRIDGE: dùng lại MapPage/MapMarkers, không tạo bản đồ mới ---------- */
const AiMap = {
  _wait: 0,
  placesFromIds(ids) {
    const seen = {},
      out = [];
    (ids || []).forEach((id) => {
      const d = Store.dest(id);
      if (
        d &&
        !seen[d.id] &&
        d.coordinates &&
        typeof d.coordinates.lat === "number" &&
        MapPage.inBounds(d.coordinates.lng, d.coordinates.lat)
      ) {
        seen[d.id] = 1;
        out.push(d);
      }
    });
    return out;
  },
  whenReady(cb) {
    const token = ++this._wait,
      t0 = Date.now();
    const tick = () => {
      if (token !== this._wait) return;
      if (Router.current === "map" && MapPage.ready && MapPage.map) {
        MapPage.map.resize();
        requestAnimationFrame(() => {
          if (token === this._wait) cb();
        });
        return;
      }
      const err = $("#map-error");
      if (err && err.style.display === "grid") {
        Toast.show(
          "Bản đồ nền chưa tải được — không thể hiển thị lúc này.",
          "error",
        );
        return;
      }
      if (Date.now() - t0 > 25000) {
        Toast.show("Bản đồ chưa sẵn sàng. Vui lòng thử lại sau.", "error");
        return;
      }
      setTimeout(tick, 300);
    };
    tick();
  },
  showOne(id) {
    const d = Store.dest(id);
    if (!d || !d.coordinates || d.coordinates.lat == null) {
      Toast.show("Địa điểm chưa có tọa độ trong dữ liệu.", "error");
      return;
    }
    Assistant.close();
    MapPage.state.focus = d.id; // consumePending hiện có: flyTo + popup + highlight
    Router.go("map");
  },
  showMany(ids, label) {
    if (!window.maplibregl) {
      Toast.show("Thư viện bản đồ chưa tải được (CDN).", "error");
      return;
    }
    const places = this.placesFromIds(ids);
    if (!places.length) {
      Toast.show("Không có địa điểm hợp lệ trong dữ liệu website.", "error");
      return;
    }
    Assistant.close();
    MapPage.state.region = "all";
    MapPage.state.cat = "all";
    MapPage.state.query = "";
    MapPage.state.focus = null;
    MapPage.state.routeTarget = null;
    Router.go("map");
    this.whenReady(() => {
      MapPage.applyFilter();
      const b = places.reduce(
        (acc, d) => acc.extend([d.coordinates.lng, d.coordinates.lat]),
        new maplibregl.LngLatBounds(),
      );
      const mob = window.matchMedia("(max-width: 900px)").matches;
      MapPage._safeFitBounds(b, {
        padding: mob
          ? { top: 70, left: 30, right: 30, bottom: 260 }
          : { top: 70, left: 60, right: 90, bottom: 60 },
        duration: REDUCED ? 0 : 900,
        maxZoom: 12,
      });
      /* Highlight nhiều điểm bằng layer qn-halo CÓ SẴN — không tạo marker mới */
      if (
        places.length > 1 &&
        MapMarkers.ready &&
        MapPage.map.getLayer("qn-halo")
      )
        MapPage.map.setFilter("qn-halo", [
          "in",
          ["get", "id"],
          ["literal", places.map((d) => d.id)],
        ]);
      Toast.show(
        (label || "Đang hiển thị") +
          " " +
          places.length +
          " địa điểm trên bản đồ.",
        "success",
      );
    });
  },
  route(ids) {
    if (!window.maplibregl) {
      Toast.show("Thư viện bản đồ chưa tải được (CDN).", "error");
      return;
    }
    const places = this.placesFromIds(ids);
    if (places.length < 2) {
      Toast.show("Cần ít nhất 2 địa điểm có tọa độ để tính tuyến.", "info");
      return;
    }
    Assistant.close();
    MapPage.state.region = "all";
    MapPage.state.cat = "all";
    MapPage.state.query = "";
    Router.go("map");
    this.whenReady(() => {
      MapPage.applyFilter();
      MapDirections.openChain(
        places.map((d) => ({
          id: d.id,
          name: d.name,
          coords: [d.coordinates.lng, d.coordinates.lat],
        })),
      );
    });
  },
};
