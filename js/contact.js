"use strict";
/* ---------- CONTACT FORM (Web3Forms) ---------- */
const ContactForm = {
  init() {
    const f = $("#contact-form");
    if (!f) return;
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit(f);
    });
    if (
      !CONFIG.WEB3FORMS_ACCESS_KEY ||
      CONFIG.WEB3FORMS_ACCESS_KEY === "YOUR_WEB3FORMS_ACCESS_KEY"
    ) {
      $("#form-config-note").hidden = false;
    }
  },
  val(f, n) {
    const el = f.elements[n];
    return el ? el.value.trim() : "";
  },
  setError(f, n, msg) {
    const el = f.elements[n];
    const wrap = el.closest(".field");
    wrap.classList.toggle("invalid", !!msg);
    wrap.querySelector(".field-error").textContent = msg || "";
  },
  validate(f) {
    let ok = true;
    const name = this.val(f, "name"),
      email = this.val(f, "email"),
      subject = this.val(f, "subject"),
      message = this.val(f, "message");
    this.setError(
      f,
      "name",
      name.length >= 2 ? "" : "Vui lòng nhập họ tên (≥ 2 ký tự).",
    );
    this.setError(
      f,
      "email",
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Email chưa hợp lệ.",
    );
    this.setError(
      f,
      "subject",
      subject.length >= 3 ? "" : "Chủ đề tối thiểu 3 ký tự.",
    );
    this.setError(
      f,
      "message",
      message.length >= 10 ? "" : "Nội dung tối thiểu 10 ký tự.",
    );
    ["name", "email", "subject", "message"].forEach((n) => {
      if (f.elements[n].closest(".field").classList.contains("invalid"))
        ok = false;
    });
    return ok;
  },
  status(type, msg) {
    const s = $("#form-status");
    s.className = "form-status " + type;
    s.textContent = msg;
  },
  async submit(f) {
    if (this.val(f, "botcheck")) return; // honeypot
    if (!this.validate(f)) {
      this.status("err", "Vui lòng kiểm tra lại các trường được đánh dấu.");
      return;
    }
    const key = CONFIG.WEB3FORMS_ACCESS_KEY;
    if (!key || key === "YOUR_WEB3FORMS_ACCESS_KEY") {
      this.status(
        "warn",
        "Form chưa được cấu hình Access Key. Mở script.js, thay CONFIG.WEB3FORMS_ACCESS_KEY bằng key của bạn (đăng ký miễn phí tại web3forms.com) để gửi email thật.",
      );
      return;
    }
    const btn = f.querySelector(".cf-submit");
    btn.disabled = true;
    btn.classList.add("loading");
    btn.querySelector(".btn-label").textContent = "Đang gửi…";
    this.status("info", "Đang gửi lời nhắn của bạn…");
    const payload = {
      access_key: key,
      subject: "[Quảng Ngãi Tourism] " + this.val(f, "subject"),
      from_name: "Website Du lịch Quảng Ngãi",
      name: this.val(f, "name"),
      email: this.val(f, "email"),
      message: this.val(f, "message"),
      botcheck: "",
    };
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        this.status(
          "ok",
          "Cảm ơn bạn! Lời nhắn đã được gửi thành công. Chúng tôi sẽ phản hồi sớm nhất.",
        );
        f.reset();
        Toast.show("Đã gửi liên hệ thành công!", "success");
      } else {
        this.status(
          "err",
          "Gửi thất bại: " + (data.message || "Vui lòng thử lại sau."),
        );
      }
    } catch (err) {
      this.status(
        "err",
        "Không thể kết nối máy chủ gửi. Kiểm tra Internet và thử lại.",
      );
    } finally {
      btn.disabled = false;
      btn.classList.remove("loading");
      btn.querySelector(".btn-label").textContent = "Gửi liên hệ";
    }
  },
};

/* ---------- FOOTER BINDINGS ---------- */
const Footer = {
  bind() {
    const get = (path) =>
      path.split(".").reduce((o, k) => (o ? o[k] : ""), Store.data);
    $$("[data-bind]").forEach((el) => {
      el.textContent = get(el.dataset.bind) || "";
    });
    $("#year").textContent = new Date().getFullYear();
  },
};
