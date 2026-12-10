"use strict";
/* ---------- BRAIN: phân loại (JS thuần) ---------- */
const AiBrain = {
  trim(s, n) {
    s = String(s == null ? "" : s);
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  },
  fitJson(arr, cap) {
    let out = arr.slice();
    while (out.length > 2 && JSON.stringify(out).length > cap) out.pop();
    return JSON.stringify(out);
  },
  classify(text) {
    const q = norm(text);
    if (
      /lich trinh|ke hoach|sap xep|hanh trinh|tour|\bplan\b/.test(q) ||
      (/\d+\s*ngay/.test(q) && /di|choi|tham quan/.test(q))
    )
      return "itinerary";
    if (/ban do|chi duong|duong di|tuyen duong/.test(q)) return "map";
    if (
      /dac san|qua luu niem|mua gi|an gi|am thuc|mon an|keo guong|toi ly son|ruou can|mat ong|ocop|mac ca/.test(
        q,
      )
    )
      return "specialty";
    const focus = this.focusIds(q);
    if (
      focus.length &&
      /gioi thieu|thong tin|o dau|gia ve|gio mo cua|di chuyen|cho nao|la gi|the nao/.test(
        q,
      )
    )
      return "destination";
    if (
      /van hoa|le hoi|dan toc|cong chieng|lich su|lang nghe|khao le|champa|ba na|xo dang|mo nam|nha rong/.test(
        q,
      )
    )
      return "culture";
    if (focus.length) return "destination";
    if (/goi y|nen di|di dau|phu hop|dia diem|cho toi|muon di|cho nao/.test(q))
      return "recommendation";
    return "general";
  },
  focusIds(q) {
    const ids = [];
    Store.data.destinations.forEach((d) => {
      if (
        q.indexOf(norm(d.name)) >= 0 ||
        (d.tags || []).some((t) => t.length > 3 && q.indexOf(norm(t)) >= 0)
      )
        ids.push(d.id);
    });
    return ids.slice(0, 3);
  },
  params(text, intent) {
    const q = norm(text);
    const p = {
      region: "all",
      days: null,
      prefs: [],
      cats: [],
      focus: this.focusIds(q),
    };
    const dm = q.match(/(\d+)\s*ngay/);
    if (dm) p.days = clamp(parseInt(dm[1], 10), 1, 7);
    else {
      const words = { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7 };
      const wm = q.match(/\b(mot|hai|ba|bon|nam|sau|bay)\s+ngay\b/);
      if (wm) p.days = words[wm[1]];
      else if (/cuoi tuan/.test(q)) p.days = 2;
      else if (/trong ngay/.test(q)) p.days = 1;
    }
    const east =
      /phia dong|\bdong\b|bien|dao|ly son|sa huynh|my khe|hoang sa/.test(q);
    const west =
      /phia tay|\btay\b|mang den|kon tum|cao nguyen|ngoc linh|pa sy|nui rung/.test(
        q,
      );
    if (
      /xuyen dong tay|ca hai mien|dong va tay|ca dong va tay/.test(q) ||
      (east && west)
    )
      p.region = "both";
    else if (east) p.region = "east";
    else if (west) p.region = "west";
    const prefMap = {
      family: /gia dinh|tre em|con nho|bo me/,
      photography: /chup anh|song ao|check in|hoang hon|binh minh/,
      camping: /cam trai|trek|leo nui/,
      nature: /thien nhien|kham pha|rung|thac|sinh thai/,
    };
    Object.keys(prefMap).forEach((k) => {
      if (prefMap[k].test(q)) p.prefs.push(k);
    });
    const catMap = {
      beach: /\bbien\b|bai tam|tam bien/,
      island: /\bdao\b/,
      mountain: /\bnui\b|leo nui/,
      waterfall: /thac/,
      lake: /\bho\b|dam/,
      historical: /lich su|di tich|thanh co/,
      cultural: /van hoa|lang/,
      spiritual: /tam linh|chua|nha tho|hanh huong/,
      ecotourism: /sinh thai|vuon quoc gia/,
      village: /lang nghe|lang du lich/,
    };
    Object.keys(catMap).forEach((k) => {
      if (catMap[k].test(q)) p.cats.push(k);
    });
    return p;
  },
  miniPlace(d) {
    return {
      id: d.id,
      name: d.name,
      region: d.region,
      categories: d.categories,
      address: { commune: d.address.commune },
      shortDescription: this.trim(d.shortDescription, 150),
      bestTimeToVisit: { months: d.bestTimeToVisit.months },
      suitableFor: d.suitableFor,
      tags: (d.tags || []).slice(0, 4),
      verification: { status: d.verification.status },
    };
  },
  fullPlace(d) {
    const m = this.miniPlace(d);
    m.address.localDescription = d.address.localDescription;
    m.description = this.trim(d.description, 700);
    m.highlights = d.highlights;
    m.ticket = {
      price: d.ticket.price,
      description: this.trim(d.ticket.description, 160),
      isVerified: d.ticket.isVerified,
    };
    m.openingHours = {
      description: this.trim(d.openingHours.description, 140),
      isVerified: d.openingHours.isVerified,
    };
    m.bestTimeToVisit.seasonDescription = d.bestTimeToVisit.seasonDescription;
    m.transportation = {
      recommendedVehicles: d.transportation.recommendedVehicles,
      notes: this.trim(d.transportation.notes, 140),
    };
    m.travelNotes = (d.travelNotes || []).slice(0, 3);
    return m;
  },
  pool(params, cap) {
    const region =
      params.region !== "all" && params.region !== "both"
        ? params.region
        : undefined;
    let list = Store.filterDestinations({
      region,
      categories: params.cats,
      suitable: params.prefs,
    });
    if (!list.length) list = Store.filterDestinations({ region });
    if (!list.length) list = Store.data.destinations.slice();
    return Store.sortDestinations(list, "featured").slice(0, cap);
  },
  context(intent, params, text) {
    const cap = GEMINI_CONFIG.CTX_CHARS[intent] || 3000;
    if (intent === "destination") {
      const ids = params.focus.length ? params.focus : [Store.featured()[0].id];
      const main = Store.dest(ids[0]);
      const out = [this.fullPlace(main)];
      Store.related(main.id, 3).forEach((d) => out.push(this.miniPlace(d)));
      return this.fitJson(out, cap);
    }
    if (intent === "recommendation" || intent === "map")
      return this.fitJson(
        this.pool(params, 8).map((d) => this.miniPlace(d)),
        cap,
      );
    if (intent === "itinerary") {
      const places = this.pool(params, 12).map((d) => this.miniPlace(d));
      const samples = Store.data.itineraries
        .filter(
          (it) =>
            params.region === "all" ||
            it.region === params.region ||
            it.region === "both" ||
            params.region === "both",
        )
        .slice(0, 3)
        .map((it) => ({
          id: it.id,
          title: it.title,
          region: it.region,
          duration: it.duration,
          importantNotes: (it.importantNotes || []).slice(0, 2),
        }));
      let s = JSON.stringify({ places, sampleItineraries: samples });
      while (s.length > cap && places.length > 5) {
        places.pop();
        s = JSON.stringify({ places, sampleItineraries: samples });
      }
      return s;
    }
    if (intent === "specialty") {
      const q = norm(text);
      let prods = Store.data.products.filter(
        (p) =>
          norm(p.name + " " + p.summary + " " + p.origin).indexOf(
            q.split(" ").find((w) => w.length > 3) || " ",
          ) >= 0,
      );
      if (prods.length < 3) prods = Store.data.products.slice();
      const out = {
        products: prods.slice(0, 8).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          origin: p.origin,
          price: p.price,
          unit: p.unit,
          summary: this.trim(p.summary, 120),
          status: p.status,
        })),
        cuisine: Store.data.about.cuisine.map((c) => ({
          name: c.name,
          desc: this.trim(c.desc, 90),
        })),
      };
      return JSON.stringify(out).slice(0, cap);
    }
    if (intent === "culture") {
      const q = norm(text);
      const score = (s) =>
        norm(s)
          .split(/\s+/)
          .filter((w) => w.length > 3 && q.indexOf(w) >= 0).length;
      let arts = Store.data.cultureArticles
        .slice()
        .sort((a, b) => score(b.title + b.summary) - score(a.title + a.summary))
        .slice(0, 3);
      let fests = Store.data.festivals
        .slice()
        .sort(
          (a, b) =>
            score(b.name + b.description) - score(a.name + a.description),
        )
        .slice(0, 3);
      const out = {
        articles: arts.map((a) => ({
          title: a.title,
          tag: a.tag,
          region: a.region,
          summary: a.summary,
          content: a.content.map((c) => this.trim(c, 220)),
        })),
        festivals: fests.map((f) => ({
          name: f.name,
          location: f.location,
          description: this.trim(f.description, 160),
          time: f.time,
        })),
        people: {
          text: this.trim(Store.data.about.people.text, 220),
          groups: Store.data.about.people.groups,
        },
      };
      return JSON.stringify(out).slice(0, cap);
    }
    /* general */
    return JSON.stringify({
      overview: this.trim(Store.data.about.overview.paragraphs[0], 320),
      regions: Store.data.regions.map((r) => ({ name: r.name, tag: r.tag })),
      counts: {
        east: Store.countByRegion("east"),
        west: Store.countByRegion("west"),
      },
      featured: Store.featured()
        .slice(0, 6)
        .map((d) => d.name),
      sections: ["Khám phá", "Bản đồ", "Lịch trình", "Đặc sản", "Giới thiệu"],
    }).slice(0, cap);
  },
  task(intent, params) {
    const region =
      params.region === "all" ? "" : " Khu vực ưu tiên: " + params.region + ".";
    const prefs = params.prefs.length
      ? " Sở thích: " + params.prefs.join(", ") + "."
      : "";
    switch (intent) {
      case "itinerary":
        if (!params.days)
          return (
            "NHIỆM VỤ: Khách muốn lập lịch trình nhưng CHƯA nêu số ngày. Hỏi lại MỘT câu ngắn trong message (gợi ý 1–4 ngày), KHÔNG tạo itinerary." +
            region +
            prefs
          );
        return (
          "NHIỆM VỤ: Lập lịch trình " +
          params.days +
          " ngày từ DỮ LIỆU." +
          region +
          prefs +
          " Điền itinerary: title, durationDays=" +
          params.days +
          ", theme, days[].activities[] với period ∈ morning/noon/afternoon/evening, placeId đúng id dữ liệu, activity ≤140 ký tự, note ≤120 ký tự. Mỗi ngày ≤4 hoạt động, không lặp địa điểm vô ích, không tự đặt giờ/giá/khoảng cách. message ≤2 câu. notes ≤4 ý (ghi rõ mục chưa xác minh)."
        );
      case "recommendation":
        return (
          "NHIỆM VỤ: Gợi ý ≤5 địa điểm phù hợp nhất từ DỮ LIỆU." +
          region +
          prefs +
          " Điền places[].id đúng id, reason ≤160 ký tự dựa trên dữ liệu. message ≤2 câu."
        );
      case "destination":
        return "NHIỆM VỤ: Trả lời về địa điểm khách hỏi dựa trên DỮ LIỆU. Điền places với id địa điểm chính (và ≤2 liên quan nếu hữu ích), reason ngắn. Nêu rõ mục chưa xác minh. message ≤180 từ.";
      case "specialty":
        return "NHIỆM VỤ: Tư vấn đặc sản/quà từ DỮ LIỆU (price là giá minh họa vì status=demo — phải nói rõ). Điền products[].id đúng id, reason ≤140 ký tự. message ≤120 từ.";
      case "culture":
        return "NHIỆM VỤ: Giải thích văn hóa/lễ hội/con người từ DỮ LIỆU; kiến thức chung phải ghi rõ là bối cảnh chung. Có thể điền places nếu liên quan địa điểm trong dữ liệu. message ≤180 từ.";
      case "map":
        return "NHIỆM VỤ: Chọn ≤6 địa điểm trong DỮ LIỆU để hiển thị lên bản đồ website. Điền places[].id đúng id, reason ≤100 ký tự. message ≤2 câu (website sẽ tự vẽ bản đồ, bạn không mô tả đường đi).";
      default:
        return "NHIỆM VỤ: Trả lời ngắn gọn câu hỏi du lịch Quảng Ngãi dựa trên TỔNG QUAN WEBSITE; có thể gợi ý khách mở mục Khám phá/Bản đồ/Lịch trình/Đặc sản. ≤120 từ, văn bản thuần.";
    }
  },
  cacheKey(text, intent, params) {
    if (
      text.length > 220 ||
      /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?84|0)\d{8,10}/.test(text)
    )
      return null; // không cache nội dung cá nhân
    return [
      intent,
      norm(text).slice(0, 160),
      params.region,
      params.days || 0,
      params.prefs.join(","),
      Store.data.lastUpdated || "",
    ].join("|");
  },
  buildRequest(text, intent, params, history) {
    const turn =
      this.task(intent, params) +
      "\n\nDỮ LIỆU WEBSITE (JSON):\n" +
      this.context(intent, params, text) +
      (AiSession.factsLine()
        ? "\n\nNGỮ CẢNH PHIÊN: " + AiSession.factsLine()
        : "") +
      "\n\nCÂU HỎI CỦA KHÁCH: " +
      text;
    const contents = history.slice();
    contents.push({ role: "user", parts: [{ text: turn }] });
    const json = intent !== "general";
    const gen = {
      temperature: 0.4,
      maxOutputTokens: GEMINI_CONFIG.OUT_TOKENS[intent] || 600,
      responseMimeType: json ? "application/json" : "text/plain",
    };
    if (json) gen.responseSchema = AI_SCHEMA;
    if (/^gemini-(2\.5|3)/.test(GEMINI_CONFIG.MODEL))
      gen.thinkingConfig = { thinkingBudget: 0 }; // tắt thinking → tiết kiệm token
    return {
      systemInstruction: { parts: [{ text: AI_SYSTEM }] },
      contents,
      generationConfig: gen,
    };
  },
  parse(text, intent, finishReason) {
    if (intent === "general") return { message: String(text).slice(0, 1200) };
    const cleaned = String(text)
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```\s*$/, "")
      .trim();
    let obj = null;
    try {
      obj = JSON.parse(cleaned);
    } catch (e) {
      const a = cleaned.indexOf("{"),
        b = cleaned.lastIndexOf("}");
      if (a >= 0 && b > a) {
        try {
          obj = JSON.parse(cleaned.slice(a, b + 1));
        } catch (e2) {}
      }
    }
    if (!obj || typeof obj !== "object") {
      /* Salvage khi JSON bị cắt — không eval, chỉ regex + JSON.parse chuỗi */
      const m = cleaned.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      let msg = "";
      if (m) {
        try {
          msg = JSON.parse('"' + m[1] + '"');
        } catch (e) {
          msg = m[1];
        }
      }
      const ids = [];
      const re = /"(?:id|placeId)"\s*:\s*"([a-z0-9-]+)"/gi;
      let mm;
      while ((mm = re.exec(cleaned))) {
        if (Store.dest(mm[1]) && ids.indexOf(mm[1]) < 0) ids.push(mm[1]);
      }
      if (msg || ids.length)
        return this.validate(
          { message: msg, places: ids.map((id) => ({ id })) },
          { truncated: true, partial: true },
        );
      return {
        message:
          "Kết quả trả về bị lỗi định dạng" +
          (finishReason === "MAX_TOKENS"
            ? " (có thể do chạm giới hạn độ dài)"
            : "") +
          ". Bạn thử hỏi lại ngắn gọn hơn giúp mình nhé.",
      };
    }
    return this.validate(obj, { truncated: finishReason === "MAX_TOKENS" });
  },
  validate(obj, flags) {
    const out = {
      message:
        typeof obj.message === "string" ? obj.message.slice(0, 1600) : "",
    };
    let dropped = 0;
    if (Array.isArray(obj.places)) {
      out.places = [];
      obj.places.slice(0, 8).forEach((p) => {
        const d = p && Store.dest(p.id);
        if (d)
          out.places.push({
            id: d.id,
            reason: typeof p.reason === "string" ? p.reason.slice(0, 220) : "",
          });
        else dropped++;
      });
    }
    if (Array.isArray(obj.products)) {
      out.products = [];
      obj.products.slice(0, 6).forEach((p) => {
        const pr = p && Store.prod(p.id);
        if (pr)
          out.products.push({
            id: pr.id,
            reason: typeof p.reason === "string" ? p.reason.slice(0, 200) : "",
          });
        else dropped++;
      });
    }
    if (obj.itinerary && typeof obj.itinerary === "object") {
      const it = obj.itinerary,
        days = [];
      if (Array.isArray(it.days))
        it.days.slice(0, 7).forEach((dd, i) => {
          const acts = [];
          if (dd && Array.isArray(dd.activities))
            dd.activities.slice(0, 6).forEach((a) => {
              if (!a || typeof a.activity !== "string" || !a.activity.trim())
                return;
              const pid =
                a.placeId && Store.dest(a.placeId)
                  ? Store.dest(a.placeId).id
                  : null;
              if (a.placeId && !pid) dropped++;
              acts.push({
                period:
                  ["morning", "noon", "afternoon", "evening"].indexOf(
                    a.period,
                  ) >= 0
                    ? a.period
                    : "morning",
                placeId: pid,
                activity: a.activity.slice(0, 200),
                note: typeof a.note === "string" ? a.note.slice(0, 180) : "",
              });
            });
          if (acts.length)
            days.push({
              day: Number.isFinite(dd.day) ? dd.day : i + 1,
              title: typeof dd.title === "string" ? dd.title.slice(0, 90) : "",
              activities: acts,
            });
        });
      if (days.length)
        out.itinerary = {
          title:
            typeof it.title === "string"
              ? it.title.slice(0, 110)
              : "Lịch trình gợi ý",
          durationDays: clamp(
            parseInt(it.durationDays, 10) || days.length,
            1,
            7,
          ),
          theme: typeof it.theme === "string" ? it.theme.slice(0, 60) : "",
          notes: Array.isArray(it.notes)
            ? it.notes
                .filter((n) => typeof n === "string")
                .slice(0, 5)
                .map((n) => n.slice(0, 180))
            : [],
          days,
        };
    }
    if (dropped) out.dropped = dropped;
    if (flags && flags.truncated) out.truncated = true;
    if (flags && flags.partial) out.partial = true;
    if (
      !out.message &&
      !(out.places && out.places.length) &&
      !(out.products && out.products.length) &&
      !out.itinerary
    )
      out.message =
        "Mình chưa có đủ dữ liệu trong website để trả lời câu này. Bạn thử hỏi về một địa điểm cụ thể (Lý Sơn, Măng Đen…) hoặc bấm gợi ý bên dưới nhé.";
    return out;
  },
};
