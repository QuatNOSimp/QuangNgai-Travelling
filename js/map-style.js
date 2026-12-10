"use strict";
/* ---------- MAP: STYLE GUARD (chuẩn hoá expression, chặn lỗi null) ---------- */
const StyleGuard = {
  OPS: new Set([
    "let",
    "var",
    "literal",
    "array",
    "boolean",
    "collator",
    "format",
    "image",
    "number",
    "number-format",
    "object",
    "string",
    "to-boolean",
    "to-color",
    "to-number",
    "to-string",
    "typeof",
    "case",
    "coalesce",
    "match",
    "interpolate",
    "interpolate-hcl",
    "interpolate-lab",
    "step",
    "at",
    "get",
    "has",
    "in",
    "index-of",
    "length",
    "slice",
    "!",
    "!=",
    "<",
    "<=",
    "==",
    ">",
    ">=",
    "all",
    "any",
    "within",
    "intersects",
    "^",
    "%",
    "*",
    "+",
    "-",
    "/",
    "abs",
    "acos",
    "asin",
    "atan",
    "ceil",
    "cos",
    "distance",
    "e",
    "floor",
    "ln",
    "ln2",
    "log10",
    "log2",
    "max",
    "min",
    "pi",
    "round",
    "sin",
    "sqrt",
    "tan",
    "accumulated",
    "geometry-type",
    "id",
    "line-progress",
    "properties",
    "zoom",
    "heatmap-density",
    "concat",
    "downcase",
    "is-supported-script",
    "resolved-locale",
    "upcase",
    "rgb",
    "rgba",
    "config",
  ]),

  // Toán tử ép mọi đối số về number
  NUM_OPS: new Set([
    "+",
    "-",
    "*",
    "/",
    "%",
    "^",
    "abs",
    "acos",
    "asin",
    "atan",
    "ceil",
    "cos",
    "floor",
    "ln",
    "log10",
    "log2",
    "max",
    "min",
    "round",
    "sin",
    "sqrt",
    "tan",
    "rgb",
    "rgba",
    "number-format",
  ]),

  // Thuộc tính layout/paint có kiểu number
  NUM_PROPS: new Set([
    "fill-sort-key",
    "circle-sort-key",
    "line-sort-key",
    "symbol-sort-key",
    "icon-size",
    "icon-rotate",
    "icon-padding",
    "text-size",
    "text-max-width",
    "text-line-height",
    "text-letter-spacing",
    "text-max-angle",
    "text-rotate",
    "text-padding",
    "symbol-spacing",
    "symbol-z-offset",
    "line-width",
    "line-gap-width",
    "line-offset",
    "line-blur",
    "circle-radius",
    "circle-blur",
    "circle-stroke-width",
    "fill-extrusion-height",
    "fill-extrusion-base",
    "fill-extrusion-edge-radius",
    "heatmap-radius",
    "heatmap-weight",
    "heatmap-intensity",
    "raster-brightness-min",
    "raster-brightness-max",
    "raster-saturation",
    "raster-contrast",
    "raster-hue-rotate",
    "hillshade-illumination-direction",
    "hillshade-exaggeration",
    "background-opacity",
    "fill-opacity",
    "line-opacity",
    "circle-opacity",
    "circle-stroke-opacity",
    "icon-opacity",
    "text-opacity",
    "icon-halo-width",
    "icon-halo-blur",
    "text-halo-width",
    "text-halo-blur",
    "fill-extrusion-opacity",
    "heatmap-opacity",
    "raster-opacity",
  ]),

  patched: 0,
  _cache: null,

  _expr(v) {
    return Array.isArray(v) && typeof v[0] === "string" && this.OPS.has(v[0]);
  },

  _rebuild(op, args, src) {
    const out = [op].concat(args);
    if (out.length === src.length && out.every((v, i) => v === src[i]))
      return src;
    return out;
  },

  /* num = true nghĩa là ngữ cảnh đang bắt buộc kiểu number */
  guard(expr, num) {
    if (!this._expr(expr)) return expr;
    const op = expr[0];

    if (op === "literal") return expr;

    if (op === "get" || op === "var") return num ? ["coalesce", expr, 0] : expr;

    if (op === "number" || op === "to-number") {
      const args = expr.slice(1).map((a) => this.guard(a, false));
      if (typeof args[args.length - 1] !== "number") args.push(0);
      return this._rebuild(op, args, expr);
    }

    if (op === "coalesce") {
      const args = expr.slice(1).map((a) => this.guard(a, false));
      if (num && typeof args[args.length - 1] !== "number") args.push(0);
      return this._rebuild(op, args, expr);
    }

    if (op === "step") {
      const args = [this.guard(expr[1], true)];
      for (let i = 2; i < expr.length; i++)
        args.push(i % 2 === 0 ? this.guard(expr[i], num) : expr[i]);
      return this._rebuild(op, args, expr);
    }

    if (
      op === "interpolate" ||
      op === "interpolate-hcl" ||
      op === "interpolate-lab"
    ) {
      const args = [expr[1], this.guard(expr[2], true)];
      for (let i = 3; i < expr.length; i++)
        args.push(i % 2 === 1 ? expr[i] : this.guard(expr[i], num));
      return this._rebuild(op, args, expr);
    }

    if (op === "match") {
      let numeric = false;
      for (let i = 2; i < expr.length - 1; i += 2) {
        const l = expr[i];
        if (
          typeof l === "number" ||
          (Array.isArray(l) && l.some((x) => typeof x === "number"))
        )
          numeric = true;
      }
      const args = [this.guard(expr[1], numeric)];
      for (let i = 2; i < expr.length; i++) {
        const isLabel = i % 2 === 0 && i < expr.length - 1;
        args.push(isLabel ? expr[i] : this.guard(expr[i], num));
      }
      return this._rebuild(op, args, expr);
    }

    if (op === "case") {
      const args = [];
      for (let i = 1; i < expr.length; i++)
        args.push(this.guard(expr[i], i === expr.length - 1 ? num : false));
      return this._rebuild(op, args, expr);
    }

    if (op === "let") {
      const args = [];
      for (let i = 1; i < expr.length - 1; i += 2)
        args.push(expr[i], expr[i + 1]);
      args.push(this.guard(expr[expr.length - 1], num));
      return this._rebuild(op, args, expr);
    }

    if (op === "at")
      return this._rebuild(op, [this.guard(expr[1], true), expr[2]], expr);

    if (op === "<" || op === "<=" || op === ">" || op === ">=")
      return this._rebuild(
        op,
        [
          this.guard(expr[1], typeof expr[2] === "number"),
          this.guard(expr[2], typeof expr[1] === "number"),
        ],
        expr,
      );

    if (this.NUM_OPS.has(op))
      return this._rebuild(
        op,
        expr.slice(1).map((a) => this.guard(a, true)),
        expr,
      );

    return this._rebuild(
      op,
      expr.slice(1).map((a) => this.guard(a, false)),
      expr,
    );
  },

  sanitize(style) {
    if (!style || !Array.isArray(style.layers)) return style;
    let n = 0;
    style.layers.forEach((layer) => {
      ["layout", "paint"].forEach((bucket) => {
        const props = layer[bucket];
        if (!props) return;
        Object.keys(props).forEach((key) => {
          const val = props[key];
          if (!Array.isArray(val)) return;
          const next = this.guard(val, this.NUM_PROPS.has(key));
          if (next !== val) {
            props[key] = next;
            n++;
          }
        });
      });
      if (Array.isArray(layer.filter)) {
        const f = this.guard(layer.filter, false);
        if (f !== layer.filter) {
          layer.filter = f;
          n++;
        }
      }
    });
    this.patched = n;
    return style;
  },

  /* Đưa sprite/glyphs/tiles về URL tuyệt đối vì style được nạp dạng object */
  absolutize(style, base) {
    const abs = (u) => {
      if (typeof u !== "string" || /^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
      try {
        return new URL(u, base).href;
      } catch (e) {
        return u;
      }
    };
    if (typeof style.glyphs === "string") style.glyphs = abs(style.glyphs);
    if (typeof style.sprite === "string") style.sprite = abs(style.sprite);
    else if (Array.isArray(style.sprite))
      style.sprite = style.sprite.map((s) =>
        typeof s === "string"
          ? abs(s)
          : Object.assign({}, s, { url: abs(s.url) }),
      );
    Object.keys(style.sources || {}).forEach((k) => {
      const s = style.sources[k];
      if (!s) return;
      if (typeof s.url === "string") s.url = abs(s.url);
      if (Array.isArray(s.tiles)) s.tiles = s.tiles.map(abs);
    });
    return style;
  },

  async load(url) {
    if (this._cache && this._cache.url === url)
      return JSON.parse(this._cache.json);
    try {
      const res = await fetch(url, { mode: "cors", credentials: "omit" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const style = this.sanitize(this.absolutize(await res.json(), url));
      this._cache = { url: url, json: JSON.stringify(style) };
      return JSON.parse(this._cache.json);
    } catch (err) {
      // Không tiền xử lý được thì vẫn chạy bản đồ với URL gốc
      console.warn("[map] Không tiền xử lý được style nền, dùng URL gốc:", err);
      return url;
    }
  },

  isExpressionError(err) {
    const m = String((err && err.message) || err || "");
    return /to be of type|Cannot compare|Could not parse|Expected arguments/i.test(
      m,
    );
  },
};
