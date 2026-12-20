"use strict";
/* ---------- GUARD: rate limit / cooldown / lỗi ---------- */
const AiGuard = {
  calls: [],
  sessionCount: 0,
  cooldownUntil: 0,
  keyInvalid: false,
  modelInvalid: false,
  _cdTimer: null,
  check() {
    if (!GEMINI_CONFIG.ENABLED)
      return {
        ok: false,
        msg: "Trợ lý chưa được bật trên máy chủ (thiếu GEMINI_API_KEY trong biến môi trường Vercel). Bạn vẫn duyệt Khám phá / Bản đồ bình thường.",
      };
    if (this.keyInvalid)
      return {
        ok: false,
        msg: "API key Gemini không hợp lệ hoặc bị hạn chế. Quản trị cần kiểm tra lại key trong APP_KEYS rồi tải lại trang.",
      };
    if (this.modelInvalid)
      return {
        ok: false,
        msg:
          "Model “" +
          GEMINI_CONFIG.MODEL +
          "” không khả dụng. Quản trị cần đổi APP_KEYS.GEMINI_MODEL (ví dụ gemini-2.5-flash-lite) rồi tải lại trang.",
      };
    const now = Date.now();
    if (this.cooldownUntil > now)
      return {
        ok: false,
        msg:
          "Trợ lý đang tạm nghỉ do hết lượt miễn phí — thử lại sau " +
          Math.ceil((this.cooldownUntil - now) / 1000) +
          " giây. Nội dung bạn nhập vẫn được giữ.",
      };
    this.calls = this.calls.filter((t) => now - t < 60000);
    if (
      this.calls.length &&
      now - this.calls[this.calls.length - 1] < GEMINI_CONFIG.MIN_GAP_MS
    )
      return {
        ok: false,
        msg: "Bạn gửi hơi nhanh — vui lòng đợi vài giây rồi gửi lại.",
      };
    if (this.calls.length >= GEMINI_CONFIG.MAX_PER_MIN)
      return {
        ok: false,
        msg: "Đã đạt giới hạn request/phút của phiên. Vui lòng đợi khoảng 1 phút.",
      };
    if (this.sessionCount >= GEMINI_CONFIG.MAX_PER_SESSION)
      return {
        ok: false,
        msg: "Phiên làm việc đã đạt giới hạn request để tiết kiệm Free Tier. Tải lại trang để bắt đầu phiên mới.",
      };
    return { ok: true };
  },
  record() {
    this.calls.push(Date.now());
    this.sessionCount++;
  },
  handleError(err) {
    let msg = "Có lỗi xảy ra. Vui lòng thử lại.";
    if (!err) return msg;
    if (err.kind === "network")
      msg =
        "Không thể kết nối máy chủ Gemini. Kiểm tra Internet rồi bấm Thử lại — nội dung của bạn vẫn được giữ.";
    else if (err.kind === "timeout")
      msg =
        "Yêu cầu quá thời gian (30s). Mạng có thể chậm — bấm Thử lại khi sẵn sàng.";
    else if (err.kind === "blocked" || err.kind === "finish")
      msg =
        "Gemini từ chối trả lời nội dung này. Bạn thử diễn đạt câu hỏi khác nhé.";
    else if (err.kind === "empty")
      msg = "Gemini trả về nội dung rỗng. Bạn thử hỏi lại ngắn gọn hơn.";
    else if (err.kind === "http") {
      const m = String(err.message || "");
      if (
        err.status === 400 &&
        /api key not valid|api_key_invalid/i.test(m + err.code)
      ) {
        this.keyInvalid = true;
        msg =
          "API key Gemini không hợp lệ (400). Quản trị cần kiểm tra GEMINI_API_KEY trong APP_KEYS.";
      } else if (err.status === 400)
        msg =
          "Yêu cầu không hợp lệ (400): " +
          (m.slice(0, 160) || "dữ liệu gửi đi bị từ chối.");
      else if (err.status === 401 || err.status === 403) {
        this.keyInvalid = true;
        msg =
          "Key bị từ chối quyền truy cập (401/403). Kiểm tra hạn chế của key (referrer/API) trong Google AI Studio.";
      } else if (err.status === 404) {
        this.modelInvalid = true;
        msg =
          "Model “" +
          GEMINI_CONFIG.MODEL +
          "” không tồn tại hoặc đã ngừng hỗ trợ (404). Đổi APP_KEYS.GEMINI_MODEL rồi tải lại trang.";
      } else if (err.status === 429) {
        let wait = 60;
        const ri = (err.details || []).find((d) =>
          /RetryInfo/.test(d["@type"] || ""),
        );
        if (ri && ri.retryDelay)
          wait = Math.max(wait, Math.ceil(parseFloat(ri.retryDelay) || 0));
        const mm = m.match(/retry in ([\d.]+)\s*s/i);
        if (mm) wait = Math.max(wait, Math.ceil(parseFloat(mm[1])));
        this.cooldownUntil = Date.now() + wait * 1000;
        this.startCountdown();
        msg =
          "Đã chạm giới hạn quota Free Tier (429). Trợ lý tạm nghỉ ~" +
          wait +
          " giây — không tự gửi lại. Bạn có thể duyệt địa điểm có sẵn trong Khám phá.";
      } else if (err.status >= 500) {
        this.cooldownUntil = Date.now() + 10000;
        this.startCountdown();
        msg =
          "Máy chủ Gemini đang bận (" +
          err.status +
          "). Thử lại sau ít giây — không có vòng lặp tự retry.";
      }
    }
    this.refreshStatus();
    return msg;
  },
  startCountdown() {
    clearInterval(this._cdTimer);
    const tick = () => {
      const left = Math.ceil((this.cooldownUntil - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(this._cdTimer);
        this._cdTimer = null;
        this.refreshStatus();
      } else Assistant.setStatus("warn", "Tạm nghỉ " + left + "s");
    };
    tick();
    this._cdTimer = setInterval(tick, 1000);
  },
  refreshStatus() {
    if (Assistant.busy) return;
    if (!GEMINI_CONFIG.ENABLED || this.keyInvalid || this.modelInvalid)
      Assistant.setStatus("err", "Chưa cấu hình đúng");
    else if (this.cooldownUntil > Date.now()) this.startCountdown();
    else Assistant.setStatus("ok", "Sẵn sàng · " + GEMINI_CONFIG.MODEL);
  },
};

/* ---------- CACHE phiên (không localStorage, không dữ liệu cá nhân) ---------- */
const AiCache = {
  map: new Map(),
  get(key) {
    const it = this.map.get(key);
    if (!it) return null;
    if (Date.now() - it.t > GEMINI_CONFIG.CACHE_TTL_MS) {
      this.map.delete(key);
      return null;
    }
    return it.result;
  },
  set(key, result) {
    if (this.map.size >= GEMINI_CONFIG.CACHE_MAX)
      this.map.delete(this.map.keys().next().value);
    this.map.set(key, { t: Date.now(), result });
  },
};

/* ---------- SESSION: lịch sử hiển thị + facts tóm tắt ngữ cảnh ---------- */
const AiSession = {
  KEY: "qn_ai_chat_v1",
  messages: [],
  facts: { region: null, days: null, prefs: [], suggested: [] },
  push(m) {
    this.messages.push(m);
    if (this.messages.length > 60) this.messages = this.messages.slice(-60);
    this.persist();
  },
  reset() {
    this.messages = [];
    this.facts = { region: null, days: null, prefs: [], suggested: [] };
    this.persist();
  },
  persist() {
    try {
      const msgs = this.messages
        .filter((m) => m.kind === "user" || m.kind === "ai")
        .slice(-40)
        .map((m) => ({
          role: m.role,
          kind: m.kind,
          text: m.text,
          payload: m.payload || null,
          ts: m.ts,
          meta: m.meta || null,
          apiText: m.apiText || "",
        }));
      sessionStorage.setItem(
        this.KEY,
        JSON.stringify({ v: 1, facts: this.facts, msgs }),
      );
    } catch (e) {}
  },
  restore() {
    try {
      const s = JSON.parse(sessionStorage.getItem(this.KEY) || "null");
      if (!s || s.v !== 1 || !Array.isArray(s.msgs)) return false;
      this.facts = Object.assign(
        { region: null, days: null, prefs: [], suggested: [] },
        s.facts || {},
      );
      this.messages = s.msgs.map((m) => {
        if (m.kind === "ai" && m.payload)
          m.payload = AiBrain.validate(m.payload, {});
        return m;
      });
      return this.messages.length > 0;
    } catch (e) {
      return false;
    }
  },
  mergeFacts(p) {
    if (p.region && p.region !== "all") this.facts.region = p.region;
    if (p.days) this.facts.days = p.days;
    (p.prefs || []).forEach((x) => {
      if (this.facts.prefs.indexOf(x) < 0 && this.facts.prefs.length < 4)
        this.facts.prefs.push(x);
    });
  },
  noteSuggestions(result) {
    const ids = [];
    (result.places || []).forEach((p) => ids.push(p.id));
    if (result.itinerary)
      result.itinerary.days.forEach((d) =>
        d.activities.forEach((a) => {
          if (a.placeId) ids.push(a.placeId);
        }),
      );
    ids.forEach((id) => {
      if (this.facts.suggested.indexOf(id) < 0) this.facts.suggested.push(id);
    });
    this.facts.suggested = this.facts.suggested.slice(-12);
  },
  factsLine() {
    const f = this.facts,
      parts = [];
    if (f.region) parts.push("khu vực=" + f.region);
    if (f.days) parts.push("số ngày=" + f.days);
    if (f.prefs.length) parts.push("sở thích=" + f.prefs.join(","));
    if (f.suggested.length) parts.push("đã gợi ý=" + f.suggested.join(","));
    return parts.join("; ").slice(0, 240);
  },
  apiTextFor(r) {
    let t = String(r.message || "").slice(0, 300);
    if (r.places && r.places.length)
      t += " [Địa điểm: " + r.places.map((p) => p.id).join(", ") + "]";
    if (r.itinerary)
      t +=
        " [Lịch trình " +
        r.itinerary.durationDays +
        " ngày: " +
        r.itinerary.title +
        "]";
    return t.slice(0, GEMINI_CONFIG.HISTORY_CHARS);
  },
  historyForApi() {
    let h = this.messages
      .filter((m) => m.kind === "user" || m.kind === "ai")
      .slice(-GEMINI_CONFIG.HISTORY_MSGS)
      .map((m) => ({
        role: m.kind === "user" ? "user" : "model",
        parts: [
          {
            text: (m.apiText || String(m.text || "")).slice(
              0,
              GEMINI_CONFIG.HISTORY_CHARS,
            ),
          },
        ],
      }));
    while (h.length && h[0].role !== "user") h.shift(); // contents phải mở đầu bằng user
    return h;
  },
};
