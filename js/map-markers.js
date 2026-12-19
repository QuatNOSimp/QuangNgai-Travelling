"use strict";
/* ---------- MAP: MARKERS / CLUSTER / POPUP ---------- */
const MapMarkers = {
  SRC: "qn-points",
  ready: false,
  popup: null,
  hoverId: null,
  CAT_ICON: {
    island: "\uf773",
    beach: "\uf5ca",
    mountain: "\uf6fc",
    waterfall: "\uf773",
    lake: "\uf043",
    historical: "\uf66f",
    cultural: "\uf630",
    spiritual: "\uf67f",
    ecotourism: "\uf06c",
    village: "\uf015",
    food: "\uf2e7",
  },
  valid(d) {
    const c = d.coordinates;
    return !!(
      d.id &&
      c &&
      typeof c.lat === "number" &&
      typeof c.lng === "number" &&
      isFinite(c.lat) &&
      isFinite(c.lng) &&
      (d.region === "east" || d.region === "west") &&
      MapPage.inBounds(c.lng, c.lat)
    );
  },
  all() {
    return Store.data.destinations.filter((d) => this.valid(d));
  },
  geojson(list) {
    return {
      type: "FeatureCollection",
      features: list.map((d) => ({
        type: "Feature",
        properties: {
          id: d.id,
          name: d.name,
          region: d.region,
          cat: this.CAT_ICON[d.category]
            ? d.category
            : d.categories.find((c) => this.CAT_ICON[c]) || "ecotourism",
        },
        geometry: {
          type: "Point",
          coordinates: [d.coordinates.lng, d.coordinates.lat],
        },
      })),
    };
  },
  async addIcons(map) {
    if (!document.fonts || !document.fonts.load) return false;
    try {
      await document.fonts.load('900 24px "Font Awesome 6 Free"');
    } catch (e) {
      return false;
    }
    if (!document.fonts.check('900 15px "Font Awesome 6 Free"')) return false;
    const colors = { east: "#438d83", west: "#bd7954" };
    let ok = true;
    Object.keys(this.CAT_ICON).forEach((cat) => {
      ["east", "west"].forEach((region) => {
        const id = "qn-pin-" + region + "-" + cat;
        if (map.hasImage(id)) return;
        const cv = document.createElement("canvas");
        cv.width = 84;
        cv.height = 100;
        const g = cv.getContext("2d");
        g.scale(2, 2);
        g.beginPath();
        g.moveTo(21, 48);
        g.quadraticCurveTo(5, 32, 4, 20);
        g.arc(21, 19, 17, Math.PI, 0, false);
        g.quadraticCurveTo(37, 32, 21, 48);
        g.closePath();
        g.fillStyle = colors[region];
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = "#fff";
        g.stroke();
        g.fillStyle = "#fff";
        g.font = '900 15px "Font Awesome 6 Free"';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(this.CAT_ICON[cat], 21, 19);
        try {
          map.addImage(id, g.getImageData(0, 0, 84, 100), { pixelRatio: 2 });
        } catch (e) {
          ok = false;
        }
      });
    });
    return ok;
  },
  styleFont(map) {
    const layers = (map.getStyle() || {}).layers || [];
    for (let i = 0; i < layers.length; i++) {
      const f = layers[i].layout && layers[i].layout["text-font"];
      if (Array.isArray(f) && f.length && typeof f[0] === "string") return f;
    }
    return ["Noto Sans Regular"];
  },
  async setup(map) {
    this.popup = null;
    this.hoverId = null;

    const iconsOk = await this.addIcons(map);
    const NONE = "__none__";
    this.NONE = NONE;

    const regionColor = [
      "match",
      ["coalesce", ["get", "region"], ""],
      "east",
      "#438d83",
      "west",
      "#bd7954",
      "#5c6f69",
    ];
    // Assertion có fallback → không bao giờ ném lỗi khi thiếu point_count
    const count = ["number", ["get", "point_count"], 0];

    map.addSource(this.SRC, {
      type: "geojson",
      data: this.geojson([]),
      cluster: true,
      clusterRadius: 46,
      clusterMaxZoom: 13,
    });

    map.addLayer({
      id: "qn-hover",
      type: "circle",
      source: this.SRC,
      filter: ["==", ["get", "id"], NONE],
      paint: {
        "circle-radius": 15,
        "circle-color": regionColor,
        "circle-opacity": 0.22,
      },
    });

    map.addLayer({
      id: "qn-halo",
      type: "circle",
      source: this.SRC,
      filter: ["==", ["get", "id"], NONE],
      paint: {
        "circle-radius": 19,
        "circle-color": regionColor,
        "circle-opacity": 0.3,
      },
    });

    map.addLayer({
      id: "qn-dot",
      type: "circle",
      source: this.SRC,
      filter: ["!", ["has", "point_count"]],
      layout: { visibility: iconsOk ? "none" : "visible" },
      paint: {
        "circle-radius": 8,
        "circle-color": regionColor,
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#fff",
      },
    });

    map.addLayer({
      id: "qn-clusters",
      type: "circle",
      source: this.SRC,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": ["step", count, "#438d83", 5, "#2f6d64", 10, "#173f37"],
        "circle-radius": ["step", count, 16, 5, 20, 10, 24],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff",
      },
    });

    map.addLayer({
      id: "qn-count",
      type: "symbol",
      source: this.SRC,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["coalesce", ["get", "point_count_abbreviated"], ""],
        "text-font": this.styleFont(map),
        "text-size": 12,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: { "text-color": "#fff" },
    });

    if (iconsOk) {
      map.addLayer({
        id: "qn-pins",
        type: "symbol",
        source: this.SRC,
        filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": [
            "concat",
            "qn-pin-",
            ["coalesce", ["get", "region"], "east"],
            "-",
            ["coalesce", ["get", "cat"], "ecotourism"],
          ],
          "icon-size": 0.78,
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    }

    this.bind(map);
    this.ready = true;
  },
  bind(map) {
    const NONE = this.NONE || "__none__";
    const pointLayers = ["qn-pins", "qn-dot"];
    map.on("click", "qn-clusters", (e) => {
      const f = map.queryRenderedFeatures(e.point, {
        layers: ["qn-clusters"],
      })[0];
      if (!f) return;
      map
        .getSource(this.SRC)
        .getClusterExpansionZoom(f.properties.cluster_id, (err, z) => {
          if (!err)
            map.easeTo({
              center: f.geometry.coordinates,
              zoom: z,
              duration: REDUCED ? 0 : 600,
            });
        });
    });
    pointLayers.forEach((layer) => {
      map.on("click", layer, (e) => {
        const f = e.features && e.features[0];
        if (f) MapPage.focus(f.properties.id, true);
      });
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mousemove", layer, (e) => {
        const id = e.features && e.features[0] && e.features[0].properties.id;
        if (id && id !== this.hoverId) {
          this.hoverId = id;
          map.setFilter("qn-hover", ["==", ["get", "id"], id]);
        }
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
        this.hoverId = null;
        map.setFilter("qn-hover", ["==", ["get", "id"], NONE]);
      });
    });
    map.on("mouseenter", "qn-clusters", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "qn-clusters", () => {
      map.getCanvas().style.cursor = "";
    });
  },
  update(map, list) {
    if (!this.ready) return;
    const NONE = this.NONE || "__none__";
    map.getSource(this.SRC).setData(this.geojson(list));
    map.setFilter("qn-hover", ["==", ["get", "id"], NONE]);
    if (
      MapPage.state.selectedId &&
      !list.some((d) => d.id === MapPage.state.selectedId)
    )
      MapPage.clearSelection();
  },
  deselect() {
    const map = MapPage.map;
    if (!map || !this.ready) return;
    map.setFilter("qn-halo", ["==", ["get", "id"], this.NONE || "__none__"]);
    if (map.getLayer("qn-pins"))
      map.setLayoutProperty("qn-pins", "icon-size", 0.78);
    this.closePopup();
  },
  select(id) {
    const map = MapPage.map,
      d = Store.dest(id);
    if (!map || !this.ready || !d) return;
    map.setFilter("qn-halo", ["==", ["get", "id"], id]);
    if (map.getLayer("qn-pins"))
      map.setLayoutProperty("qn-pins", "icon-size", [
        "case",
        ["==", ["get", "id"], id],
        0.95,
        0.78,
      ]);
    this.showPopup(d);
  },
  showPopup(d) {
    this.closePopup();
    const cats = (d.categories || [])
      .slice(0, 2)
      .map((c) => Store.catName(c))
      .join(" · ");
    const dist = MapLocator.hasFix() ? MapLocator.distanceTo(d) : null;
    this.popup = new maplibregl.Popup({ maxWidth: "300px", offset: 42 })
      .setLngLat([d.coordinates.lng, d.coordinates.lat])
      .setHTML(
        '<div class="map-pop"><img src="' +
          esc(Store.img(d)) +
          '" alt="' +
          esc(d.name) +
          '" loading="lazy">' +
          '<div class="map-pop-body"><span class="map-pop-cat">' +
          esc(cats) +
          "</span>" +
          "<h3>" +
          esc(d.name) +
          "</h3>" +
          '<span class="map-pop-dist" title="Khoảng cách ước tính theo đường thẳng"' +
          (dist == null ? " hidden" : "") +
          ">" +
          (dist != null
            ? '<i class="fa-solid fa-location-arrow"></i> Cách bạn ~' +
              MapLocator.fmtDist(dist) +
              " <em>· đường thẳng</em>"
            : "") +
          "</span>" +
          "<p>" +
          esc(d.shortDescription) +
          "</p>" +
          '<div class="map-pop-actions">' +
          '<button type="button" class="btn btn-dark btn-sm" data-action="open-destination" data-id="' +
          esc(d.id) +
          '">Chi tiết</button>' +
          '<button type="button" class="btn btn-line btn-sm" data-action="map-directions" data-id="' +
          esc(d.id) +
          '"><i class="fa-solid fa-diamond-turn-right"></i> Chỉ đường</button>' +
          "</div></div></div>",
      )
      .addTo(MapPage.map);
    this.popup.on("close", () => {
      if (MapPage.state.selectedId === d.id) MapPage.clearSelection();
    });
  },
  closePopup() {
    const p = this.popup;
    this.popup = null;
    if (p) p.remove();
  },
};
