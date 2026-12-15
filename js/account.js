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
  _pwBusy: false,
  _pwMsg: null,
  _avatarFile: null,
  _avatarPreview: null,
  _avatarBusy: false,
  _avatarMsg: null,
  _fileInput: null,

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
      this.cancelAvatar(true);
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
      '<div class="acct-hero">' +
      this.heroDecor() +
      '<div class="container acct-hero-inner">' +
      '<span class="acct-avatar">' +
      esc(Auth.initials()) +
      (Auth.avatarUrl()
        ? '<img class="acct-avatar-img" src="' +
          esc(Auth.avatarUrl()) +
          '" alt="Ảnh đại diện của ' +
          esc(name) +
          '" decoding="async">'
        : "") +
      '<button type="button" class="acct-avatar-edit" data-action="account-avatar" aria-label="Đổi ảnh đại diện" title="Đổi ảnh đại diện"><i class="fa-solid fa-camera"></i></button>' +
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
      this.avatarPanel() +
      (verified
        ? ""
        : '<div class="container"><div class="acct-verify-banner"><i class="fa-solid fa-envelope-circle-check"></i><div><strong>Email chưa được xác minh.</strong> Mở thư chúng tôi đã gửi tới ' +
          esc(u.email) +
          " (kiểm tra cả Spam) để bảo vệ tài khoản.</div>" +
          '<button type="button" class="btn btn-dark btn-sm" data-action="auth-resend"><i class="fa-solid fa-paper-plane"></i> Gửi lại thư</button></div></div>') +
      '<div class="page-body"><div class="container acct-grid">' +
      this.profileCard() +
      this.securityCard() +
      '</div><div class="container acct-sections">' +
      this.favoritesSection() +
      this.achievementsSection() +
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
  /* ---------- PHASE 1 REDESIGN: trang trí hero + yêu thích + thành tích ---------- */
  heroDecor() {
    // Trang trí thuần SVG/CSS: contour, núi, đường mòn, lá, mây. Không ảnh, không tương tác.
    return (
      '<div class="acct-hero-bg" aria-hidden="true">' +
      '<svg class="acct-topo" viewBox="0 0 1440 460" preserveAspectRatio="xMidYMax slice" focusable="false">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.1">' +
      '<path d="M-40 120 C 200 90 420 150 660 128 S 1100 80 1480 118" opacity=".12"/>' +
      '<path d="M-40 170 C 220 140 430 200 680 176 S 1120 128 1480 168" opacity=".14"/>' +
      '<path d="M-40 224 C 240 196 450 252 700 228 S 1140 180 1480 220" opacity=".12"/>' +
      '<path d="M-40 282 C 260 256 470 308 720 284 S 1160 236 1480 276" opacity=".14"/>' +
      '<path d="M-40 342 C 280 318 490 366 740 344 S 1180 296 1480 336" opacity=".12"/>' +
      '<ellipse cx="1180" cy="118" rx="60" ry="26" opacity=".14"/>' +
      '<ellipse cx="1180" cy="118" rx="95" ry="42" opacity=".11"/>' +
      '<ellipse cx="1180" cy="118" rx="135" ry="60" opacity=".08"/>' +
      "</g>" +
      '<path class="acct-ridge r2" d="M0 396 L110 330 250 388 400 316 545 392 700 336 860 396 1020 334 1180 394 1310 350 1440 398 L1440 460 0 460 Z"/>' +
      '<path class="acct-ridge r1" d="M0 428 L150 372 310 422 470 362 630 426 790 380 950 432 1110 376 1270 428 1440 392 L1440 460 0 460 Z"/>' +
      '<path class="acct-trail" d="M70 428 C 240 396 330 318 520 330 S 800 392 960 344 S 1180 262 1316 292" fill="none"/>' +
      '<g class="acct-trail-pin"><circle class="acct-pin-pulse" cx="1316" cy="292" r="9"/><circle cx="1316" cy="292" r="4.5"/></g>' +
      "</svg>" +
      '<span class="acct-cloud c1"></span><span class="acct-cloud c2"></span>' +
      '<svg class="acct-leaf l1" viewBox="0 0 40 40" focusable="false"><path class="leaf-body" d="M20 2 C31 10 34 24 20 38 C6 24 9 10 20 2 Z"/><path class="leaf-vein" d="M20 8 L20 32"/></svg>' +
      '<svg class="acct-leaf l2" viewBox="0 0 40 40" focusable="false"><path class="leaf-body" d="M20 2 C31 10 34 24 20 38 C6 24 9 10 20 2 Z"/><path class="leaf-vein" d="M20 8 L20 32"/></svg>' +
      '<span class="acct-glow"></span>' +
      "</div>"
    );
  },

  favoritesSection() {
    // Đọc từ nguồn yêu thích HIỆN CÓ (Favorites - localStorage demo). Không tạo dữ liệu giả.
    const ids = (typeof Favorites !== "undefined" && Favorites.list) || [];
    const dests = Store.data
      ? ids.map((id) => Store.dest(id)).filter(Boolean)
      : [];
    const head =
      '<div class="acct-sec-head"><div><span class="kicker">Bộ sưu tập của bạn</span><h2>Địa điểm yêu thích</h2></div>' +
      (dests.length
        ? '<span class="acct-count"><i class="fa-solid fa-heart"></i> ' +
          dests.length +
          " địa điểm</span>"
        : "") +
      "</div>";
    if (!dests.length)
      return (
        '<section class="acct-favs" data-reveal aria-label="Địa điểm yêu thích">' +
        head +
        '<div class="acct-fav-empty">' +
        '<svg class="acct-empty-art" viewBox="0 0 120 84" aria-hidden="true" focusable="false">' +
        '<rect x="8" y="14" width="104" height="62" rx="8"/>' +
        '<path class="ae-fold" d="M42 14v62M78 14v62"/>' +
        '<path class="ae-trail" d="M22 62 C 38 44 54 58 66 42 S 92 30 98 34"/>' +
        '<circle class="ae-pin" cx="98" cy="34" r="4"/>' +
        '<path class="ae-heart" d="M60 30c-2-5-9-4-9 1 0 4 5 6 9 10 4-4 9-6 9-10 0-5-7-6-9-1z"/>' +
        "</svg>" +
        "<h3>Chưa có địa điểm yêu thích</h3>" +
        "<p>Mở một địa điểm bất kỳ và bấm “Lưu yêu thích” để gom những nơi bạn muốn đến vào đây.</p>" +
        '<button type="button" class="btn btn-dark" data-action="goto" data-route="explore"><i class="fa-solid fa-compass"></i> Khám phá địa điểm</button>' +
        "</div></section>"
      );
    return (
      '<section class="acct-favs" data-reveal aria-label="Địa điểm yêu thích">' +
      head +
      '<div class="acct-fav-grid">' +
      dests.map((d) => this.favCard(d)).join("") +
      "</div>" +
      '<p class="acct-hint"><i class="fa-solid fa-circle-info"></i> Danh sách yêu thích đang lưu trên trình duyệt này (demo), chưa đồng bộ theo tài khoản.</p>' +
      "</section>"
    );
  },

  favCard(d) {
    const cats = d.categories
      .slice(0, 2)
      .map((c) => Store.catName(c))
      .join(" · ");
    return (
      '<article class="acct-fav-card">' +
      '<button type="button" class="afc-media" data-action="open-destination" data-id="' +
      esc(d.id) +
      '" aria-label="Xem ' +
      esc(d.name) +
      '">' +
      '<img src="' +
      esc(Store.img(d)) +
      '" alt="' +
      esc(d.images[0] ? d.images[0].alt : d.name) +
      '" loading="lazy" decoding="async">' +
      '<span class="afc-grad"></span>' +
      Tpl.regionBadge(d.region) +
      "</button>" +
      '<div class="afc-body"><span class="afc-cats">' +
      esc(cats) +
      "</span>" +
      '<h3><button type="button" data-action="open-destination" data-id="' +
      esc(d.id) +
      '">' +
      esc(d.name) +
      "</button></h3>" +
      '<p class="afc-addr"><i class="fa-solid fa-location-dot"></i> ' +
      esc(d.address.commune || Store.regionName(d.region)) +
      "</p>" +
      '<div class="afc-foot">' +
      '<button type="button" class="btn-link" data-action="open-destination" data-id="' +
      esc(d.id) +
      '">Xem chi tiết <i class="fa-solid fa-arrow-right"></i></button>' +
      '<button type="button" class="afc-remove" data-action="fav-toggle" data-id="' +
      esc(d.id) +
      '" aria-label="Bỏ yêu thích ' +
      esc(d.name) +
      '"><i class="fa-solid fa-heart-crack"></i> Bỏ lưu</button>' +
      "</div></div></article>"
    );
  },

  achievementsSection() {
    // Khu vực GIỚI THIỆU tính năng tương lai — không đọc/ghi dữ liệu thành tích, không tiến độ giả.
    const badges = [
      ["fa-leaf", "Nature Explorer", "Nhà thám hiểm thiên nhiên"],
      ["fa-umbrella-beach", "Beach Lover", "Người yêu biển đảo"],
      ["fa-mountain-sun", "Mountain Explorer", "Chinh phục núi rừng"],
      ["fa-drum", "Culture Lover", "Bạn của văn hóa bản địa"],
      ["fa-compass", "Quảng Ngãi Discoverer", "Người khám phá Quảng Ngãi"],
    ];
    return (
      '<section class="acct-badges" data-reveal aria-label="Thành tích du lịch (sắp ra mắt)">' +
      '<div class="acct-sec-head"><div><span class="kicker">Sắp ra mắt</span><h2>Thành tích du lịch</h2></div>' +
      '<span class="acct-soon"><i class="fa-regular fa-clock"></i> Tính năng đang phát triển</span></div>' +
      '<p class="acct-badges-note">Bản xem trước các huy hiệu dự kiến — hệ thống chưa ghi nhận chuyến đi hay chấm điểm cho bạn.</p>' +
      '<div class="acct-badge-grid">' +
      badges
        .map(
          (b) =>
            '<div class="acct-badge" aria-label="' +
            esc(b[2]) +
            ' — sắp ra mắt">' +
            '<span class="ab-medal"><i class="fa-solid ' +
            b[0] +
            '"></i><span class="ab-lock"><i class="fa-solid fa-lock"></i></span></span>' +
            "<strong>" +
            esc(b[2]) +
            "</strong><em>" +
            esc(b[1]) +
            "</em></div>",
        )
        .join("") +
      "</div></section>"
    );
  },
  /* ---------- PHASE 2: AVATAR (chọn ảnh → preview → upload → đồng bộ) ---------- */
  avatarPanel() {
    if (!this._avatarPreview || !Auth.user) return "";
    const f = this._avatarFile;
    const size = f ? (f.size / 1024 / 1024).toFixed(2) + " MB" : "";
    const msg = this._avatarMsg;
    const busy = this._avatarBusy;
    return (
      '<div class="container"><div class="acct-avatar-panel" id="acct-avatar-panel">' +
      '<span class="aap-preview"><img src="' +
      esc(this._avatarPreview) +
      '" alt="Xem trước ảnh đại diện"></span>' +
      '<div class="aap-main"><strong>Xem trước ảnh đại diện</strong>' +
      '<span class="aap-meta">' +
      esc(f ? f.name : "") +
      (size ? " · " + size : "") +
      "</span>" +
      '<p class="form-status' +
      (msg ? " " + msg.type : "") +
      '" id="acct-avatar-status">' +
      (msg ? esc(msg.text) : "") +
      "</p></div>" +
      '<div class="aap-actions">' +
      '<button type="button" id="acct-avatar-save" class="btn btn-primary cf-submit' +
      (busy ? " loading" : "") +
      '" data-action="avatar-confirm"' +
      (busy ? " disabled" : "") +
      '><i class="fa-solid fa-floppy-disk btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i><span class="btn-label">' +
      (busy ? "Đang tải lên…" : "Lưu ảnh đại diện") +
      "</span></button>" +
      '<button type="button" class="btn btn-line" data-action="avatar-cancel"' +
      (busy ? " disabled" : "") +
      ">Hủy</button>" +
      "</div></div></div>"
    );
  },

  pickAvatar() {
    if (!Auth.user) return;
    if (this._avatarBusy) {
      Toast.show("Đang tải ảnh lên, vui lòng đợi.", "info");
      return;
    }
    let inp = this._fileInput;
    if (!inp || !inp.isConnected) {
      // input ẩn đặt ở body để sống sót qua các lần render lại của trang
      inp = document.createElement("input");
      inp.type = "file";
      inp.id = "acct-avatar-file";
      inp.accept = "image/jpeg,image/png";
      inp.hidden = true;
      inp.setAttribute("data-change", "avatar-file");
      document.body.appendChild(inp);
      this._fileInput = inp;
    }
    inp.value = ""; // cho phép chọn lại cùng một file
    inp.click();
  },

  async onAvatarFile(inp) {
    const file = inp.files && inp.files[0];
    inp.value = "";
    if (!file || !Auth.user || this._avatarBusy) return;
    const fail = (m) => Toast.show(m, "error");
    if (["image/jpeg", "image/png"].indexOf(file.type) < 0)
      return fail("Chỉ chấp nhận ảnh JPG, JPEG hoặc PNG.");
    if (file.size > 3 * 1024 * 1024)
      return fail("Ảnh vượt quá 3 MB. Hãy chọn ảnh nhỏ hơn.");
    // Chữ ký file (magic bytes) — không tin phần mở rộng/đuôi file
    let ok = false;
    try {
      const buf = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const png =
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47;
      ok =
        (file.type === "image/jpeg" && jpg) ||
        (file.type === "image/png" && png);
    } catch (err) {}
    if (!ok)
      return fail(
        "Nội dung file không khớp ảnh JPG/PNG (file có thể bị đổi đuôi).",
      );
    this.cancelAvatar(true); // giải phóng Object URL cũ nếu có
    this._avatarFile = file;
    this._avatarPreview = URL.createObjectURL(file);
    this._avatarMsg = null;
    this.render();
    const p = $("#acct-avatar-panel");
    if (p)
      p.scrollIntoView({
        behavior: REDUCED ? "auto" : "smooth",
        block: "nearest",
      });
  },

  cancelAvatar(silent) {
    if (this._avatarPreview) {
      try {
        URL.revokeObjectURL(this._avatarPreview);
      } catch (e) {}
    }
    this._avatarFile = null;
    this._avatarPreview = null;
    this._avatarMsg = null;
    if (this._fileInput) this._fileInput.value = "";
    if (!silent) this.render();
  },

  avatarMessage(e) {
    const s = String((e && (e.statusCode || e.status)) || "");
    const m = String((e && e.message) || "").toLowerCase();
    if (e && e.name === "TypeError")
      return "Không thể kết nối máy chủ. Kiểm tra Internet rồi thử lại.";
    if (s === "413" || m.includes("too large") || m.includes("exceeded"))
      return "Ảnh vượt quá giới hạn 3 MB của máy chủ.";
    if (s === "415" || m.includes("mime"))
      return "Máy chủ chỉ chấp nhận ảnh JPG/PNG cho ảnh đại diện.";
    if (s === "404" || m.includes("bucket not found"))
      return "Kho ảnh chưa được khởi tạo. Quản trị cần chạy SQL Phase 2.2.";
    if (
      s === "403" ||
      s === "401" ||
      m.includes("row-level security") ||
      m.includes("unauthorized")
    )
      return "Bạn không có quyền tải ảnh lên. Hãy đăng nhập lại hoặc kiểm tra policy Storage.";
    if (e && e.code === "PGRST116")
      return "Không tìm thấy hồ sơ để cập nhật. Hãy tải lại trang rồi thử lại.";
    if (e && e.code === "42703")
      return "Bảng profiles thiếu cột avatar_url. Quản trị cần chạy SQL Phase 2.2.";
    if (e && (e.code === "42P01" || e.code === "PGRST205"))
      return Auth.dbMessage(e);
    return "Tải ảnh lên thất bại. Vui lòng thử lại.";
  },

  async uploadAvatar() {
    if (this._avatarBusy || !Auth.user || !this._avatarFile || !Auth.client)
      return;
    const uid = Auth.user.id; // uid từ session đã xác thực — không nhận từ input
    const file = this._avatarFile;
    const oldUrl = (Auth.profile && Auth.profile.avatar_url) || "";
    this._avatarBusy = true;
    this._avatarMsg = { type: "info", text: "Đang tải ảnh lên…" };
    this.render();
    const ext = file.type === "image/png" ? ".png" : ".jpg";
    const path =
      uid +
      "/avatar_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2, 8) +
      ext;
    let uploaded = false;
    try {
      const up = await Auth.client.storage.from("avatars").upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (up.error) throw up.error;
      uploaded = true;
      if (!Auth.user || Auth.user.id !== uid)
        throw {
          message: "Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.",
        };
      const pub = Auth.client.storage.from("avatars").getPublicUrl(path);
      const url = pub && pub.data && pub.data.publicUrl;
      if (!url) throw { message: "Không lấy được URL ảnh." };
      await Auth.setAvatarUrl(url); // UPDATE profiles + Auth.profile
      // Cả 2 bước thành công → dọn ảnh cũ ĐÚNG ĐIỀU KIỆN (best-effort, không chặn UI)
      const prefix =
        AUTH_CONFIG.URL + "/storage/v1/object/public/avatars/" + uid + "/";
      if (oldUrl && oldUrl !== url && oldUrl.indexOf(prefix) === 0) {
        const oldPath = oldUrl.slice(prefix.length).split("?")[0];
        if (oldPath)
          Auth.client.storage
            .from("avatars")
            .remove([oldPath])
            .catch(() => {});
      }
      this.cancelAvatar(true);
      this._avatarBusy = false;
      Auth.applyState(); // đồng bộ Account + navbar, không cần tải lại trang
      Toast.show("Đã cập nhật ảnh đại diện.", "success");
    } catch (err) {
      if (uploaded) {
        if (Auth.user && Auth.user.id === uid) {
          try {
            const rm = await Auth.client.storage.from("avatars").remove([path]);
            if (rm.error) console.warn("[avatar] orphan file:", path);
          } catch (e2) {
            console.warn("[avatar] orphan file:", path);
          }
        } else {
          console.warn("[avatar] orphan file (phiên đổi):", path);
        }
      }
      this._avatarBusy = false;
      const msg = this.avatarMessage(err);
      this._avatarMsg = { type: "err", text: msg };
      if (Auth.user && Auth.user.id === uid && this._avatarPreview)
        this.render();
      else this.cancelAvatar(true);
      Toast.show(msg, "error");
      console.warn(
        "[avatar]",
        err && (err.statusCode || err.code),
        err && err.message,
      );
    }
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
