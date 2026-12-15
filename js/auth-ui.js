"use strict";
/* ---------- PHASE 5: AUTH UI (modal dùng chung + navbar) ---------- */
const AuthUI = {
  view: "login",
  busy: false,
  pendingEmail: "",
  lastLoginEmail: "",
  _resumeCheckout: false,
  _menuOpen: false,
  _draft: {},
  _switching: false,
  _vTimer: 0,
  _hTimer: 0,
  _mascotWired: false,
  _mascotObs: null,
  _rootObs: null,
  _obsSawToggle: false,
  _lastToast: null,
  rememberKey: "qn_auth_email",
  G: '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',

  modalOpen() {
    return Modal.isOpen && !!$("#auth-modal");
  },
  open(view) {
    if (Auth.disabled || !Auth.client) {
      Toast.show(
        Auth.configured()
          ? "Không tải được thư viện Supabase (cần Internet). Tải lại trang để thử."
          : "Chưa cấu hình Supabase: thêm SUPABASE_URL và SUPABASE_ANON_KEY vào APP_KEYS.",
        "error",
      );
      return;
    }
    this._resumeCheckout = !!$("#checkout-form");
    this.view = view || "login";
    this._draft = {};
    Modal.open(
      '<div class="auth-modal" id="auth-modal">' +
        '<div class="auth-head">' +
        '<span class="auth-mascot" aria-hidden="true">' +
        this.monkey() +
        "</span>" +
        '<div class="auth-brand"><strong>QUẢNG NGÃI</strong><em>Tài khoản du lịch của bạn</em></div>' +
        "</div>" +
        '<div id="auth-body">' +
        this.body() +
        "</div>" +
        "</div>",
    );
    this.mascotInit();
    this.mascotWatch();
    this.focusFirst();
    this.mascotSync();
    Translator.scheduleRefresh();
  },
  setView(v, force) {
    if (!this.modalOpen()) return this.open(v);
    if (this._switching || v === this.view || (this.busy && !force)) return;
    this.captureDraft();
    const b = $("#auth-body");
    if (!b) return;
    const back = v === "login"; // đăng ký → đăng nhập: trượt lùi
    const swap = () => {
      if (!this.modalOpen() || !b.isConnected) {
        this._switching = false;
        return;
      }
      const h0 = b.offsetHeight;
      this.view = v;
      b.innerHTML = this.body();
      b.removeAttribute("inert");
      b.setAttribute("aria-busy", "false");
      this.focusFirst();
      if (!b.contains(document.activeElement)) {
        const btn = b.querySelector("button"); // màn "sent" không có input → focus nút đầu
        if (btn) btn.focus();
      }
      this.mascotSync();
      Translator.scheduleRefresh();
      if (!REDUCED) {
        b.style.height = "auto";
        const h1 = b.offsetHeight;
        b.style.height = h0 + "px";
        void b.offsetHeight; // ép reflow để transition chạy
        b.style.height = h1 + "px";
        clearTimeout(this._hTimer);
        this._hTimer = setTimeout(() => {
          b.style.height = "";
          b.classList.remove("is-animating");
        }, 300);
      } else {
        b.classList.remove("is-animating");
      }
      this._switching = false;
    };
    if (REDUCED) {
      swap();
      return;
    }
    this._switching = true;
    b.setAttribute("aria-busy", "true");
    b.setAttribute("inert", ""); // form cũ không nhận tương tác khi đang trượt
    b.classList.add("is-animating");
    b.style.setProperty("--auth-slide", back ? "14px" : "-14px");
    b.classList.add("is-leaving");
    clearTimeout(this._vTimer);
    this._vTimer = setTimeout(() => {
      b.classList.remove("is-leaving");
      b.style.setProperty("--auth-slide", back ? "-14px" : "14px");
      swap();
    }, 170);
  },
  focusFirst() {
    const f = $("#auth-body input");
    if (f) f.focus();
  },

  body() {
    switch (this.view) {
      case "register":
        return this.vRegister();
      case "forgot":
        return this.vForgot();
      case "forgot-sent":
        return this.vForgotSent();
      case "sent":
        return this.vSent();
      case "reset":
        return this.vReset();
      case "reset-done":
        return this.vResetDone();
      default:
        return this.vLogin();
    }
  },
  tabs(active) {
    return (
      '<div class="auth-tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' +
      (active === "login") +
      '" class="auth-tab' +
      (active === "login" ? " active" : "") +
      '" data-action="auth-view" data-view="login">Đăng nhập</button>' +
      '<button type="button" role="tab" aria-selected="' +
      (active === "register") +
      '" class="auth-tab' +
      (active === "register" ? " active" : "") +
      '" data-action="auth-view" data-view="register">Đăng ký</button></div>'
    );
  },
  field(id, label, type, ph, auto, val) {
    const eye = type === "password";
    return (
      '<div class="co-field" data-field="' +
      id +
      '"><label for="auth-' +
      id +
      '">' +
      label +
      "</label>" +
      '<div class="auth-input-wrap"><input id="auth-' +
      id +
      '" name="' +
      id +
      '" type="' +
      type +
      '" autocomplete="' +
      auto +
      '" placeholder="' +
      ph +
      '" value="' +
      esc(val || "") +
      '">' +
      (eye
        ? '<button type="button" class="auth-eye" data-action="auth-toggle-pass" data-target="auth-' +
          id +
          '" aria-label="Ẩn mật khẩu" aria-pressed="false"><i class="fa-regular fa-eye"></i></button>'
        : "") +
      '</div><span class="co-err" data-err="' +
      id +
      '"></span></div>'
    );
  },
  submitBtn(label) {
    return (
      '<button type="submit" id="auth-submit" class="btn btn-primary btn-block cf-submit">' +
      '<i class="fa-solid fa-paper-plane btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i>' +
      '<span class="btn-label">' +
      label +
      "</span></button>"
    );
  },
  googleBtn() {
    return (
      '<div class="auth-or"><span>hoặc</span></div>' +
      '<button type="button" class="btn-google" data-action="auth-google">' +
      this.G +
      "<span>Tiếp tục với Google</span></button>"
    );
  },
  // Mascot khỉ — giữ nguyên hình tượng & hình học SVG gốc, đổi màu qua class/token.
  //  From Uiverse.io by ilkhoeri
  monkey() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="qn-monkey" focusable="false">
  <ellipse class="qn-fur" cx="53.7" cy="33" rx="8.3" ry="8.2"/>
  <ellipse class="qn-ear-in" cx="53.7" cy="33" rx="5.4" ry="5.4"/>
  <ellipse class="qn-fur" cx="10.2" cy="33" rx="8.2" ry="8.2"/>
  <ellipse class="qn-ear-in" cx="10.2" cy="33" rx="5.4" ry="5.4"/>
  <g class="qn-fur">
    <path d="m43.4 10.8c1.1-.6 1.9-.9 1.9-.9-3.2-1.1-6-1.8-8.5-2.1 1.3-1 2.1-1.3 2.1-1.3-20.4-2.9-30.1 9-30.1 19.5h46.4c-.7-7.4-4.8-12.4-11.8-15.2"/>
    <path d="m55.3 27.6c0-9.7-10.4-17.6-23.3-17.6s-23.3 7.9-23.3 17.6c0 2.3.6 4.4 1.6 6.4-1 2-1.6 4.2-1.6 6.4 0 9.7 10.4 17.6 23.3 17.6s23.3-7.9 23.3-17.6c0-2.3-.6-4.4-1.6-6.4 1-2 1.6-4.2 1.6-6.4"/>
  </g>
  <path class="qn-face" d="m52 28.2c0-16.9-20-6.1-20-6.1s-20-10.8-20 6.1c0 4.7 2.9 9 7.5 11.7-1.3 1.7-2.1 3.6-2.1 5.7 0 6.1 6.6 11 14.7 11s14.7-4.9 14.7-11c0-2.1-.8-4-2.1-5.7 4.4-2.7 7.3-7 7.3-11.7"/>
  <g class="qn-features">
    <path class="qn-ink" d="m35.1 38.7c0 1.1-.4 2.1-1 2.1-.6 0-1-.9-1-2.1 0-1.1.4-2.1 1-2.1.6.1 1 1 1 2.1"/>
    <path class="qn-ink" d="m30.9 38.7c0 1.1-.4 2.1-1 2.1-.6 0-1-.9-1-2.1 0-1.1.4-2.1 1-2.1.5.1 1 1 1 2.1"/>
    <ellipse class="qn-ink qn-eye" cx="40.7" cy="31.7" rx="3.5" ry="4.5"/>
    <ellipse class="qn-ink qn-eye" cx="23.3" cy="31.7" rx="3.5" ry="4.5"/>
  </g>
</svg>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="qn-hands" focusable="false">
  <path class="qn-fur" d="M9.4,32.5L2.1,61.9H14c-1.6-7.7,4-21,4-21L9.4,32.5z"/>
  <path class="qn-palm" d="M15.8,24.8c0,0,4.9-4.5,9.5-3.9c2.3,0.3-7.1,7.6-7.1,7.6s9.7-8.2,11.7-5.6c1.8,2.3-8.9,9.8-8.9,9.8s10-8.1,9.6-4.6c-0.3,3.8-7.9,12.8-12.5,13.8C11.5,43.2,6.3,39,9.8,24.4C11.6,17,13.3,25.2,15.8,24.8"/>
  <path class="qn-fur" d="M54.8,32.5l7.3,29.4H50.2c1.6-7.7-4-21-4-21L54.8,32.5z"/>
  <path class="qn-palm" d="M48.4,24.8c0,0-4.9-4.5-9.5-3.9c-2.3,0.3,7.1,7.6,7.1,7.6s-9.7-8.2-11.7-5.6c-1.8,2.3,8.9,9.8,8.9,9.8s-10-8.1-9.7-4.6c0.4,3.8,8,12.8,12.6,13.8c6.6,1.3,11.8-2.9,8.3-17.5C52.6,17,50.9,25.2,48.4,24.8"/>
</svg>`;
  },
  vLogin() {
    const rem = this.loadRemember(); // null = chưa từng lưu | "" = đã tắt | email
    const email = this.lastLoginEmail || this._draft.email || rem || "";
    return (
      this.tabs("login") +
      '<form id="auth-form" data-mode="login" novalidate>' +
      this.field("email", "Email", "email", "ban@email.com", "email", email) +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "••••••••",
        "current-password",
        this._draft.password,
      ) +
      '<div class="auth-links-row">' +
      '<label class="auth-remember"><input type="checkbox" id="auth-remember" name="remember"' +
      (rem === "" ? "" : " checked") +
      "> Ghi nhớ email đăng nhập</label>" +
      '<button type="button" class="btn-link" data-action="auth-view" data-view="forgot">Quên mật khẩu?</button>' +
      "</div>" +
      '<p class="form-status" id="auth-status"></p><div id="auth-extra"></div>' +
      this.submitBtn("Đăng nhập") +
      "</form>" +
      this.googleBtn() +
      '<p class="auth-foot">Chưa có tài khoản? <button type="button" data-action="auth-view" data-view="register">Đăng ký ngay</button></p>'
    );
  },
  vRegister() {
    return (
      this.tabs("register") +
      '<form id="auth-form" data-mode="register" novalidate>' +
      this.field(
        "name",
        "Họ và tên",
        "text",
        "Nguyễn Văn A",
        "name",
        this._draft.name,
      ) +
      this.field(
        "email",
        "Email",
        "email",
        "ban@email.com",
        "email",
        this._draft.email || this.lastLoginEmail,
      ) +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "Tối thiểu 6 ký tự",
        "new-password",
        this._draft.password,
      ) +
      this.field(
        "confirm",
        "Nhập lại mật khẩu",
        "password",
        "Nhập lại mật khẩu",
        "new-password",
        this._draft.confirm,
      ) +
      '<p class="auth-note"><i class="fa-solid fa-circle-info"></i> Sau khi đăng ký, bạn cần mở thư xác minh gửi tới email trước khi đăng nhập.</p>' +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Tạo tài khoản") +
      "</form>" +
      this.googleBtn() +
      '<p class="auth-foot">Đã có tài khoản? <button type="button" data-action="auth-view" data-view="login">Đăng nhập</button></p>'
    );
  },
  vForgot() {
    return (
      '<h2 class="auth-title">Khôi phục mật khẩu</h2>' +
      '<p class="auth-sub">Nhập email tài khoản - chúng tôi sẽ gửi liên kết đặt lại mật khẩu.</p>' +
      '<form id="auth-form" data-mode="forgot" novalidate>' +
      this.field(
        "email",
        "Email",
        "email",
        "ban@email.com",
        "email",
        this._draft.email || this.lastLoginEmail || this.loadRemember() || "",
      ) +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Gửi thư khôi phục") +
      "</form>" +
      '<p class="auth-foot"><button type="button" data-action="auth-view" data-view="login"><i class="fa-solid fa-arrow-left"></i> Quay lại đăng nhập</button></p>'
    );
  },
  vForgotSent() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico"><i class="fa-solid fa-paper-plane"></i></span>' +
      "<h2>Kiểm tra hộp thư</h2>" +
      "<p>Nếu địa chỉ <strong>" +
      esc(this.pendingEmail) +
      "</strong> có trong hệ thống, thư khôi phục đã được gửi. Kiểm tra cả mục Spam/Quảng cáo.</p>" +
      '<div class="auth-sent-actions"><button type="button" class="btn btn-dark" data-action="auth-view" data-view="login">Quay lại đăng nhập</button></div></div>'
    );
  },
  vSent() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico"><i class="fa-regular fa-envelope"></i></span>' +
      "<h2>Xác minh email của bạn</h2>" +
      "<p>Yêu cầu đăng ký đã được ghi nhận. Vui lòng mở thư xác minh gửi tới <strong>" +
      esc(this.pendingEmail) +
      "</strong> để kích hoạt tài khoản. Không thấy thư? Kiểm tra Spam hoặc gửi lại.</p>" +
      '<p class="auth-note">Bạn chưa đăng nhập cho tới khi xác minh email thành công.</p>' +
      '<div class="auth-sent-actions">' +
      '<button type="button" class="btn btn-dark" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư xác minh</button>' +
      '<button type="button" class="btn btn-line" data-action="auth-view" data-view="login">Quay lại đăng nhập</button></div></div>'
    );
  },
  vReset() {
    if (!Auth.user)
      return '<div class="auth-sent"><h2>Liên kết không hợp lệ</h2><p>Phiên khôi phục không tồn tại hoặc đã hết hạn. Hãy gửi lại yêu cầu quên mật khẩu.</p><div class="auth-sent-actions"><button type="button" class="btn btn-dark" data-action="auth-view" data-view="forgot">Gửi lại yêu cầu</button></div></div>';
    return (
      '<h2 class="auth-title">Đặt lại mật khẩu</h2>' +
      '<p class="auth-sub">Tạo mật khẩu mới cho <strong>' +
      esc(Auth.user.email) +
      "</strong>.</p>" +
      '<form id="auth-form" data-mode="reset" novalidate>' +
      this.field(
        "password",
        "Mật khẩu mới",
        "password",
        "Tối thiểu 6 ký tự",
        "new-password",
      ) +
      this.field(
        "confirm",
        "Xác nhận mật khẩu mới",
        "password",
        "Nhập lại mật khẩu",
        "new-password",
      ) +
      '<p class="form-status" id="auth-status"></p>' +
      this.submitBtn("Cập nhật mật khẩu") +
      "</form>"
    );
  },
  vResetDone() {
    return (
      '<div class="auth-sent"><span class="auth-sent-ico ok"><i class="fa-solid fa-circle-check"></i></span>' +
      "<h2>Mật khẩu đã được cập nhật</h2><p>Bạn có thể tiếp tục sử dụng website với phiên đăng nhập hiện tại.</p>" +
      '<div class="auth-sent-actions"><button type="button" class="btn btn-primary" data-action="auth-continue">Tiếp tục sử dụng website</button>' +
      '<button type="button" class="btn btn-line" data-action="goto" data-route="account">Về tài khoản</button></div></div>'
    );
  },

  status(type, msg) {
    const s = $("#auth-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  setBusy(on) {
    this.busy = on;
    const b = $("#auth-submit");
    if (!b) return;
    b.disabled = on;
    b.classList.toggle("loading", on);
    const g = document.querySelector("#auth-modal .btn-google");
    if (g) g.disabled = on;
    const labels = {
      login: "Đăng nhập",
      register: "Tạo tài khoản",
      forgot: "Gửi thư khôi phục",
      reset: "Cập nhật mật khẩu",
    };
    b.querySelector(".btn-label").textContent = on
      ? "Đang xử lý…"
      : labels[this.view] || "Gửi";
  },

  async submit() {
    if (this.busy || !Auth.client) return;
    const f = $("#auth-form");
    if (!f) return;
    const mode = f.dataset.mode;
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const email = get("email");
    const errs = {};
    if (mode !== "reset" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      errs.email = "Email chưa hợp lệ.";
    if (mode === "register" && get("name").length < 2)
      errs.name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    if (mode !== "forgot") {
      const p = f.elements.password ? f.elements.password.value : "";
      if (p.length < AUTH_CONFIG.MIN_PASSWORD)
        errs.password =
          "Mật khẩu tối thiểu " + AUTH_CONFIG.MIN_PASSWORD + " ký tự.";
      if (
        (mode === "register" || mode === "reset") &&
        f.elements.confirm.value !== p
      )
        errs.confirm = "Mật khẩu xác nhận chưa khớp.";
    }
    let first = null;
    ["name", "email", "password", "confirm"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first && f.elements[n]) first = f.elements[n];
    });
    if (first) {
      this.status("err", "Vui lòng kiểm tra các trường được đánh dấu.");
      this.notify("Vui lòng kiểm tra các trường được đánh dấu.", "error");
      first.focus();
      return;
    }
    this.setBusy(true);
    try {
      if (mode === "login")
        await this.doLogin(email, f.elements.password.value);
      else if (mode === "register")
        await this.doRegister(get("name"), email, f.elements.password.value);
      else if (mode === "forgot") await this.doForgot(email);
      else if (mode === "reset") await this.doReset(f.elements.password.value);
    } catch (e) {
      this.status("err", Auth.message(e));
      console.warn("[auth] submit:", e && e.code, e && e.message);
    } finally {
      this.setBusy(false);
    }
  },

  async doLogin(email, password) {
    this.status("info", "Đang đăng nhập…");
    this.saveRemember(email);
    const { data, error } = await Auth.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      this.lastLoginEmail = email;
      const m = Auth.message(error);
      this.status("err", m);
      this.notify(m, "error");
      if (error.code === "email_not_confirmed") {
        this.pendingEmail = email;
        const ex = $("#auth-extra");
        if (ex)
          ex.innerHTML =
            '<button type="button" class="btn btn-line btn-sm" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư xác minh</button>';
      }
      return;
    }
    Auth.session = data.session;
    Auth.user = data.user;
    Auth.applyState();
    Toast.show(
      "Đăng nhập thành công. Xin chào " + (Auth.displayName() || email) + "!",
      "success",
    );
    this.finishAuth();
  },
  async doRegister(name, email, password) {
    this.status("info", "Đang tạo tài khoản…");
    const { data, error } = await Auth.client.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: Auth.redirectBase(),
      },
    });
    if (error) {
      const m = Auth.message(error);
      this.status("err", m);
      this.notify(m, "error");
      this.status("err", Auth.message(error));
      return;
    }
    if (data.session) {
      // Dashboard đang TẮT email confirmation → theo đúng phản hồi thật
      Auth.session = data.session;
      Auth.user = data.user;
      Auth.applyState();
      Toast.show("Tạo tài khoản thành công. Xin chào " + name + "!", "success");
      this.finishAuth();
      return;
    }
    // Cần xác minh (kể cả email đã tồn tại - Supabase trả user "mờ hoá", không lộ tài khoản)
    this.pendingEmail = email;
    this.setView("sent", true);
  },
  async doForgot(email) {
    this.status("info", "Đang gửi thư khôi phục…");
    const { error } = await Auth.client.auth.resetPasswordForEmail(email, {
      redirectTo: Auth.redirectBase(),
    });
    if (error) {
      this.notify(
        "Đã gửi thư khôi phục. Kiểm tra hộp thư (cả mục Spam).",
        "success",
      );
      this.status("err", Auth.message(error));
      return;
    }
    this.pendingEmail = email;
    this.setView("forgot-sent", true);
  },
  async doReset(password) {
    this.status("info", "Đang cập nhật mật khẩu…");
    const { data, error } = await Auth.client.auth.updateUser({ password });
    if (error) {
      this.notify(Auth.message(error), "error");
      this.status("err", Auth.message(error));
      return;
    }
    if (data.user) {
      Auth.user = data.user;
      Auth.applyState();
    }
    this.setView("reset-done", true);
    Toast.show("Mật khẩu đã được cập nhật.", "success");
  },

  async google(btn) {
    if (this.busy || !Auth.client) return;
    this.busy = true;
    const label = btn ? btn.querySelector("span") : null;
    const old = label ? label.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.classList.add("loading");
      if (label) label.textContent = "Đang chuyển tới Google…";
    }
    try {
      sessionStorage.setItem("qn_auth_return", location.hash || "#home");
    } catch (e) {}
    const { data, error } = await Auth.client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: Auth.redirectBase(), skipBrowserRedirect: true },
    });
    if (error || !data || !data.url) {
      this.busy = false;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("loading");
        if (label) label.textContent = old;
      }
      const m = Auth.message(
        error || { message: "Không tạo được phiên OAuth." },
      );
      this.status("err", m);
      Toast.show(m, "error");
      return;
    }
    location.assign(data.url);
  },

  finishAuth() {
    const resume = this._resumeCheckout;
    this._resumeCheckout = false;
    this.mascotTeardown();
    Modal.close();
    if (resume && Cart.items.length) Checkout.open();
  },
  onSignedIn() {
    if (this.modalOpen() && this.view !== "reset" && this.view !== "reset-done")
      this.finishAuth();
  },

  renderNav() {
    const box = $("#nav-account");
    if (box) {
      if (!Auth.ready) {
        box.innerHTML =
          '<span class="nav-auth-skeleton" aria-hidden="true"></span>';
      } else if (!Auth.user) {
        box.innerHTML =
          '<button type="button" class="nav-login" data-action="login"><i class="fa-regular fa-user"></i> Đăng nhập</button>';
      } else {
        const name = Auth.displayName();
        box.innerHTML =
          '<button type="button" class="nav-acct-chip" data-action="account-menu" aria-haspopup="true" aria-expanded="' +
          this._menuOpen +
          '">' +
          '<span class="nav-acct-avatar">' +
          esc(Auth.initials()) +
          (Auth.avatarUrl()
            ? '<img class="nav-acct-img" src="' +
              esc(Auth.avatarUrl()) +
              '" alt="" decoding="async">'
            : "") +
          "</span>" +
          '<span class="nav-acct-name">' +
          esc(name) +
          "</span>" +
          '<i class="fa-solid fa-chevron-down"></i></button>' +
          '<div class="nav-acct-menu' +
          (this._menuOpen ? " open" : "") +
          '" role="menu">' +
          '<div class="nav-acct-head"><strong>' +
          esc(name) +
          "</strong><span>" +
          esc(Auth.user.email) +
          "</span></div>" +
          '<button type="button" role="menuitem" data-action="goto" data-route="account"><i class="fa-regular fa-user"></i> Tài khoản của tôi</button>' +
          '<button type="button" role="menuitem" data-action="account-edit-nav"><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa hồ sơ</button>' +
          '<button type="button" role="menuitem" class="nav-acct-out" data-action="auth-signout"><i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng xuất</button>' +
          "</div>";
      }
    }
    const mm = $("#mm-auth-btn");
    if (mm) {
      if (Auth.ready && Auth.user) {
        mm.dataset.action = "goto";
        mm.dataset.route = "account";
        mm.innerHTML = '<i class="fa-regular fa-user"></i> Tài khoản của tôi';
      } else {
        mm.dataset.action = "login";
        delete mm.dataset.route;
        mm.innerHTML = '<i class="fa-regular fa-user"></i> Đăng nhập / Đăng ký';
      }
    }
  },
  toggleMenu() {
    this._menuOpen = !this._menuOpen;
    this.renderNav();
  },
  closeMenu() {
    if (this._menuOpen) {
      this._menuOpen = false;
      this.renderNav();
    }
  },
  /* ---------- PHASE 2: mascot + chuyển form + ghi nhớ email ---------- */
  notify(msg, type) {
    const now = Date.now();
    if (
      this._lastToast &&
      this._lastToast.msg === msg &&
      now - this._lastToast.t < 2500
    )
      return;
    this._lastToast = { msg: msg, t: now };
    Toast.show(msg, type);
  },
  loadRemember() {
    try {
      return localStorage.getItem(this.rememberKey);
    } catch (e) {
      return null;
    }
  },
  saveRemember(email) {
    const box = $("#auth-remember");
    if (!box) return;
    try {
      localStorage.setItem(this.rememberKey, box.checked ? email : "");
    } catch (e) {}
  },
  captureDraft() {
    const f = $("#auth-form");
    if (!f) return;
    ["name", "email", "password", "confirm"].forEach((n) => {
      if (f.elements[n]) this._draft[n] = f.elements[n].value;
    });
    const em = f.elements.email && f.elements.email.value.trim();
    if (em) this.lastLoginEmail = em;
  },
  mascotState(state) {
    const m = $("#auth-modal .auth-mascot");
    if (m) {
      m.classList.toggle("is-peek", state === "peek");
      m.classList.toggle("is-cover", state === "cover");
      m.classList.toggle("is-reveal", state === "reveal");
    }
  },
  mascotSync() {
    const root = $("#auth-modal");
    if (!root) return;
    const a = document.activeElement;
    const field =
      a && a.closest
        ? a.closest(
            '.co-field[data-field="password"], .co-field[data-field="confirm"]',
          )
        : null;
    if (field && root.contains(field)) {
      const inp = field.querySelector("input");
      this.mascotState(inp && inp.type === "text" ? "reveal" : "cover");
      return;
    }
    if (
      a &&
      root.contains(a) &&
      a.matches &&
      a.matches('#auth-form input:not([type="checkbox"])')
    ) {
      this.mascotState("peek");
      return;
    }
    this.mascotState("idle");
  },
  onTypeChange(inp) {
    const field = inp.closest(".co-field");
    if (!field || ["password", "confirm"].indexOf(field.dataset.field) < 0)
      return;
    this._obsSawToggle = true;
    const shown = inp.type === "text";
    const btn = field.querySelector(".auth-eye");
    if (btn) {
      // Đặt giá trị tuyệt đối (idempotent) — không toggle đúp với handler sẵn có
      btn.setAttribute("aria-pressed", String(shown));
      btn.setAttribute("aria-label", shown ? "Ẩn mật khẩu" : "Hiện mật khẩu");
      const i = btn.querySelector("i");
      if (i)
        i.className = shown ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
    }
    this.mascotState(shown ? "reveal" : "cover");
  },
  mascotWatch() {
    this.mascotUnwatch();
    const root = $("#auth-modal");
    if (!root || typeof MutationObserver === "undefined") return;
    this._mascotObs = new MutationObserver((muts) => {
      muts.forEach((m) => {
        if (m.attributeName === "type" && m.target.tagName === "INPUT")
          this.onTypeChange(m.target);
      });
    });
    this._mascotObs.observe(root, {
      subtree: true,
      attributes: true,
      attributeFilter: ["type"],
    });
  },
  mascotUnwatch() {
    if (this._mascotObs) {
      this._mascotObs.disconnect();
      this._mascotObs = null;
    }
  },
  mascotTeardown() {
    this.mascotUnwatch();
    clearTimeout(this._vTimer);
    clearTimeout(this._hTimer);
    this._switching = false;
    this._draft = {}; // xóa mật khẩu nháp trong RAM khi đóng modal
    const m = $("#auth-modal .auth-mascot");
    if (m) m.classList.remove("is-peek", "is-cover", "is-reveal");
  },
  mascotInit() {
    if (this._mascotWired) return; // đăng ký MỘT lần — không lặp listener
    this._mascotWired = true;
    document.addEventListener("focusin", (e) => {
      if (!this.modalOpen()) return;
      const root = $("#auth-modal");
      if (root && root.contains(e.target)) this.mascotSync();
      else this.mascotState("idle");
    });
    document.addEventListener("focusout", (e) => {
      if (!this.modalOpen()) return;
      const to = e.relatedTarget;
      // relatedTarget null (Safari không focus nút khi click): GIỮ trạng thái,
      // MutationObserver sẽ đồng bộ ngay khi type đổi sau click.
      if (to && !$("#auth-modal").contains(to)) this.mascotState("idle");
    });
    // Fallback nút mắt: chỉ tự đổi type nếu handler sẵn có (events.js) KHÔNG đổi.
    // Cờ _obsSawToggle do observer đặt trong microtask (chạy trước setTimeout) → không toggle đúp.
    document.addEventListener(
      "click",
      (e) => {
        const btn = e.target.closest ? e.target.closest(".auth-eye") : null;
        if (!btn || !this.modalOpen() || !$("#auth-modal").contains(btn))
          return;
        const inp = document.getElementById(btn.dataset.target || "");
        if (!inp) return;
        this._obsSawToggle = false;
        setTimeout(() => {
          if (this._obsSawToggle || !inp.isConnected) return;
          inp.type = inp.type === "password" ? "text" : "password";
        }, 0);
      },
      true,
    );
    // Dọn dẹp khi modal đóng (Modal.close gỡ class .open khỏi #modal-root)
    const root = $("#modal-root");
    if (root && typeof MutationObserver !== "undefined") {
      this._rootObs = new MutationObserver(() => {
        if (!root.classList.contains("open") || !$("#auth-modal"))
          this.mascotTeardown();
      });
      this._rootObs.observe(root, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
  },
};
