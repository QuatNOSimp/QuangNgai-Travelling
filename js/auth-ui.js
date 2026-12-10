"use strict";
/* ---------- PHASE 5: AUTH UI (modal dùng chung + navbar) ---------- */
const AuthUI = {
  view: "login",
  busy: false,
  pendingEmail: "",
  lastLoginEmail: "",
  _resumeCheckout: false,
  _menuOpen: false,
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
    this._resumeCheckout = !!$("#checkout-form"); // mở auth từ checkout → quay lại checkout sau khi đăng nhập
    this.view = view || "login";
    Modal.open(
      '<div class="auth-modal" id="auth-modal">' +
        '<div class="auth-head"><span class="auth-logo"><i class="fa-solid fa-mountain-sun"></i></span>' +
        "<div><strong>QUẢNG NGÃI</strong><em>Tài khoản du lịch của bạn</em></div></div>" +
        '<div id="auth-body">' +
        this.body() +
        "</div></div>",
    );
    this.focusFirst();
    Translator.scheduleRefresh();
  },
  setView(v) {
    if (!this.modalOpen()) return this.open(v);
    this.view = v;
    const b = $("#auth-body");
    if (b) {
      b.innerHTML = this.body();
      this.focusFirst();
      Translator.scheduleRefresh();
    }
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
          '" aria-label="Hiện/ẩn mật khẩu"><i class="fa-regular fa-eye"></i></button>'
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
  vLogin() {
    return (
      this.tabs("login") +
      '<form id="auth-form" data-mode="login" novalidate>' +
      this.field(
        "email",
        "Email",
        "email",
        "ban@email.com",
        "email",
        this.lastLoginEmail,
      ) +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "••••••••",
        "current-password",
      ) +
      '<div class="auth-links-row"><button type="button" class="btn-link" data-action="auth-view" data-view="forgot">Quên mật khẩu?</button></div>' +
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
      this.field("name", "Họ và tên", "text", "Nguyễn Văn A", "name") +
      this.field("email", "Email", "email", "ban@email.com", "email") +
      this.field(
        "password",
        "Mật khẩu",
        "password",
        "Tối thiểu 6 ký tự",
        "new-password",
      ) +
      this.field(
        "confirm",
        "Nhập lại mật khẩu",
        "password",
        "Nhập lại mật khẩu",
        "new-password",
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
        this.lastLoginEmail,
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
    const { data, error } = await Auth.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      this.lastLoginEmail = email; // giữ email, không reset form
      this.status("err", Auth.message(error));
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
    this.setView("sent");
  },
  async doForgot(email) {
    this.status("info", "Đang gửi thư khôi phục…");
    const { error } = await Auth.client.auth.resetPasswordForEmail(email, {
      redirectTo: Auth.redirectBase(),
    });
    if (error) {
      this.status("err", Auth.message(error));
      return;
    }
    this.pendingEmail = email;
    this.setView("forgot-sent"); // thông báo trung tính, không tiết lộ tài khoản tồn tại hay không
  },
  async doReset(password) {
    this.status("info", "Đang cập nhật mật khẩu…");
    const { data, error } = await Auth.client.auth.updateUser({ password });
    if (error) {
      this.status("err", Auth.message(error));
      return;
    }
    if (data.user) {
      Auth.user = data.user;
      Auth.applyState();
    }
    this.setView("reset-done");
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
    Modal.close();
    if (resume && Cart.items.length) Checkout.open(); // draft còn nguyên trong RAM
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
};
