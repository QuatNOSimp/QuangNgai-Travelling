"use strict";
/* ---------- STORE ---------- */
const Store = {
  data: null,
  dest(id) {
    return this.data.destinations.find((d) => d.id === id || d.slug === id);
  },
  prod(id) {
    return this.data.products.find((p) => p.id === id);
  },
  itin(id) {
    return this.data.itineraries.find((i) => i.id === id || i.slug === id);
  },
  region(id) {
    return this.data.regions.find((r) => r.id === id);
  },
  regionName(id) {
    const r = this.region(id);
    return r ? r.name : id;
  },
  cat(id) {
    return this.data.categories.find((c) => c.id === id);
  },
  catName(id) {
    const c = this.cat(id);
    return c ? c.name : id;
  },
  prodCatLabel(id) {
    const c = this.data.productCategories.find((x) => x.id === id);
    return c ? c.label : id;
  },
  source(id) {
    return (this.data.dataSources || []).find((s) => s.id === id);
  },
  img(d) {
    return d.images && d.images[0] ? d.images[0].url : CONFIG.FALLBACK_IMG;
  },
  featured() {
    return this.data.destinations.filter((d) => d.featured);
  },
  byRegion(r) {
    return this.data.destinations.filter((d) => d.region === r);
  },
  countByRegion(r) {
    return this.byRegion(r).length;
  },
  byCategory(c) {
    return this.data.destinations.filter((d) => d.categories.indexOf(c) >= 0);
  },
  getDestinationsByItinerary(id) {
    const it = this.itin(id);
    if (!it) return [];
    const seen = {};
    const out = [];
    it.days.forEach((day) =>
      day.activities.forEach((a) => {
        if (a.destinationId && !seen[a.destinationId]) {
          const d = this.dest(a.destinationId);
          if (d) {
            seen[d.id] = 1;
            out.push(d);
          }
        }
      }),
    );
    return out;
  },
  related(id, max) {
    const d = this.dest(id);
    if (!d) return [];
    return this.data.destinations
      .filter((x) => x.id !== d.id)
      .map((x) => {
        let s = 0;
        if (x.region === d.region) s += 3;
        x.categories.forEach((c) => {
          if (d.categories.indexOf(c) >= 0) s += 2;
        });
        x.tags.forEach((t) => {
          if (d.tags.indexOf(t) >= 0) s += 1;
        });
        return { x: x, s: s };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, max || 4)
      .map((o) => o.x);
  },
  searchDestinations(keyword) {
    const q = norm(keyword);
    if (!q) return this.data.destinations.slice();
    return this.data.destinations.filter((d) => {
      const hay = norm(
        [
          d.name,
          d.shortDescription,
          d.description,
          d.address.commune,
          d.address.localDescription,
          d.tags.join(" "),
          d.highlights.join(" "),
        ].join(" "),
      );
      return hay.indexOf(q) >= 0;
    });
  },
  filterDestinations(f) {
    let list = this.searchDestinations(f.query || "");
    if (f.region && f.region !== "all")
      list = list.filter((d) => d.region === f.region);
    if (f.categories && f.categories.length)
      list = list.filter((d) =>
        f.categories.some((c) => d.categories.indexOf(c) >= 0),
      );
    if (f.season && f.season !== "all") {
      const season = this.data.seasons.find((s) => s.id === f.season);
      const months = season ? season.months : [];
      list = list.filter((d) => {
        const m = d.bestTimeToVisit.months;
        if (!m || !m.length) return true; // quanh năm
        return m.some((x) => months.indexOf(x) >= 0);
      });
    }
    if (f.suitable && f.suitable.length)
      list = list.filter((d) =>
        f.suitable.every((s) => (d.suitableFor || []).indexOf(s) >= 0),
      );
    return list;
  },
  sortDestinations(items, type) {
    const arr = items.slice();
    const name = (a, b) => a.name.localeCompare(b.name, "vi");
    if (type === "name-asc") arr.sort(name);
    else if (type === "name-desc") arr.sort((a, b) => name(b, a));
    else if (type === "east")
      arr.sort((a, b) =>
        a.region === b.region ? name(a, b) : a.region === "east" ? -1 : 1,
      );
    else if (type === "west")
      arr.sort((a, b) =>
        a.region === b.region ? name(a, b) : a.region === "west" ? -1 : 1,
      );
    else
      arr.sort((a, b) =>
        b.featured === a.featured ? name(a, b) : b.featured ? 1 : -1,
      );
    return arr;
  },
};
