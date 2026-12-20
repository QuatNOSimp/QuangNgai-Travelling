"use strict";
/* ---------- ASSISTANT UI ---------- */
const Assistant = {
  built: false,
  isOpen: false,
  busy: false,
  _conv: 0,
  _typing: null,
  _restored: false,
  CHIPS: [
    ["fa-compass", "Tôi nên đi đâu ở Quảng Ngãi?"],
    ["fa-leaf", "Gợi ý địa điểm du lịch thiên nhiên"],
    ["fa-route", "Hãy lập lịch trình du lịch 2 ngày"],
    ["fa-people-roof", "Địa điểm nào phù hợp để đi cùng gia đình?"],
    ["fa-utensils", "Gợi ý những đặc sản nổi tiếng"],
    ["fa-water", "Tôi muốn khám phá khu vực phía Đông"],
    ["fa-mountain-sun", "Tôi muốn khám phá khu vực phía Tây"],
  ],
  init() {
    if (this.built) return;
    this.build();
    this.syncRoute();
    window.addEventListener("hashchange", () => this.syncRoute());
    AiGuard.refreshStatus();
  },
  syncRoute() {
    const base = (location.hash || "").replace(/^#\/?/, "").split("/")[0];
    document.body.dataset.route =
      [
        "home",
        "explore",
        "map",
        "itineraries",
        "shop",
        "about",
        "destination",
        "itinerary",
        "account",
      ].indexOf(base) >= 0
        ? base
        : "home";
  },
  build() {
    this.built = true;
    const root = document.createElement("div");
    root.id = "ai-root";
    root.innerHTML =
      '<button type="button" id="ai-fab" class="ai-fab" data-ai="toggle" aria-expanded="false" aria-label="Mở Thổ Địa Biết Tuốt (trợ lý du lịch)">' +
      '<span class="ai-fab-ring"></span><img src="images/thodia-avatar.svg" alt="" width="46" height="46" decoding="async"><span class="ai-fab-tip">Thổ Địa Biết Tuốt</span></button>' +
      '<div id="ai-scrim" class="ai-scrim" data-ai="close"></div>' +
      '<section id="ai-panel" class="ai-panel" role="dialog" aria-label="Thổ Địa Biết Tuốt - trợ lý du lịch Quảng Ngãi" aria-hidden="true">' +
      '<header class="ai-head" data-ai="head">' +
      '<span class="ai-ava"><img src="images/thodia-avatar.svg" alt="" width="38" height="38" decoding="async"></span>' +
      '<div class="ai-head-txt"><strong class="notranslate">Thổ Địa Biết Tuốt</strong>' +
      '<span class="ai-status" id="ai-status"><i class="ai-dot"></i><em id="ai-status-text">Sẵn sàng</em></span></div>' +
      '<div class="ai-head-actions">' +
      '<button type="button" data-ai="min" id="ai-min-btn" aria-label="Thu nhỏ"><i class="fa-solid fa-minus"></i></button>' +
      '<button type="button" data-ai="new" aria-label="Bắt đầu hội thoại mới" title="Hội thoại mới"><i class="fa-solid fa-rotate-left"></i></button>' +
      '<button type="button" data-ai="close" aria-label="Đóng Thổ Địa Biết Tuốt"><i class="fa-solid fa-xmark"></i></button>' +
      "</div></header>" +
      '<div class="ai-body" id="ai-body" role="log" aria-live="polite"></div>' +
      '<div class="ai-chips" id="ai-chips"></div>' +
      '<form class="ai-composer" id="ai-composer">' +
      '<textarea id="ai-input" rows="1" maxlength="' +
      GEMINI_CONFIG.MAX_INPUT_CHARS +
      '" placeholder="Hỏi về địa điểm, lịch trình, đặc sản…" aria-label="Nội dung câu hỏi"></textarea>' +
      '<button type="submit" id="ai-send" aria-label="Gửi câu hỏi"><i class="fa-solid fa-paper-plane"></i></button>' +
      "</form>" +
      '<p class="ai-foot">Enter gửi · Shift+Enter xuống dòng · AI dựa trên dữ liệu website (đang kiểm chứng), có thể thiếu sót - hãy đối chiếu trang chi tiết.</p>' +
      "</section>";
    document.body.appendChild(root);
    $("#ai-chips").innerHTML = this.CHIPS.map(
      (c) =>
        '<button type="button" class="ai-chip" data-ai="chip" data-q="' +
        esc(c[1]) +
        '"><i class="fa-solid ' +
        c[0] +
        '"></i>' +
        esc(c[1]) +
        "</button>",
    ).join("");
    this.bind(root);
  },
  bind(root) {
    root.addEventListener("click", (e) => {
      /* Nút điều hướng dùng lại data-action hiện có → đóng panel rồi để Events xử lý tiếp */
      if (
        e.target.closest(
          '[data-action="view-on-map"],[data-action="open-destination"],[data-action="goto"]',
        )
      )
        this.close();
      const t = e.target.closest("[data-ai]");
      if (!t) return;
      const a = t.dataset.ai;
      if (a === "toggle") this.isOpen ? this.close() : this.open();
      else if (a === "close") this.close();
      else if (a === "min") this.toggleMin();
      else if (a === "head") {
        if ($("#ai-panel").classList.contains("ai-min")) this.toggleMin();
      } else if (a === "new") this.newConv();
      else if (a === "chip") {
        if (this.busy)
          this.notice("Thổ Địa đang trả lời, vui lòng đợi giây lát.");
        else this.send(t.dataset.q);
      } else if (a === "retry") {
        const card = t.closest(".ai-msg--err");
        if (card) card.remove();
        this.send(t.dataset.q || "");
      } else if (a === "place-map") AiMap.showOne(t.dataset.id);
      else if (a === "it-map")
        AiMap.showMany(
          String(t.dataset.ids || "").split(","),
          "Lịch trình AI:",
        );
      else if (a === "it-route")
        AiMap.route(String(t.dataset.ids || "").split(","));
      else if (a === "copy") this.copyMsg(t);
      else if (a === "like" || a === "dislike") this.rate(t);
      else if (a === "regen") this.regen(t);
    });
    $("#ai-panel").addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this.close();
      }
    });
    $("#ai-composer").addEventListener("submit", (e) => {
      e.preventDefault();
      this.send($("#ai-input").value);
    });
    const input = $("#ai-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.send(input.value);
      }
    });
    input.addEventListener("input", () => this.autoGrow());
    const body = $("#ai-body");
    body.addEventListener(
      "scroll",
      () => {
        this._stick =
          body.scrollHeight - body.scrollTop - body.clientHeight < 80;
      },
      { passive: true },
    );
  },
  autoGrow() {
    const i = $("#ai-input");
    if (!i) return;
    i.style.height = "auto";
    i.style.height = Math.min(i.scrollHeight, 120) + "px";
  },
  open() {
    if (!this.built) this.init();
    if (!this._restored) {
      this._restored = true;
      if (AiSession.restore())
        AiSession.messages.forEach((m) =>
          m.kind === "user" ? this.appendUser(m.text, m.ts) : this.appendAi(m),
        );
      else this.welcome();
    }
    this.isOpen = true;
    document.body.classList.add("ai-open");
    const p = $("#ai-panel");
    p.classList.add("open");
    p.classList.remove("ai-min");
    p.setAttribute("aria-hidden", "false");
    $("#ai-fab").setAttribute("aria-expanded", "true");
    if (Router.current === "map") {
      const s = $("#map-shell");
      if (s) s.classList.remove("sheet-open");
    }
    setTimeout(() => {
      const i = $("#ai-input");
      if (i) i.focus({ preventScroll: true });
    }, 360);
    this.scrollBottom();
    Translator.scheduleRefresh();
  },
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.body.classList.remove("ai-open");
    const p = $("#ai-panel");
    p.classList.remove("open");
    p.setAttribute("aria-hidden", "true");
    $("#ai-fab").setAttribute("aria-expanded", "false");
  },
  toggleMin() {
    const p = $("#ai-panel");
    const min = p.classList.toggle("ai-min");
    $("#ai-min-btn").innerHTML =
      '<i class="fa-solid ' + (min ? "fa-chevron-up" : "fa-minus") + '"></i>';
    $("#ai-min-btn").setAttribute("aria-label", min ? "Mở rộng" : "Thu nhỏ");
    if (!min) this.scrollBottom();
  },
  newConv() {
    AiApi.abort();
    this._conv++;
    this.busy = false;
    this.typing(false);
    AiSession.reset();
    $("#ai-body").innerHTML = "";
    this.welcome();
    this.syncSend();
    AiGuard.refreshStatus();
    Toast.show("Đã bắt đầu hội thoại mới.", "info");
  },
  setStatus(kind, text) {
    const s = $("#ai-status");
    if (!s) return;
    s.className = "ai-status" + (kind === "ok" ? "" : " " + kind);
    $("#ai-status-text").textContent = text;
  },
  syncSend() {
    const b = $("#ai-send");
    if (b) b.disabled = this.busy;
    const body = $("#ai-body");
    if (body) body.setAttribute("aria-busy", this.busy ? "true" : "false");
  },
  notice(msg) {
    const body = $("#ai-body");
    const el = document.createElement("div");
    el.className = "ai-note-line";
    el.textContent = msg;
    body.appendChild(el);
    this.scrollBottom();
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 6000);
  },
  welcome() {
    const msg = {
      role: "ai",
      kind: "ai",
      ts: Date.now(),
      text: "I say yo! Tôi là Thổ Địa Biết Tuốt - người kiểm lâm già đã thuộc từng nẻo đường Quảng Ngãi, từ Lý Sơn nắng gió đến Măng Đen mây phủ.\nTôi có thể giúp bạn:\n- Tư vấn địa điểm theo sở thích (biển đảo, núi rừng, văn hóa…)\n- Lập lịch trình 1–4 ngày và hiển thị trên bản đồ, tính tuyến bằng ORS\n- Giới thiệu đặc sản, lễ hội, văn hóa hai miền Đông–Tây\nThông tin dựa trên dữ liệu website đang kiểm chứng; mục chưa xác minh sẽ được ghi rõ. Bạn muốn bắt đầu từ đâu?",
      payload: null,
      meta: {},
    };
    this.appendAi(msg);
    if (!GEMINI_CONFIG.ENABLED) {
      const w = document.createElement("div");
      w.className = "ai-note-line";
      w.textContent =
        "⚠ Trợ lý chưa được bật trên máy chủ (thiếu GEMINI_API_KEY trong biến môi trường Vercel) - Thổ Địa chưa thể trả lời.";
      $("#ai-body").appendChild(w);
    }
  },
  scrollBottom(force) {
    const b = $("#ai-body");
    if (!b) return;
    if (force) this._stick = true;
    if (this._stick === false) return;
    b.scrollTo({
      top: b.scrollHeight,
      behavior: REDUCED ? "auto" : "smooth",
    });
  },
  /* ----- render an toàn: mọi nội dung AI qua textContent ----- */
  fmtText(el, text) {
    let list = null;
    String(text || "")
      .split(/\r?\n/)
      .forEach((ln) => {
        const s = ln.trim();
        if (!s) {
          list = null;
          return;
        }
        if (/^[-•*]\s+/.test(s)) {
          if (!list) {
            list = document.createElement("ul");
            list.className = "ai-ul";
            el.appendChild(list);
          }
          const li = document.createElement("li");
          this.inline(li, s.replace(/^[-•*]\s+/, ""));
          list.appendChild(li);
          return;
        }
        list = null;
        if (/^#{1,3}\s+/.test(s)) {
          const h = document.createElement("h4");
          h.className = "ai-h";
          this.inline(h, s.replace(/^#{1,3}\s+/, ""));
          el.appendChild(h);
          return;
        }
        const p = document.createElement("p");
        this.inline(p, s);
        el.appendChild(p);
      });
  },
  inline(el, s) {
    String(s)
      .split(/\*\*(.+?)\*\*/g)
      .forEach((seg, i) => {
        if (!seg) return;
        if (i % 2) {
          const b = document.createElement("strong");
          b.textContent = seg;
          el.appendChild(b);
        } else el.appendChild(document.createTextNode(seg));
      });
  },
  appendUser(text, ts) {
    const row = document.createElement("div");
    row.className = "ai-msg ai-msg--user";
    const bub = document.createElement("div");
    bub.className = "ai-bubble";
    bub.textContent = text;
    row.appendChild(bub);
    this.hideRegen();
    $("#ai-body").appendChild(row);
    this.scrollBottom(true);
  },
  appendAi(m) {
    const row = document.createElement("div");
    row.className = "ai-msg ai-msg--ai";
    row.innerHTML =
      '<span class="ai-mini-ava"><img src="images/thodia-avatar.svg" alt="" width="26" height="26" decoding="async"></span>';
    const bub = document.createElement("div");
    bub.className = "ai-bubble-ai";
    const txt = document.createElement("div");
    txt.className = "ai-text";
    this.fmtText(txt, m.text || (m.payload && m.payload.message) || "");
    bub.appendChild(txt);
    const r = m.payload;
    if (r) {
      if (r.places && r.places.length) {
        const wrap = document.createElement("div");
        wrap.className = "ai-cards";
        r.places.forEach((p) => {
          const d = Store.dest(p.id);
          if (d) wrap.appendChild(this.placeCard(d, p.reason));
        });
        bub.appendChild(wrap);
      }
      if (r.products && r.products.length) {
        const wrap = document.createElement("div");
        wrap.className = "ai-cards";
        r.products.forEach((p) => {
          const pr = Store.prod(p.id);
          if (pr) wrap.appendChild(this.productCard(pr, p.reason));
        });
        bub.appendChild(wrap);
      }
      if (r.itinerary) bub.appendChild(this.itineraryCard(r.itinerary));
      if (r.truncated || r.partial || r.dropped) {
        const f = document.createElement("div");
        f.className = "ai-flag";
        f.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
        const s = document.createElement("span");
        s.textContent =
          (r.truncated || r.partial
            ? "Kết quả bị cắt một phần do giới hạn độ dài. "
            : "") +
          (r.dropped
            ? "Đã loại " + r.dropped + " mục không có trong dữ liệu website."
            : "");
        f.appendChild(s);
        bub.appendChild(f);
      }
    }
    if (m.payload) bub.appendChild(this.toolsBar());
    const meta = document.createElement("div");
    meta.className = "ai-meta";
    const time = new Date(m.ts || Date.now());
    const parts = [
      String(time.getHours()).padStart(2, "0") +
        ":" +
        String(time.getMinutes()).padStart(2, "0"),
    ];
    if (m.meta && m.meta.cached) parts.push("từ bộ nhớ phiên");
    else if (m.meta && m.meta.tokens)
      parts.push("~" + m.meta.tokens + " token");
    meta.textContent = parts.join(" · ");
    bub.appendChild(meta);
    row.appendChild(bub);
    $("#ai-body").appendChild(row);
    this.scrollBottom();
    Translator.scheduleRefresh();
  },
  /* ----- Thanh công cụ dưới câu trả lời (chỉ UI) ----- */
  toolsBar() {
    this.hideRegen(); // chỉ câu trả lời cuối cùng được tạo lại
    const bar = document.createElement("div");
    bar.className = "ai-tools";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Thao tác với câu trả lời");
    [
      ["copy", "fa-regular fa-copy", "Sao chép"],
      ["like", "fa-regular fa-thumbs-up", "Hữu ích"],
      ["dislike", "fa-regular fa-thumbs-down", "Chưa hữu ích"],
      ["regen", "fa-solid fa-arrows-rotate", "Tạo lại"],
    ].forEach((d) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ai-tool";
      b.dataset.ai = d[0];
      b.dataset.tip = d[2];
      b.setAttribute("aria-label", d[2]);
      if (d[0] === "like" || d[0] === "dislike")
        b.setAttribute("aria-pressed", "false");
      b.innerHTML = '<i class="' + d[1] + '"></i>';
      bar.appendChild(b);
    });
    return bar;
  },
  hideRegen() {
    $$('#ai-body .ai-tool[data-ai="regen"]').forEach((b) => (b.hidden = true));
  },
  plainText(bub) {
    const out = [];
    const txt = $(".ai-text", bub);
    if (txt)
      Array.from(txt.children).forEach((n) => {
        if (n.tagName === "UL")
          out.push(
            Array.from(n.children)
              .map((li) => "- " + li.textContent.trim())
              .join("\n"),
          );
        else out.push(n.textContent.trim());
      });
    const places = $$(".ai-place h5", bub).map(
      (h) => "- " + h.textContent.trim(),
    );
    if (places.length) out.push(places.join("\n"));
    const it = $(".ai-itin", bub);
    if (it) {
      const lines = [];
      const title = $(".ai-itin-head h5", it);
      if (title) lines.push(title.textContent.trim());
      $$(".ai-day", it).forEach((day) => {
        const h = $(".ai-day-head", day);
        if (h) lines.push(h.textContent.trim());
        $$(".ai-act", day).forEach((a) => {
          const per = $(".ai-period", a);
          const p = $(".ai-act-body > p", a);
          if (p)
            lines.push(
              "  " +
                (per ? per.textContent.trim() + ": " : "") +
                p.textContent.trim(),
            );
        });
      });
      out.push(lines.join("\n"));
    }
    return out.filter(Boolean).join("\n\n");
  },
  async copyMsg(btn) {
    const bub = btn.closest(".ai-bubble-ai");
    const text = bub ? this.plainText(bub) : "";
    if (!text) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      /* dự phòng cho ngữ cảnh không an toàn (http) hoặc bị chặn quyền */
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch (e2) {}
      ta.remove();
      btn.focus({ preventScroll: true });
    }
    if (!ok) {
      Toast.show(
        "Không sao chép được. Bạn hãy bôi đen và sao chép thủ công.",
        "error",
      );
      return;
    }
    const icon = btn.querySelector("i");
    clearTimeout(btn._t);
    icon.className = "fa-solid fa-check";
    btn.classList.add("is-done");
    btn.dataset.tip = "Đã sao chép";
    btn.setAttribute("aria-label", "Đã sao chép");
    btn._t = setTimeout(() => {
      icon.className = "fa-regular fa-copy";
      btn.classList.remove("is-done");
      btn.dataset.tip = "Sao chép";
      btn.setAttribute("aria-label", "Sao chép");
    }, 1800);
  },
  rate(btn) {
    const bar = btn.closest(".ai-tools");
    if (!bar) return;
    const on = btn.getAttribute("aria-pressed") !== "true";
    $$('[data-ai="like"],[data-ai="dislike"]', bar).forEach((b) => {
      const pressed = b === btn && on;
      b.setAttribute("aria-pressed", pressed ? "true" : "false");
      b.querySelector("i").className =
        (pressed ? "fa-solid " : "fa-regular ") +
        (b.dataset.ai === "like" ? "fa-thumbs-up" : "fa-thumbs-down");
    });
  },
  regen(btn) {
    if (this.busy) {
      this.notice("Thổ Địa đang trả lời, vui lòng đợi giây lát.");
      return;
    }
    const msgs = AiSession.messages;
    const last = msgs[msgs.length - 1];
    const prev = msgs[msgs.length - 2];
    if (!last || last.kind !== "ai" || !prev || prev.kind !== "user") {
      this.notice("Chỉ có thể tạo lại câu trả lời cuối cùng.");
      return;
    }
    const gate = AiGuard.check(); // kiểm tra TRƯỚC khi xóa để không mất hội thoại
    if (!gate.ok) {
      this.notice(gate.msg);
      return;
    }
    const text = prev.text;
    /* Xóa đúng khóa cache của câu hỏi này để send() gọi API thật */
    const intent = AiBrain.classify(text);
    const key = AiBrain.cacheKey(text, intent, AiBrain.params(text, intent));
    if (key) AiCache.map.delete(key);
    msgs.splice(-2, 2);
    AiSession.persist();
    const users = $$("#ai-body .ai-msg--user");
    if (users.length) users[users.length - 1].remove();
    const row = btn.closest(".ai-msg--ai");
    if (row) row.remove();
    this.send(text);
  },
  placeCard(d, reason) {
    const card = document.createElement("div");
    card.className = "ai-place";
    card.innerHTML =
      '<img src="' +
      esc(Store.img(d)) +
      '" alt="' +
      esc(d.name) +
      '" loading="lazy">' +
      '<div class="ai-place-main"><div class="ai-place-top">' +
      Tpl.regionBadge(d.region) +
      '<span class="ai-place-cat">' +
      esc(Store.catName(d.category)) +
      "</span></div>" +
      '<h5></h5><p class="ai-place-reason"></p>' +
      '<div class="ai-place-actions">' +
      '<button type="button" class="btn btn-line btn-sm" data-action="view-on-map" data-id="' +
      esc(d.id) +
      '"><i class="fa-solid fa-map-location-dot"></i> Bản đồ</button>' +
      '<button type="button" class="btn-link" data-action="open-destination" data-id="' +
      esc(d.id) +
      '">Chi tiết <i class="fa-solid fa-arrow-right"></i></button>' +
      "</div></div>";
    card.querySelector("h5").textContent = d.name;
    const r = card.querySelector(".ai-place-reason");
    if (reason) r.textContent = reason;
    else r.remove();
    return card;
  },
  productCard(p, reason) {
    const card = document.createElement("div");
    card.className = "ai-place";
    card.innerHTML =
      '<img src="' +
      esc(p.image || CONFIG.FALLBACK_IMG) +
      '" alt="' +
      esc(p.name) +
      '" loading="lazy">' +
      '<div class="ai-place-main"><div class="ai-place-top"><span class="ai-place-cat">' +
      esc(Store.prodCatLabel(p.category)) +
      "</span></div>" +
      '<h5></h5><p class="ai-place-price">' +
      (Number.isFinite(p.price) ? money(p.price) : "Giá liên hệ") +
      " <small>/ " +
      esc(p.unit || "sp") +
      ' · giá minh họa</small></p><p class="ai-place-reason"></p>' +
      '<div class="ai-place-actions"><button type="button" class="btn btn-line btn-sm" data-action="open-product" data-id="' +
      esc(p.id) +
      '"><i class="fa-solid fa-bag-shopping"></i> Xem đặc sản</button></div></div>';
    card.querySelector("h5").textContent = p.name;
    const r = card.querySelector(".ai-place-reason");
    if (reason) r.textContent = reason;
    else r.remove();
    return card;
  },
  itineraryCard(it) {
    const wrap = document.createElement("div");
    wrap.className = "ai-itin";
    const ids = [];
    it.days.forEach((d) =>
      d.activities.forEach((a) => {
        if (a.placeId && ids.indexOf(a.placeId) < 0) ids.push(a.placeId);
      }),
    );
    const regions = [];
    ids.forEach((id) => {
      const d = Store.dest(id);
      if (d && regions.indexOf(d.region) < 0) regions.push(d.region);
    });
    const regLabel =
      regions.length > 1
        ? "Đông + Tây"
        : regions.length
          ? Store.regionName(regions[0])
          : "";
    const head = document.createElement("div");
    head.className = "ai-itin-head";
    const h5 = document.createElement("h5");
    h5.textContent = it.title;
    head.appendChild(h5);
    const meta = document.createElement("div");
    meta.className = "ai-itin-meta";
    [it.durationDays + " ngày", it.theme, regLabel]
      .filter(Boolean)
      .forEach((s) => {
        const sp = document.createElement("span");
        sp.textContent = s;
        meta.appendChild(sp);
      });
    head.appendChild(meta);
    wrap.appendChild(head);
    const days = document.createElement("div");
    days.className = "ai-itin-days";
    const PERIOD = {
      morning: "Sáng",
      noon: "Trưa",
      afternoon: "Chiều",
      evening: "Tối",
    };
    it.days.forEach((d) => {
      const day = document.createElement("div");
      day.className = "ai-day";
      const dh = document.createElement("p");
      dh.className = "ai-day-head";
      const num = document.createElement("i");
      num.textContent = "Ngày " + d.day;
      dh.appendChild(num);
      dh.appendChild(document.createTextNode(d.title || ""));
      day.appendChild(dh);
      d.activities.forEach((a) => {
        const act = document.createElement("div");
        act.className = "ai-act";
        const per = document.createElement("span");
        per.className = "ai-period";
        per.textContent = PERIOD[a.period] || "Sáng";
        act.appendChild(per);
        const body = document.createElement("div");
        body.className = "ai-act-body";
        const p = document.createElement("p");
        p.textContent = a.activity;
        body.appendChild(p);
        const dest = a.placeId ? Store.dest(a.placeId) : null;
        if (dest) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ai-place-chip";
          chip.dataset.ai = "place-map";
          chip.dataset.id = dest.id;
          chip.innerHTML =
            '<img src="' +
            esc(Store.img(dest)) +
            '" alt="" loading="lazy"><span></span><i class="fa-solid fa-map-location-dot"></i>';
          chip.querySelector("span").textContent = dest.name;
          chip.setAttribute("aria-label", "Xem " + dest.name + " trên bản đồ");
          body.appendChild(chip);
        }
        if (a.note) {
          const em = document.createElement("em");
          em.textContent = a.note;
          body.appendChild(em);
        }
        act.appendChild(body);
        day.appendChild(act);
      });
      days.appendChild(day);
    });
    wrap.appendChild(days);
    if (it.notes && it.notes.length) {
      const ul = document.createElement("ul");
      ul.className = "ai-itin-notes";
      it.notes.forEach((n) => {
        const li = document.createElement("li");
        li.textContent = n;
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
    }
    const foot = document.createElement("div");
    foot.className = "ai-itin-foot";
    const idStr = ids.join(",");
    foot.innerHTML =
      '<button type="button" class="btn btn-dark btn-sm" data-ai="it-map" data-ids="' +
      esc(idStr) +
      '"><i class="fa-solid fa-map-location-dot"></i> Xem tất cả trên bản đồ</button>' +
      (ORS_CONFIG.API_KEY &&
      ORS_CONFIG.API_KEY !== "YOUR_ORS_API_KEY" &&
      ids.length >= 2
        ? '<button type="button" class="btn btn-primary btn-sm" data-ai="it-route" data-ids="' +
          esc(idStr) +
          '"><i class="fa-solid fa-route"></i> Tính tuyến đường (ORS)</button>'
        : "");
    wrap.appendChild(foot);
    const disc = document.createElement("p");
    disc.className = "ai-itin-disc";
    disc.textContent =
      "Thứ tự tham quan do AI đề xuất từ dữ liệu website. Khoảng cách/thời gian chỉ hiển thị khi OpenRouteService tính toán thực tế.";
    wrap.appendChild(disc);
    return wrap;
  },
  addError(msg, retryText) {
    const row = document.createElement("div");
    row.className = "ai-msg ai-msg--err";
    row.innerHTML =
      '<span class="ai-mini-ava"><i class="fa-solid fa-triangle-exclamation"></i></span>';
    const bub = document.createElement("div");
    bub.className = "ai-bubble-ai";
    const p = document.createElement("p");
    p.className = "ai-err-text";
    p.textContent = msg;
    bub.appendChild(p);
    const acts = document.createElement("div");
    acts.className = "ai-err-actions";
    acts.innerHTML =
      (retryText
        ? '<button type="button" class="btn btn-line btn-sm" data-ai="retry" data-q="' +
          esc(retryText) +
          '"><i class="fa-solid fa-rotate-left"></i> Thử lại</button>'
        : "") +
      '<button type="button" class="btn btn-dark btn-sm" data-action="goto" data-route="explore"><i class="fa-solid fa-compass"></i> Khám phá địa điểm</button>';
    bub.appendChild(acts);
    row.appendChild(bub);
    $("#ai-body").appendChild(row);
    this.scrollBottom();
  },
  typing(on) {
    if (on && !this._typing) {
      const row = document.createElement("div");
      row.className = "ai-msg ai-msg--ai ai-typing";
      row.innerHTML =
        '<span class="ai-mini-ava"><img src="images/thodia-avatar.svg" alt="" width="26" height="26" decoding="async"></span>' +
        '<div class="ai-bubble-ai"><span class="ai-dots"><span></span><span></span><span></span></span><em>Đang suy nghĩ…</em></div>';
      $("#ai-body").appendChild(row);
      this._typing = row;
      this.scrollBottom();
    } else if (!on && this._typing) {
      this._typing.remove();
      this._typing = null;
    }
  },
  finish(result, meta) {
    this.typing(false);
    const msg = {
      role: "ai",
      kind: "ai",
      text: result.message || "",
      payload: result,
      ts: Date.now(),
      meta: { tokens: meta.tokens || null, cached: !!meta.cached },
      apiText: AiSession.apiTextFor(result),
    };
    AiSession.push(msg);
    this.appendAi(msg);
    this.busy = false;
    this.syncSend();
    AiGuard.refreshStatus();
  },
  async send(raw) {
    const text = String(raw || "")
      .trim()
      .slice(0, GEMINI_CONFIG.MAX_INPUT_CHARS);
    if (!text || this.busy) return;
    const gate = AiGuard.check();
    if (!gate.ok) {
      this.notice(gate.msg);
      return;
    }
    const input = $("#ai-input");
    const history = AiSession.historyForApi(); // chụp TRƯỚC khi thêm tin mới
    const intent = AiBrain.classify(text);
    const params = AiBrain.params(text, intent);
    AiSession.mergeFacts(params);
    AiSession.push({ role: "user", kind: "user", text, ts: Date.now() });
    this.appendUser(text);
    if (input) {
      input.value = "";
      this.autoGrow();
    }
    const conv = this._conv;
    const key = AiBrain.cacheKey(text, intent, params);
    const cached = key ? AiCache.get(key) : null;
    if (cached) {
      this.finish(cached, { cached: true });
      return;
    }
    this.busy = true;
    this.setStatus("busy", "Đang giở sổ tay…");
    this.typing(true);
    this.syncSend();
    try {
      const payload = AiBrain.buildRequest(text, intent, params, history);
      const res = await AiApi.call(payload);
      if (conv !== this._conv) return; // hội thoại đã reset giữa chừng → bỏ kết quả
      const result = AiBrain.parse(res.text, intent, res.finishReason);
      AiSession.noteSuggestions(result);
      if (key) AiCache.set(key, result);
      this.finish(result, { tokens: res.tokens });
    } catch (err) {
      if (conv !== this._conv) return;
      const msg = AiGuard.handleError(err);
      this.typing(false);
      this.addError(msg, text);
      if (input && !input.value) {
        input.value = text;
        this.autoGrow();
      } // giữ nội dung vừa nhập
    } finally {
      if (conv === this._conv) {
        this.busy = false;
        this.typing(false);
        this.syncSend();
        AiGuard.refreshStatus();
      }
    }
  },
};
