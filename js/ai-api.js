"use strict";
/* ---------- API: fetch REST, header key, timeout, không log key ---------- */
const AiApi = {
  _ctrl: null,
  async call(payload) {
    AiGuard.record();
    this._ctrl = new AbortController();
    const timer = setTimeout(
      () => this._ctrl.abort(),
      GEMINI_CONFIG.TIMEOUT_MS,
    );
    let res, data;
    try {
      res = await fetch(
        GEMINI_CONFIG.BASE_URL +
          encodeURIComponent(GEMINI_CONFIG.MODEL) +
          ":generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_CONFIG.API_KEY,
          },
          body: JSON.stringify(payload),
          signal: this._ctrl.signal,
        },
      );
      data = await res.json().catch(() => null);
    } catch (e) {
      throw { kind: e && e.name === "AbortError" ? "timeout" : "network" };
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      const er = (data && data.error) || {};
      throw {
        kind: "http",
        status: res.status,
        code: er.status || "",
        message: er.message || "",
        details: er.details || [],
      };
    }
    if (data && data.promptFeedback && data.promptFeedback.blockReason)
      throw { kind: "blocked" };
    const cand = data && data.candidates && data.candidates[0];
    const text =
      cand && cand.content && cand.content.parts
        ? cand.content.parts
            .map((p) => p.text || "")
            .join("")
            .trim()
        : "";
    if (!text)
      throw {
        kind:
          cand && cand.finishReason && cand.finishReason !== "STOP"
            ? "finish"
            : "empty",
      };
    return {
      text,
      tokens: data.usageMetadata && data.usageMetadata.totalTokenCount,
      finishReason: cand.finishReason || "STOP",
    };
  },
  abort() {
    if (this._ctrl) this._ctrl.abort();
  },
};
