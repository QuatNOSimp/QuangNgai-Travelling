"use strict";
/* ---------- PHASE 4: CHECKOUT (VietQR / COD + Web3Forms) ---------- */
const Checkout = {
  sending: false,
  method: "cod",
  code: null,
  codes: new Set(), // chống trùng mã trong phiên
  draft: {}, // chỉ giữ trong RAM, không localStorage
  proof: null, // { file, url, name }
  success: null,

  bankReady() {
    return !!(
      ORDER_CONFIG.BANK_BIN &&
      ORDER_CONFIG.ACCOUNT_NO &&
      ORDER_CONFIG.ACCOUNT_NAME
    );
  },
  lines() {
    return Cart.items
      .map((i) => {
        const p = Store.prod(i.id);
        return p
          ? {
              p: p,
              qty: i.qty,
              sum: (Number.isFinite(p.price) ? p.price : 0) * i.qty,
            }
          : null;
      })
      .filter(Boolean);
  },
  subtotal() {
    return this.lines().reduce((s, l) => s + l.sum, 0);
  },
  hasShipping() {
    return Number.isFinite(ORDER_CONFIG.SHIPPING_FEE);
  },
  total() {
    return (
      this.subtotal() + (this.hasShipping() ? ORDER_CONFIG.SHIPPING_FEE : 0)
    );
  },
  shipText() {
    return this.hasShipping()
      ? money(ORDER_CONFIG.SHIPPING_FEE)
      : "Sẽ xác nhận khi liên hệ";
  },
  memo() {
    return "THANHTOAN " + this.code;
  },
  newCode() {
    const d = new Date();
    const ymd =
      "" +
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, "0") +
      String(d.getDate()).padStart(2, "0");
    const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let c = "";
    do {
      c =
        "QNG-" +
        ymd +
        "-" +
        Array.from(
          { length: 4 },
          () => abc[Math.floor(Math.random() * abc.length)],
        ).join("");
    } while (this.codes.has(c));
    this.codes.add(c);
    return c;
  },
  qrUrl() {
    const q = new URLSearchParams({
      amount: String(this.total()),
      addInfo: this.memo(),
      accountName: ORDER_CONFIG.ACCOUNT_NAME,
    });
    return (
      "https://img.vietqr.io/image/" +
      ORDER_CONFIG.BANK_BIN +
      "-" +
      ORDER_CONFIG.ACCOUNT_NO +
      "-" +
      ORDER_CONFIG.QR_TEMPLATE +
      ".png?" +
      q.toString()
    );
  },

  open() {
    if (!Cart.items.length) {
      Toast.show(
        "Giỏ hàng đang trống - hãy thêm đặc sản trước khi đặt hàng.",
        "info",
      );
      return;
    }
    Cart.close();
    this.success = null;
    if (!this.code) this.code = this.newCode();
    Modal.open(this.shell());
    this.renderPay();
    this.renderSummary();
    Translator.scheduleRefresh();
  },

  shell() {
    const d = this.draft;
    const field = (id, label, type, ph, auto) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="co-' +
      id +
      '">' +
      label +
      "</label>" +
      '<input id="co-' +
      id +
      '" name="' +
      id +
      '" type="' +
      type +
      '" data-input="checkout" autocomplete="' +
      auto +
      '" placeholder="' +
      ph +
      '" value="' +
      esc(d[id] || "") +
      '">' +
      '<span class="co-err" data-err="' +
      id +
      '"></span></div>';
    const area = (id, label, ph) =>
      '<div class="co-field" data-field="' +
      id +
      '"><label for="co-' +
      id +
      '">' +
      label +
      "</label>" +
      '<textarea id="co-' +
      id +
      '" name="' +
      id +
      '" rows="2" data-input="checkout" placeholder="' +
      ph +
      '">' +
      esc(d[id] || "") +
      "</textarea>" +
      '<span class="co-err" data-err="' +
      id +
      '"></span></div>';
    return (
      '<div class="checkout-modal">' +
      '<div class="co-head"><div><span class="kicker">Đặt hàng đặc sản</span><h2>Thông tin đặt hàng</h2>' +
      "<p>Đơn được gửi tới email quản trị qua Web3Forms. Chọn chuyển khoản QR hoặc thanh toán khi nhận hàng.</p></div>" +
      '<span class="co-code"><i class="fa-solid fa-receipt"></i>' +
      esc(this.code) +
      '<button type="button" data-action="checkout-copy" data-copy="code" aria-label="Sao chép mã đơn"><i class="fa-regular fa-copy"></i></button></span></div>' +
      '<form id="checkout-form" novalidate><div class="co-grid"><div class="co-form">' +
      '<div class="co-row">' +
      field("name", "Họ và tên *", "text", "Nguyễn Văn A", "name") +
      field("phone", "Số điện thoại *", "tel", "09xx xxx xxx", "tel") +
      "</div>" +
      field("email", "Email *", "email", "ban@email.com", "email") +
      area(
        "address",
        "Địa chỉ nhận hàng *",
        "Số nhà, đường, thôn/tổ, phường/xã…",
      ) +
      field(
        "province",
        "Tỉnh / Thành phố *",
        "text",
        "VD: Quảng Ngãi",
        "address-level1",
      ) +
      area(
        "note",
        "Ghi chú cho đơn hàng (không bắt buộc)",
        "Thời gian nhận mong muốn, lưu ý giao hàng…",
      ) +
      '<div id="co-save-profile-slot">' +
      this.saveProfileBlock() +
      "</div>" +
      '<div><span class="co-label">Phương thức thanh toán *</span><div class="co-pay-opts" role="radiogroup" aria-label="Phương thức thanh toán">' +
      this.payOpt(
        "cod",
        "fa-truck-fast",
        "Thanh toán khi nhận hàng (COD)",
        "Trả tiền mặt cho bên giao hàng",
      ) +
      this.payOpt(
        "qr",
        "fa-qrcode",
        "Chuyển khoản ngân hàng (VietQR)",
        "Quét mã - đúng số tiền & nội dung",
      ) +
      "</div></div>" +
      '<div id="co-pay-panel"></div>' +
      '<input type="text" name="botcheck" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="submit" id="co-submit-btn" class="btn btn-primary btn-block cf-submit co-submit">' +
      '<i class="fa-solid fa-paper-plane btn-ico"></i><i class="fa-solid fa-circle-notch fa-spin btn-spin"></i>' +
      '<span class="btn-label">Xác nhận đặt hàng</span></button>' +
      '<p class="form-status" id="co-status"></p>' +
      '<p class="co-secure"><i class="fa-solid fa-shield-halved"></i> Thông tin chỉ dùng để xử lý đơn này, gửi qua Web3Forms tới quản trị. Không lưu thẻ/mật khẩu. Mã đơn là mã tham chiếu sinh trên trình duyệt, chưa phải hệ thống quản lý đơn hàng tập trung.</p>' +
      '</div><aside class="co-side" id="co-summary"></aside></div></form></div>'
    );
  },
  saveProfileBlock() {
    if (!Auth.user) {
      return '<div class="co-save-profile co-save-guest"><i class="fa-regular fa-user"></i> <span>Đang đặt hàng với tư cách khách.</span> <button type="button" class="btn-link" data-action="checkout-login">Đăng nhập để tự điền thông tin</button></div>';
    }
    return '<label class="co-save-profile"><input type="checkbox" name="save_profile"> <span>Lưu thông tin này vào hồ sơ tài khoản</span></label>';
  },
  payOpt(m, icon, title, sub) {
    const on = this.method === m;
    return (
      '<button type="button" class="co-pay-opt' +
      (on ? " active" : "") +
      '" role="radio" aria-checked="' +
      on +
      '" data-action="checkout-method" data-method="' +
      m +
      '"><i class="fa-solid ' +
      icon +
      '"></i>' +
      "<span><strong>" +
      title +
      "</strong><em>" +
      sub +
      "</em></span></button>"
    );
  },
  setMethod(m) {
    if (m !== "cod" && m !== "qr") return;
    this.method = m;
    $$(".co-pay-opt").forEach((b) => {
      const on = b.dataset.method === m;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    this.renderPay();
    this.renderSummary();
  },

  renderPay() {
    const el = $("#co-pay-panel");
    if (!el) return;
    if (this.method === "cod") {
      el.innerHTML =
        '<div class="co-panel"><ul class="co-steps">' +
        "<li>Kiểm tra tổng tạm tính (phí vận chuyển sẽ được quản trị xác nhận khi liên hệ).</li>" +
        "<li>Quản trị gọi điện xác nhận đơn, địa chỉ và phí giao hàng.</li>" +
        "<li>Bạn thanh toán tiền mặt khi nhận hàng. Đơn chưa được coi là đã giao hay đã thanh toán.</li>" +
        "</ul></div>";
      return;
    }
    if (!this.bankReady()) {
      el.innerHTML =
        '<div class="co-warn"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Chưa cấu hình tài khoản ngân hàng.</strong> Quản trị website cần điền ORDER_CONFIG (BIN, số tài khoản, tên chủ tài khoản) trong script.js. Hiện vui lòng chọn phương thức COD.</div>';
      return;
    }
    const row = (label, val, key) =>
      '<div class="co-bank-row"><span>' +
      label +
      "</span><strong>" +
      esc(val) +
      "</strong>" +
      (key
        ? '<button type="button" class="co-copy" data-action="checkout-copy" data-copy="' +
          key +
          '" aria-label="Sao chép"><i class="fa-regular fa-copy"></i></button>'
        : "") +
      "</div>";
    el.innerHTML =
      '<div class="co-panel">' +
      '<div id="checkout-qr-fallback" class="co-warn" hidden>Không tải được ảnh QR (cần Internet hoặc dịch vụ VietQR tạm gián đoạn). Bạn có thể chuyển khoản thủ công theo thông tin bên dưới, đúng số tiền và nội dung.</div>' +
      '<div class="co-qr-wrap"><img id="checkout-qr-img" class="co-qr-img" src="' +
      esc(this.qrUrl()) +
      '" alt="Mã QR chuyển khoản VietQR cho đơn ' +
      esc(this.code) +
      '">' +
      '<div class="co-bank">' +
      row("Ngân hàng", ORDER_CONFIG.BANK_NAME || ORDER_CONFIG.BANK_BIN, "") +
      row("Chủ tài khoản", ORDER_CONFIG.ACCOUNT_NAME, "") +
      row("Số tài khoản", ORDER_CONFIG.ACCOUNT_NO, "account") +
      row("Số tiền", money(this.total()), "amount") +
      row("Nội dung CK", this.memo(), "memo") +
      "</div></div>" +
      '<ul class="co-steps">' +
      "<li>Mở app ngân hàng, quét QR (số tiền và nội dung đã điền sẵn) hoặc chuyển khoản thủ công.</li>" +
      "<li>Giữ nguyên nội dung chuyển khoản để quản trị đối chiếu theo mã đơn.</li>" +
      "<li>Gửi đơn - trạng thái là “Chờ xác nhận thanh toán”. Quản trị đối chiếu sao kê rồi mới xác nhận; website không tự xác nhận đã nhận tiền.</li>" +
      "</ul>" +
      this.proofBlock() +
      "</div>";
    this.renderProof();
  },
  proofBlock() {
    const note = ORDER_CONFIG.SEND_PROOF_ATTACHMENT
      ? "Ảnh sẽ được gửi kèm đơn hàng tới email quản trị (tối đa " +
        ORDER_CONFIG.PROOF_MAX_MB +
        " MB)."
      : "Ảnh chỉ xem trước trên trình duyệt, KHÔNG gửi kèm đơn (chưa bật SEND_PROOF_ATTACHMENT). Sau khi đặt hàng, vui lòng gửi ảnh cho quản trị qua email/Zalo để đối chiếu nhanh hơn.";
    return (
      '<div class="co-proof"><span class="co-label">Ảnh minh chứng chuyển khoản (không bắt buộc)</span>' +
      '<label class="co-proof-drop" for="co-proof-input"><i class="fa-solid fa-cloud-arrow-up"></i> Chọn ảnh JPG / PNG / WebP ≤ ' +
      ORDER_CONFIG.PROOF_MAX_MB +
      " MB</label>" +
      '<input id="co-proof-input" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" data-change="checkout-proof">' +
      '<div class="co-proof-preview" id="co-proof-preview" hidden><img id="co-proof-thumb" alt="Xem trước ảnh minh chứng"><p id="co-proof-name"></p>' +
      '<button type="button" class="ci-remove" data-action="checkout-proof-remove" aria-label="Xóa ảnh"><i class="fa-regular fa-trash-can"></i></button></div>' +
      '<p class="co-proof-note">' +
      note +
      "</p></div>"
    );
  },
  setProof(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const okType =
      ORDER_CONFIG.PROOF_TYPES.indexOf(f.type) >= 0 ||
      /\.(jpe?g|png|webp)$/i.test(f.name);
    if (!okType) {
      Toast.show("Ảnh minh chứng phải là JPG, PNG hoặc WebP.", "error");
      input.value = "";
      return;
    }
    if (f.size > ORDER_CONFIG.PROOF_MAX_MB * 1024 * 1024) {
      Toast.show(
        "Ảnh vượt quá " +
          ORDER_CONFIG.PROOF_MAX_MB +
          " MB - vui lòng chọn ảnh nhỏ hơn.",
        "error",
      );
      input.value = "";
      return;
    }
    this.clearProof(false);
    this.proof = { file: f, url: URL.createObjectURL(f), name: f.name };
    this.renderProof();
    Toast.show("Đã chọn ảnh minh chứng: " + f.name, "success");
  },
  renderProof() {
    const box = $("#co-proof-preview");
    if (!box) return;
    if (!this.proof) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    $("#co-proof-thumb").src = this.proof.url;
    $("#co-proof-name").textContent = this.proof.name;
  },
  clearProof(toast) {
    if (this.proof) {
      URL.revokeObjectURL(this.proof.url);
      this.proof = null;
    }
    const inp = $("#co-proof-input");
    if (inp) inp.value = "";
    this.renderProof();
    if (toast) Toast.show("Đã xóa ảnh minh chứng.", "info");
  },

  renderSummary() {
    const el = $("#co-summary");
    if (!el) return;
    const lines = this.lines();
    el.innerHTML =
      '<h3><i class="fa-solid fa-basket-shopping"></i>Tóm tắt đơn hàng</h3><div class="co-lines">' +
      lines
        .map(
          (l) =>
            '<div class="co-line"><img src="' +
            esc(l.p.image || CONFIG.FALLBACK_IMG) +
            '" alt="' +
            esc(l.p.name) +
            '" loading="lazy">' +
            '<span class="cl-name">' +
            esc(l.p.name) +
            "<em>" +
            l.qty +
            " × " +
            Tpl.price(l.p.price) +
            " / " +
            esc(l.p.unit || "sp") +
            "</em></span>" +
            "<strong>" +
            Tpl.price(l.sum) +
            "</strong></div>",
        )
        .join("") +
      "</div>" +
      '<div class="co-totals">' +
      "<div><span>Tổng tiền hàng (" +
      Cart.count() +
      " sản phẩm)</span><strong>" +
      money(this.subtotal()) +
      "</strong></div>" +
      "<div><span>Phí vận chuyển</span><strong>" +
      esc(this.shipText()) +
      "</strong></div>" +
      '<div class="co-grand"><span>' +
      (this.hasShipping() ? "Tổng thanh toán" : "Tổng tạm tính") +
      "</span><strong>" +
      money(this.total()) +
      "</strong></div>" +
      (this.hasShipping()
        ? ""
        : '<p class="co-ship-note">Chưa gồm phí vận chuyển - quản trị sẽ xác nhận khi liên hệ. Số tiền QR là tổng tạm tính này.</p>') +
      "</div>" +
      (this.method === "qr" && this.bankReady()
        ? '<div class="co-memo"><span>Nội dung CK: <strong>' +
          esc(this.memo()) +
          "</strong></span>" +
          '<button type="button" class="co-copy" data-action="checkout-copy" data-copy="memo" aria-label="Sao chép nội dung"><i class="fa-regular fa-copy"></i></button></div>'
        : "");
  },

  copy(what) {
    const map = {
      code: this.code || (this.success && this.success.code),
      account: ORDER_CONFIG.ACCOUNT_NO,
      amount: String(this.total()),
      memo: this.memo(),
    };
    const val = map[what];
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(
        () => Toast.show("Đã sao chép: " + val, "success"),
        () =>
          Toast.show("Không sao chép được - vui lòng tự nhập: " + val, "info"),
      );
    } else Toast.show("Nội dung: " + val, "info");
  },

  status(type, msg) {
    const s = $("#co-status");
    if (s) {
      s.className = "form-status " + type;
      s.textContent = msg || "";
    }
  },
  validate(f) {
    const get = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
    const v = {
      name: get("name"),
      phone: get("phone"),
      email: get("email"),
      address: get("address"),
      province: get("province"),
      note: get("note"),
    };
    const errs = {};
    if (v.name.length < 2) errs.name = "Vui lòng nhập họ tên (≥ 2 ký tự).";
    const phone = v.phone.replace(/[\s.-]/g, "");
    if (!/^(?:0|\+84)\d{9,10}$/.test(phone))
      errs.phone = "SĐT chưa hợp lệ (VD: 0912345678 hoặc +84912345678).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
      errs.email = "Email chưa hợp lệ.";
    if (v.address.length < 5)
      errs.address = "Vui lòng nhập địa chỉ nhận hàng cụ thể.";
    if (v.province.length < 2) errs.province = "Vui lòng nhập tỉnh/thành phố.";
    let first = null;
    ["name", "phone", "email", "address", "province"].forEach((n) => {
      const wrap = f.querySelector('[data-field="' + n + '"]');
      const err = f.querySelector('[data-err="' + n + '"]');
      if (wrap) wrap.classList.toggle("invalid", !!errs[n]);
      if (err) err.textContent = errs[n] || "";
      if (errs[n] && !first && f.elements[n]) first = f.elements[n];
    });
    v.phone = phone;
    return { ok: !Object.keys(errs).length, v: v, first: first };
  },

  emailText(v, lines, methodLabel, statusLabel) {
    const L = [];
    L.push("=== ĐƠN HÀNG ĐẶC SẢN QUẢNG NGÃI ===");
    L.push("Mã đơn (tham chiếu): " + this.code);
    L.push("Thời gian gửi: " + new Date().toLocaleString("vi-VN"));
    L.push("Phương thức thanh toán: " + methodLabel);
    L.push("Trạng thái ban đầu: " + statusLabel);
    L.push("");
    L.push("--- NGƯỜI ĐẶT ---");
    L.push("Họ tên: " + v.name);
    L.push("Điện thoại: " + v.phone);
    L.push("Email: " + v.email);
    L.push("Địa chỉ: " + v.address + ", " + v.province);
    L.push("Ghi chú: " + (v.note || "(không có)"));
    L.push("");
    L.push("--- SẢN PHẨM ---");
    lines.forEach((l, i) =>
      L.push(
        i +
          1 +
          ". " +
          l.p.name +
          " [" +
          l.p.id +
          "] × " +
          l.qty +
          " - đơn giá " +
          money(l.p.price) +
          " / " +
          (l.p.unit || "sp") +
          " = " +
          money(l.sum),
      ),
    );
    L.push("");
    L.push("Tổng tiền hàng: " + money(this.subtotal()));
    L.push("Phí vận chuyển: " + this.shipText());
    L.push(
      (this.hasShipping()
        ? "Tổng thanh toán: "
        : "Tổng tạm tính (chưa gồm vận chuyển): ") + money(this.total()),
    );
    if (this.method === "qr") {
      L.push("");
      L.push("--- CHUYỂN KHOẢN ---");
      L.push(
        "Ngân hàng: " +
          (ORDER_CONFIG.BANK_NAME || ORDER_CONFIG.BANK_BIN) +
          " · STK " +
          ORDER_CONFIG.ACCOUNT_NO +
          " · " +
          ORDER_CONFIG.ACCOUNT_NAME,
      );
      L.push("Nội dung CK dự kiến: " + this.memo());
      L.push(
        "Ảnh minh chứng: " +
          (this.proof
            ? ORDER_CONFIG.SEND_PROOF_ATTACHMENT
              ? "gửi kèm (attachment): " + this.proof.name
              : "khách có ảnh (" +
                this.proof.name +
                ") - sẽ gửi qua kênh liên hệ, KHÔNG kèm email này"
            : "không có"),
      );
      L.push(
        "Lưu ý: chỉ xác nhận đã thanh toán sau khi đối chiếu sao kê thực tế.",
      );
    }
    L.push("");
    L.push(
      "(Đơn gửi từ website du lịch Quảng Ngãi - mã tham chiếu sinh trên trình duyệt, chưa có backend quản lý đơn hàng.)",
    );
    return L.join("\n");
  },

  async submit() {
    if (this.sending || this.success) return;
    const f = $("#checkout-form");
    if (!f) return;
    if (f.elements.botcheck && f.elements.botcheck.value) return; // honeypot
    if (!Cart.items.length) {
      this.status("err", "Giỏ hàng đang trống - không thể gửi đơn.");
      return;
    }
    const lines = this.lines();
    if (!lines.length || lines.length !== Cart.items.length) {
      Cart.sanitize();
      Cart.badge();
      Cart.render();
      this.renderSummary();
      this.status(
        "err",
        "Một số sản phẩm không còn tồn tại. Giỏ đã được làm mới, vui lòng kiểm tra lại.",
      );
      return;
    }
    const bad = lines.find(
      (l) => !Number.isFinite(l.p.price) || l.qty < 1 || l.qty > 99,
    );
    if (bad) {
      this.status(
        "err",
        "Sản phẩm “" +
          bad.p.name +
          "” có giá/số lượng không hợp lệ - vui lòng chỉnh hoặc xóa khỏi giỏ.",
      );
      return;
    }
    const res = this.validate(f);
    if (!res.ok) {
      this.status("err", "Vui lòng kiểm tra các trường được đánh dấu.");
      if (res.first) res.first.focus();
      return;
    }
    const saveProfile = !!(
      Auth.user &&
      f.elements.save_profile &&
      f.elements.save_profile.checked
    );
    if (this.method === "qr" && !this.bankReady()) {
      this.status(
        "err",
        "Chưa cấu hình ngân hàng cho QR - vui lòng chọn COD hoặc báo quản trị website.",
      );
      return;
    }
    if (!CONFIG.WEB3FORMS_ENABLED) {
      this.status(
        "warn",
        "Dịch vụ gửi đơn chưa được bật trên máy chủ.",
      );
      return;
    }
    const methodLabel =
      this.method === "qr"
        ? "Chuyển khoản ngân hàng (VietQR)"
        : "Thanh toán khi nhận hàng (COD)";
    const statusLabel =
      this.method === "qr"
        ? "Chờ xác nhận thanh toán"
        : "Đã gửi yêu cầu đặt hàng, chờ xử lý";
    const payload = {
      subject:
        "[Đơn hàng " +
        this.code +
        "] " +
        res.v.name +
        " · " +
        money(this.total()) +
        " · " +
        (this.method === "qr" ? "QR" : "COD"),
      from_name: "Cửa hàng đặc sản Quảng Ngãi",
      name: res.v.name,
      email: res.v.email,
      phone: res.v.phone,
      address: res.v.address + ", " + res.v.province,
      order_code: this.code,
      order_time: new Date().toLocaleString("vi-VN"),
      payment_method: methodLabel,
      payment_status: statusLabel,
      subtotal: money(this.subtotal()),
      shipping: this.shipText(),
      total: money(this.total()),
      transfer_memo: this.method === "qr" ? this.memo() : "(không áp dụng)",
      customer_note: res.v.note || "(không có)",
      message: this.emailText(res.v, lines, methodLabel, statusLabel),
      botcheck: "",
    };
    this.sending = true;
    const btn = $("#co-submit-btn");
    if (btn) {
      btn.disabled = true;
      btn.classList.add("loading");
      btn.querySelector(".btn-label").textContent = "Đang gửi đơn…";
    }
    this.status("info", "Đang gửi đơn hàng tới quản trị…");
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => ctrl.abort(),
      ORDER_CONFIG.SUBMIT_TIMEOUT_MS,
    );
    try {
      let opts;
      if (this.proof && ORDER_CONFIG.SEND_PROOF_ATTACHMENT) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(this.proof.file);
        });
        payload.attachment = {
          name: this.proof.name,
          type: this.proof.file.type,
          data: String(dataUrl).split(",")[1] || "",
        };
        opts = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        };
      } else {
        opts = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        };
      }
      const resp = await fetch(CONFIG.WEB3FORMS_ENDPOINT, opts);
      const data = await resp.json().catch(() => null);
      if (resp.ok && data && data.success) {
        this.success = {
          code: this.code,
          method: this.method,
          total: this.total(),
          memo: this.memo(),
          status: statusLabel,
        };
        Cart.items = [];
        Cart.save();
        Cart.badge();
        Cart.render(); // chỉ xóa giỏ SAU phản hồi thành công
        this.clearProof(false);
        this.draft = {};
        Modal.open(this.successView());
        Toast.show(
          "Đã gửi đơn " + this.success.code + " tới email quản trị.",
          "success",
        );
        this.code = null;
        if (saveProfile) Auth.saveProfileFromCheckout(res.v);
      } else {
        this.status(
          "err",
          "Gửi đơn thất bại: " +
            ((data && data.message) || "HTTP " + resp.status) +
            ". Giỏ hàng và thông tin của bạn được giữ nguyên - có thể thử gửi lại.",
        );
      }
    } catch (err) {
      this.status(
        "err",
        err && err.name === "AbortError"
          ? "Gửi đơn quá thời gian - kiểm tra kết nối rồi thử lại. Đơn chưa được gửi."
          : "Không thể kết nối máy chủ gửi (mất mạng hoặc bị chặn). Đơn chưa được gửi - thử lại sau.",
      );
    } finally {
      clearTimeout(timer);
      this.sending = false;
      const b = $("#co-submit-btn");
      if (b) {
        b.disabled = false;
        b.classList.remove("loading");
        b.querySelector(".btn-label").textContent = "Xác nhận đặt hàng";
      }
    }
  },

  successView() {
    const s = this.success;
    const qr = s.method === "qr";
    return (
      '<div class="co-success"><div class="cs-ico"><i class="fa-solid fa-circle-check"></i></div>' +
      "<h2>Đã gửi đơn hàng thành công</h2>" +
      '<span class="co-code cs-code"><i class="fa-solid fa-receipt"></i>' +
      esc(s.code) +
      '<button type="button" data-action="checkout-copy" data-copy="code" aria-label="Sao chép mã đơn"><i class="fa-regular fa-copy"></i></button></span>' +
      '<div><span class="cs-status ' +
      (qr ? "qr" : "cod") +
      '"><i class="fa-solid ' +
      (qr ? "fa-clock" : "fa-truck-fast") +
      '"></i>' +
      esc(s.status) +
      "</span></div>" +
      "<p>" +
      (qr
        ? "Nếu chưa chuyển khoản, hãy chuyển " +
          money(s.total) +
          " với nội dung <strong>" +
          esc(s.memo) +
          "</strong>. Quản trị sẽ đối chiếu sao kê và liên hệ xác nhận - website không tự xác nhận đã nhận tiền."
        : "Quản trị sẽ liên hệ qua số điện thoại để xác nhận đơn và phí giao hàng. Bạn thanh toán tiền mặt khi nhận hàng.") +
      "</p>" +
      "<p>Đơn đã được gửi tới email quản trị qua Web3Forms. Đây chưa phải hệ thống quản lý đơn hàng tập trung - vui lòng giữ mã đơn để đối chiếu.</p>" +
      '<div class="cs-actions"><button type="button" class="btn btn-primary" data-action="checkout-done"><i class="fa-solid fa-store"></i> Tiếp tục mua sắm</button>' +
      '<button type="button" class="btn btn-line" data-action="modal-close">Đóng</button></div></div>'
    );
  },
};
