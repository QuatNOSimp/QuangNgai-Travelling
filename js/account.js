"use strict";
/* ---------- PHASE 5: PAGE ACCOUNT (#account) ---------- */
const AccountPage = {
  title: "Tài khoản",
  el: null,
  editing: false,
  saving: false,
  pendingEdit: false,
  _pwBusy: false,
  _pwMsg: null,

  build(el) {
    this.el = el;
    this.render();
  },
  onShow() {
    this.render();
    if (this.pendingEdit && Auth.user) {
      this.pendingEdit = false;
      this.startEdit();
    }
    if (
      Auth.user &&
      !Auth.profile &&
      !Auth.profileLoading &&
      !Auth.profileError
    )
      Auth.ensureProfile();
  },

  render() {
    const el = this.el || $("#page-account");
    if (!el) return;
    if (Auth.disabled) {
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="acct-gate-ico"><i class="fa-solid fa-triangle-exclamation"></i></span><h2>Hệ thống tài khoản chưa sẵn sàng</h2><p>' +
        (Auth.configured()
          ? "Không tải được thư viện Supabase (cần Internet). Tải lại trang để thử."
          : "Quản trị cần thêm SUPABASE_URL và SUPABASE_ANON_KEY vào APP_KEYS trong index.html.") +
        '</p><button type="button" class="btn btn-dark" data-action="retry-boot"><i class="fa-solid fa-rotate-left"></i> Tải lại</button></div></div>';
      return;
    }
    if (!Auth.ready) {
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="ml-spin"></span><p>Đang kiểm tra phiên đăng nhập…</p></div></div>';
      return;
    }
    if (!Auth.user) {
      this.editing = false;
      el.innerHTML =
        '<div class="container"><div class="acct-gate"><span class="acct-gate-ico"><i class="fa-solid fa-user-lock"></i></span><h2>Khu vực tài khoản</h2><p>Đăng nhập để quản lý hồ sơ, địa chỉ nhận hàng và bảo mật. Bạn vẫn có thể đặt hàng không cần tài khoản.</p><div class="acct-gate-actions"><button type="button" class="btn btn-primary" data-action="login"><i class="fa-regular fa-user"></i> Đăng nhập</button><button type="button" class="btn btn-line" data-action="auth-register">Tạo tài khoản</button></div></div></div>';
      Translator.scheduleRefresh();
      return;
    }
    const u = Auth.user,
      name = Auth.displayName(),
      verified = !!u.email_confirmed_at;
    const provs = Auth.providers();
    const chips =
      (Auth.isEmailAccount()
        ? '<span class="acct-prov"><i class="fa-regular fa-envelope"></i> Email</span>'
        : "") +
      (provs.indexOf("google") >= 0
        ? '<span class="acct-prov"><i class="fa-brands fa-google"></i> Google</span>'
        : "") +
      '<span class="acct-prov"><i class="fa-regular fa-calendar"></i> Tham gia ' +
      esc(new Date(u.created_at).toLocaleDateString("vi-VN")) +
      "</span>";
    el.innerHTML =
      '<div class="acct-hero"><div class="container acct-hero-inner">' +
      '<span class="acct-avatar">' +
      esc(Auth.initials()) +
      "</span>" +
      '<div class="acct-hero-main"><span class="kicker kicker--light">Tài khoản</span><h1>Xin chào, ' +
      esc(name) +
      "!</h1>" +
      '<p class="acct-email"><i class="fa-regular fa-envelope"></i> ' +
      esc(u.email) +
      (verified
        ? ' <span class="acct-verify ok"><i class="fa-solid fa-circle-check"></i> Đã xác minh</span>'
        : ' <span class="acct-verify no"><i class="fa-solid fa-circle-exclamation"></i> Chưa xác minh</span>') +
      '</p><div class="acct-provs">' +
      chips +
      "</div></div>" +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="auth-signout"><i class="fa-solid fa-arrow-right-from-bracket"></i> Đăng xuất</button>' +
      "</div></div>" +
      (verified
        ? ""
        : '<div class="container"><div class="acct-verify-banner"><i class="fa-solid fa-envelope-circle-check"></i><div><strong>Email chưa được xác minh.</strong> Mở thư chúng tôi đã gửi tới ' +
          esc(u.email) +
          " (kiểm tra cả Spam) để bảo vệ tài khoản.</div>" +
          '<button type="button" class="btn btn-dark btn-sm" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư</button></div></div>') +
      '<div class="page-body"><div class="container acct-grid">' +
      this.profileCard() +
      this.securityCard() +
      "</div></div>";
    Reveal.bind(el);
    Translator.scheduleRefresh();
  },

  profileCard() {
    const head =
      '<h3><i class="fa-solid fa-address-card"></i> Hồ sơ cá nhân</h3>';
    if (Auth.profileError) {
      const map = {
        missing: [
          "Bảng hồ sơ chưa được khởi tạo",
          "Chạy SQL tạo bảng public.profiles trong Supabase Dashboard → SQL Editor.",
        ],
        schema: [
          "Bảng profiles thiếu cột",
          "Chạy ALTER TABLE bổ sung full_name / phone / address / ward / updated_at rồi tải lại trang.",
        ],
        grants: [
          "Thiếu quyền truy cập bảng (GRANT)",
          "RLS có thể đã đúng, nhưng role authenticated chưa được GRANT SELECT/INSERT/UPDATE trên public.profiles.",
        ],
        denied: [
          "RLS đang từ chối thao tác",
          "Thường do thiếu policy INSERT (bắt buộc WITH CHECK) hoặc policy UPDATE sai điều kiện. Kiểm tra pg_policies.",
        ],
        network: [
          "Chưa tải được hồ sơ",
          "Kiểm tra kết nối Internet rồi thử lại.",
        ],
      };
      const m = map[Auth.profileError] || map.network;
      const info = Auth.profileErrorInfo;
      return (
        '<div class="acct-card">' +
        head +
        '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> <strong>' +
        m[0] +
        ".</strong> " +
        m[1] +
        "</div>" +
        (info && info.code
          ? '<p class="acct-hint"><i class="fa-solid fa-bug"></i> Chi tiết kỹ thuật: <code>' +
            esc(info.code) +
            "</code> - " +
            esc(info.message) +
            "</p>"
          : "") +
        '<button type="button" class="btn btn-line btn-sm acct-retry" data-action="account-retry-profile"><i class="fa-solid fa-rotate-left"></i> Thử lại</button></div>'
      );
    }
    if (Auth.profileLoading && !Auth.profile) {
      return (
        '<div class="acct-card">' +
        head +
        '<div class="acct-skel"></div><div class="acct-skel"></div><div class="acct-skel"></div><div class="acct-skel"></div><p class="acct-hint">Đang tải hồ sơ…</p></div>'
      );
    }
    const p = Auth.profile || {};
    if (this.editing) {
      const f = (id, label, val, ph, type) =>
        '<div class="co-field" data-field="' +
        id +
        '"><label for="pf-' +
        id +
        '">' +
        label +
        '</label><input id="pf-' +
        id +
        '" name="' +
        id +
        '" type="' +
        (type || "text") +
        '" value="' +
        esc(val || "") +
        '" placeholder="' +
        ph +
        '"><span class="co-err" data-err="' +
        id +
        '"></span></div>';
      return (
        '<div class="acct-card"><h3><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa hồ sơ</h3><form id="profile-form" novalidate>' +
        f("full_name", "Họ và tên *", p.full_name, "Nguyễn Văn A") +
        f("phone", "Số điện thoại", p.phone, "09xx xxx xxx", "tel") +
        f(
          "address",
          "Địa chỉ nhận hàng",
          p.address,
          "Số nhà, đường, thôn/tổ…",
        ) +
        f("ward", "Phường / Xã", p.ward, "VD: Phường Kon Tum") +
        '<p class="form-status" id="profile-status"></p>' +
        '<div class="acct-form-actions"><button type="submit" id="profile-save-btn" class="btn btn-primary cf-submit"><i class="fa-solid fa-floppy-disk btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i><span class="btn-label">Lưu thay đổi</span></button>' +
        '<button type="button" class="btn btn-line" data-action="account-cancel">Hủy</button></div></form></div>'
      );
    }
    const row = (icon, label, val) =>
      '<div class="fact"><i class="fa-solid ' +
      icon +
      '"></i><div><span>' +
      label +
      "</span><strong>" +
      esc(val || "Chưa cập nhật") +
      "</strong></div></div>";
    return (
      '<div class="acct-card"><div class="acct-card-head">' +
      head +
      '<button type="button" class="btn btn-line btn-sm" data-action="account-edit"><i class="fa-regular fa-pen-to-square"></i> Chỉnh sửa</button></div>' +
      row("fa-user", "Họ và tên", p.full_name) +
      row("fa-phone", "Số điện thoại", p.phone) +
      row("fa-location-dot", "Địa chỉ nhận hàng", p.address) +
      row("fa-map-pin", "Phường / Xã", p.ward) +
      '<p class="acct-hint"><i class="fa-solid fa-circle-info"></i> Thông tin này dùng để tự điền khi đặt hàng. Email đăng nhập do Supabase Auth quản lý.</p></div>'
    );
  },

  securityCard() {
    const head =
      '<h3><i class="fa-solid fa-shield-halved"></i> Bảo mật tài khoản</h3>';
    if (!Auth.isEmailAccount()) {
      return (
        '<div class="acct-card">' +
        head +
        '<div class="co-warn"><i class="fa-brands fa-google"></i> Tài khoản đăng nhập bằng Google. Mật khẩu do Google quản lý - website không thể đổi mật khẩu Google giúp bạn. Hãy quản lý tại myaccount.google.com.</div></div>'
      );
    }
    const pw = (id, label) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="' +
      id +
      '">' +
      label +
      '</label><div class="auth-input-wrap"><input id="' +
      id +
      '" name="' +
      id +
      '" type="password" autocomplete="new-password" placeholder="••••••••">' +
      '<button type="button" class="auth-eye" data-action="auth-toggle-pass" data-target="' +
      id +
      '" aria-label="Hiện/ẩn mật khẩu"><i class="fa-regular fa-eye"></i></button></div><span class="co-err" data-err="' +
      id +
      '"></span></div>';
    const msg = this._pwMsg;
    this._pwMsg = null;
    return (
      '<div class="acct-card">' +
      head +
      '<form id="password-form" novalidate>' +
      pw("acct-pass", "Mật khẩu mới") +
      pw("acct-pass2", "Xác nhận mật khẩu mới") +
      '<p class="form-status' +
      (msg ? " " + msg.type : "") +
      '" id="acct-pass-status">' +
      (msg ? esc(msg.text) : "") +
      "</p>" +
      '<button type="submit" id="acct-pass-btn" class="btn btn-dark cf-submit"><i class="fa-solid fa-key btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i><span class="btn-label">Cập nhật mật khẩu</span></button></form></div>'
    );
  },

  startEdit() {
    if (!Auth.user) return;
    if (!Auth.profile) {
      Toast.show("Hồ sơ đang tải, vui lòng đợi giây lát.", "info");
      Auth.ensureProfile();
      return;
    }
    this.editing = true;
    this.render();
    const f = $("#pf-full_name");
    if (f) f.focus();
  },
  cancelEdit() {
    this.editing = false;
    this.render();
  },
  reloadProfile() {
    Auth.profile = null;
    Auth.profileError = null;
    Auth._profilePromise = null;
    Auth.ensureProfile();
  },

  async save() {
    if (this.saving || !Auth.user) return;
    const f = $("#profile-form");
    if (!f) return;
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const v = {
      full_name: get("full_name"),
      phone: get("phone"),
      address: get("address"),
      ward: get("ward"),
    };
    const errs = {};
    if (v.full_name.length < 2)
      errs.full_name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    if (v.phone && !/^(?:0|\+84)\d{9,10}$/.test(v.phone.replace(/[\s.-]/g, "")))
      errs.phone = "SĐT chưa hợp lệ (VD: 0912345678).";
    let first = null;
    ["full_name", "phone", "address", "ward"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first) first = f.elements[n];
    });
    if (first) {
      const s = $("#profile-status");
      if (s) {
        s.className = "form-status err";
        s.textContent = "Vui lòng kiểm tra các trường được đánh dấu.";
      }
      first.focus();
      return;
    }
    this.saving = true;
    const b = $("#profile-save-btn");
    if (b) {
      b.disabled = true;
      b.classList.add("loading");
      b.querySelector(".btn-label").textContent = "Đang lưu…";
    }
    try {
      await Auth.updateProfile(v);
      this.editing = false;
      Toast.show("Đã lưu hồ sơ cá nhân.", "success");
      Auth.applyState(); // render lại trang + navbar với dữ liệu mới
    } catch (e) {
      const s = $("#profile-status");
      if (s) {
        s.className = "form-status err";
        s.textContent = Auth.dbMessage(e);
      }
      console.warn("[auth] update profile:", e && e.code, e && e.message);
    } finally {
      this.saving = false;
      const bb = $("#profile-save-btn");
      if (bb) {
        bb.disabled = false;
        bb.classList.remove("loading");
        bb.querySelector(".btn-label").textContent = "Lưu thay đổi";
      }
    }
  },

  async changePassword() {
    if (this._pwBusy || !Auth.client || !Auth.user) return;
    const f = $("#password-form");
    if (!f) return;
    const p = f.elements["acct-pass"].value,
      p2 = f.elements["acct-pass2"].value;
    const errs = {};
    if (p.length < AUTH_CONFIG.MIN_PASSWORD)
      errs["acct-pass"] =
        "Mật khẩu tối thiểu " + AUTH_CONFIG.MIN_PASSWORD + " ký tự.";
    if (p2 !== p) errs["acct-pass2"] = "Mật khẩu xác nhận chưa khớp.";
    let first = null;
    ["acct-pass", "acct-pass2"].forEach((n) => {
      const w = f.querySelector('[data-field="' + n + '"]');
      const e = f.querySelector('[data-err="' + n + '"]');
      if (w) w.classList.toggle("invalid", !!errs[n]);
      if (e) e.textContent = errs[n] || "";
      if (errs[n] && !first) first = f.elements[n];
    });
    const st = $("#acct-pass-status");
    if (first) {
      if (st) {
        st.className = "form-status err";
        st.textContent = "Vui lòng kiểm tra các trường được đánh dấu.";
      }
      first.focus();
      return;
    }
    this._pwBusy = true;
    const b = $("#acct-pass-btn");
    if (b) {
      b.disabled = true;
      b.classList.add("loading");
      b.querySelector(".btn-label").textContent = "Đang cập nhật…";
    }
    try {
      const { error } = await Auth.client.auth.updateUser({ password: p });
      if (error) throw error;
      this._pwMsg = {
        type: "ok",
        text: "Mật khẩu đã được cập nhật thành công.",
      };
      Toast.show("Đã đổi mật khẩu tài khoản.", "success");
      this.render();
    } catch (e) {
      if (st) {
        st.className = "form-status err";
        st.textContent = Auth.message(e);
      }
      console.warn("[auth] updateUser:", e && e.code, e && e.message);
    } finally {
      this._pwBusy = false;
      const bb = $("#acct-pass-btn");
      if (bb) {
        bb.disabled = false;
        bb.classList.remove("loading");
        bb.querySelector(".btn-label").textContent = "Cập nhật mật khẩu";
      }
    }
  },
};
