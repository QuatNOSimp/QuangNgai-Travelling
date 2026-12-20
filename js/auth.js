"use strict";
/* ---------- PHASE 5: SUPABASE AUTH ---------- */
const AUTH_CONFIG = {
  URL: APP_KEYS.SUPABASE_URL
    ? new URL(APP_KEYS.SUPABASE_URL, location.origin).href
    : "",
  PROXY_KEY: "proxy",
  MIN_PASSWORD: 6, // sàn mặc định của Supabase; policy mạnh hơn do Dashboard quyết định (server trả lỗi, UI hiển thị)
  RESEND_COOLDOWN_MS: 60000,
};

const supabaseProxyFetch = async (input, init) => {
  const source = input instanceof Request ? input : new Request(input, init);
  const sourceUrl = new URL(source.url);
  const target =
    sourceUrl.pathname.replace(/^\/api\/supabase-proxy\/?/, "") +
    sourceUrl.search;
  const proxyUrl = new URL("/api/supabase-proxy", location.origin);
  proxyUrl.searchParams.set("target", target);
  const body =
    source.method === "GET" || source.method === "HEAD"
      ? undefined
      : await source.clone().arrayBuffer();
  return fetch(proxyUrl.href, {
    method: source.method,
    headers: source.headers,
    body,
    redirect: "manual",
  });
};

const Auth = {
  client: null,
  ready: false,
  disabled: false,
  user: null,
  session: null,
  profile: null,
  profileLoading: false,
  profileError: null,
  _profilePromise: null,
  profileErrorInfo: null,
  _resendAt: 0,
  _hadCode: false,
  _bootError: null,
  _signingOut: false,

  configured() {
    return !!(APP_KEYS.SUPABASE_ENABLED && AUTH_CONFIG.URL);
  },
  redirectBase() {
    return location.origin + location.pathname;
  }, // không kèm hash → khớp Redirect URLs
  displayName() {
    const meta = (this.user && this.user.user_metadata) || {};
    return (
      (this.profile && this.profile.full_name) ||
      meta.full_name ||
      (this.user ? this.user.email.split("@")[0] : "")
    );
  },
  initials() {
    const n = this.displayName().trim();
    if (!n) return "U";
    const p = n.split(/\s+/);
    return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
  },
  avatarUrl() {
    const u = this.profile && this.profile.avatar_url;
    if (!u || !this.user) return "";
    const prefix =
      AUTH_CONFIG.URL +
      "/storage/v1/object/public/avatars/" +
      this.user.id +
      "/";
    return u.indexOf(prefix) === 0 ? u : "";
  },
  providers() {
    return (
      (this.user &&
        this.user.app_metadata &&
        this.user.app_metadata.providers) ||
      []
    );
  },
  isEmailAccount() {
    if (!this.user) return false;
    const ids = this.user.identities || [];
    return (
      ids.some((i) => i.provider === "email") ||
      this.providers().indexOf("email") >= 0
    );
  },

  async init() {
    // Đọc tham số xác thực TRƯỚC khi tạo client (PKCE trả ?code=..., lỗi trả ?error=...)
    const q = new URLSearchParams(location.search);
    const h = new URLSearchParams((location.hash || "").split("?")[1] || "");
    const err = q.get("error") || h.get("error");
    this._hadCode = !!(q.get("code") || h.get("code"));
    this._bootError = err
      ? {
          code: q.get("error_code") || h.get("error_code") || err,
          desc: q.get("error_description") || h.get("error_description") || "",
        }
      : null;

    if (!window.supabase || !window.supabase.createClient) {
      this.disabled = true;
      this.ready = true;
      console.warn(
        "[auth] Chưa tải được Supabase JS (CDN) - kiểm tra thẻ script trong index.html.",
      );
      this.applyState();
      return;
    }
    if (!this.configured()) {
      this.disabled = true;
      this.ready = true;
      console.warn(
        "[auth] Supabase chưa được bật trên máy chủ.",
      );
      this.applyState();
      return;
    }

    // MỘT client duy nhất. PKCE để không đụng hash router.
    this.client = window.supabase.createClient(
      AUTH_CONFIG.URL,
      AUTH_CONFIG.PROXY_KEY,
      {
        global: { fetch: supabaseProxyFetch },
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      },
    );

    // Dọn URL sau khi SDK đã đọc tham số - GIỮ hash để SPA không mất route
    const dirtyHash = location.hash && location.hash.indexOf("=") >= 0;
    if (location.search || dirtyHash) {
      const keepHash = location.hash && !dirtyHash ? location.hash : "";
      try {
        history.replaceState(null, "", this.redirectBase() + keepHash);
      } catch (e) {}
    }

    // MỘT listener duy nhất cho toàn vòng đời app
    this.client.auth.onAuthStateChange((event, session) => {
      const prevId = this.user && this.user.id;
      this.session = session || null;
      this.user = (session && session.user) || null;
      if (!this.user || (prevId && prevId !== this.user.id)) {
        this.profile = null;
        this.profileError = null;
      }
      this.ready = true;
      this.applyState();
      // Không gọi API Supabase khác trực tiếp trong callback (tránh deadlock SDK)
      setTimeout(() => this.afterChange(event, prevId), 0);
    });

    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) console.warn("[auth] getSession:", error.message);
      this.session = (data && data.session) || null;
      this.user = (this.session && this.session.user) || null;
    } catch (e) {
      console.warn("[auth] getSession:", e);
    }
    this.ready = true;
    this.applyState();
    if (this.user) this.ensureProfile();

    if (this._bootError) {
      const c = this._bootError.code;
      const msg =
        c === "otp_expired"
          ? "Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại yêu cầu mới."
          : c === "access_denied"
            ? "Bạn đã hủy đăng nhập Google."
            : "Xác thực không thành công. Vui lòng thử lại.";
      Toast.show(msg, c === "access_denied" ? "info" : "error");
      if (c !== "access_denied")
        console.warn("[auth] callback:", this._bootError);
      this._bootError = null;
    }
  },

  async afterChange(event, prevId) {
    if (event === "PASSWORD_RECOVERY") {
      AuthUI.open("reset");
      return;
    }
    if (event === "SIGNED_IN") {
      if (this.user) this.ensureProfile();
      if (this._hadCode) {
        // quay về từ link email / OAuth
        this._hadCode = false;
        Toast.show(
          "Xác thực thành công. Xin chào " + this.displayName() + "!",
          "success",
        );
      }
      try {
        // khôi phục route dự định trước khi rời trang đi OAuth
        const back = sessionStorage.getItem("qn_auth_return");
        if (back) {
          sessionStorage.removeItem("qn_auth_return");
          if (
            (!location.hash || location.hash === "#home") &&
            /^#[a-z-]+(\/[a-z0-9-]+)?$/i.test(back)
          )
            location.hash = back;
        }
      } catch (e) {}
      AuthUI.onSignedIn();
    }
    if (event === "SIGNED_OUT" && prevId && !this._signingOut) {
      Toast.show(
        "Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.",
        "info",
      );
    }
    if (event === "USER_UPDATED") this.applyState();
  },

  applyState() {
    AuthUI.renderNav();
    if (Router.current === "account" && Pages.built.account)
      AccountPage.render();
    const slot = $("#co-save-profile-slot"); // checkout đang mở → cập nhật khối lưu hồ sơ
    if (slot && $("#checkout-form"))
      slot.innerHTML = Checkout.saveProfileBlock();
  },

  ensureProfile() {
    if (!this.client || !this.user) return Promise.resolve(null);
    if (this.profile) return Promise.resolve(this.profile);
    if (this._profilePromise) return this._profilePromise;
    const uid = this.user.id;
    this.profileLoading = true;
    this.profileError = null;
    this.applyState();
    this._profilePromise = (async () => {
      try {
        let { data, error } = await this.client
          .from("profiles")
          .select("*")
          .eq("id", uid)
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          // lần đầu đăng nhập → tạo hồ sơ của CHÍNH mình (RLS with check)
          const meta = this.user.user_metadata || {};
          const ins = await this.client
            .from("profiles")
            .insert({ id: uid, full_name: meta.full_name || "" })
            .select()
            .single();
          if (ins.error) {
            if (ins.error.code === "23505") {
              // tab khác vừa tạo → đọc lại
              const re = await this.client
                .from("profiles")
                .select("*")
                .eq("id", uid)
                .maybeSingle();
              if (re.error) throw re.error;
              data = re.data;
            } else throw ins.error;
          } else data = ins.data;
        }
        if (this.user && this.user.id === uid) {
          this.profile = data;
          this.profileError = null;
        }
      } catch (e) {
        this.profile = null;
        this.profileError = this.profileErrorCode(e);
        this.profileErrorInfo = {
          code: (e && e.code) || "",
          message: (e && e.message) || "",
        };
        console.warn(
          "[auth] profiles:",
          e && e.code,
          e && e.message,
          e && e.hint,
        );
      } finally {
        this.profileLoading = false;
        this._profilePromise = null;
        this.applyState();
      }
      return this.profile;
    })();
    return this._profilePromise;
  },

  async updateProfile(fields) {
    if (!this.client || !this.user) throw { message: "Chưa đăng nhập." };
    const payload = {
      id: this.user.id, // RLS: auth.uid() = id
      full_name: (fields.full_name || "").trim(),
      phone: (fields.phone || "").trim(),
      address: (fields.address || "").trim(),
      ward: (fields.ward || "").trim(),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await this.client
      .from("profiles")
      .upsert(payload, { onConflict: "id" })
      .select()
      .single();
    if (error) throw error;
    this.profile = data;
    return data;
  },
  async setAvatarUrl(url) {
    if (!this.client || !this.user) throw { message: "Chưa đăng nhập." };
    const uid = this.user.id;
    const { data, error } = await this.client
      .from("profiles")
      .update({ avatar_url: url, updated_at: new Date().toISOString() })
      .eq("id", uid)
      .select()
      .single();
    if (error) throw error;
    if (this.user && this.user.id === uid) this.profile = data;
    return data;
  },
  prefillCheckout() {
    if (!this.user) return;
    const d = Checkout.draft;
    const fill = () => {
      const p = this.profile || {};
      const map = {
        name: this.displayName(),
        email: this.user.email,
        phone: p.phone || "",
        address: [p.address, p.ward].filter(Boolean).join(", "),
      };
      Object.keys(map).forEach((k) => {
        if (!d[k] && map[k]) {
          // KHÔNG đè giá trị khách đang gõ
          d[k] = map[k];
          const inp = $("#co-" + k);
          if (inp && !inp.value) inp.value = map[k];
        }
      });
    };
    fill();
    if (!this.profile && !this.profileError)
      this.ensureProfile().then(() => {
        if ($("#checkout-form") && this.user) fill();
      });
  },

  async saveProfileFromCheckout(v) {
    try {
      // address lúc này đã gồm phường/xã → xóa ward để lần autofill sau không bị lặp
      await this.updateProfile({
        full_name: v.name,
        phone: v.phone,
        address: v.address,
        ward: "",
      });
      this.applyState();
      Toast.show("Đã lưu thông tin nhận hàng vào hồ sơ tài khoản.", "success");
    } catch (e) {
      Toast.show(
        "Đơn đã gửi nhưng chưa lưu được hồ sơ: " + this.dbMessage(e),
        "error",
      );
    }
  },

  async resend(email, btn) {
    if (!this.client) {
      Toast.show("Hệ thống xác thực chưa sẵn sàng.", "error");
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Toast.show("Email không hợp lệ để gửi lại thư.", "error");
      return;
    }
    const wait = AUTH_CONFIG.RESEND_COOLDOWN_MS - (Date.now() - this._resendAt);
    if (wait > 0) {
      Toast.show(
        "Vui lòng đợi " + Math.ceil(wait / 1000) + " giây rồi gửi lại.",
        "info",
      );
      return;
    }
    this._resendAt = Date.now();
    const orig = btn ? btn.innerHTML : "";
    if (btn) {
      btn.disabled = true;
      btn.innerHTML =
        '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang gửi…';
    }
    try {
      const { error } = await this.client.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: this.redirectBase() },
      });
      if (error) throw error;
      Toast.show(
        "Đã gửi lại thư xác minh tới " + email + ". Kiểm tra cả mục Spam.",
        "success",
      );
    } catch (e) {
      this._resendAt = 0;
      Toast.show(this.message(e), "error");
    } finally {
      if (btn && btn.isConnected) {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }
  },

  async signOut() {
    if (!this.client || !this.user || this._signingOut) return;
    this._signingOut = true;
    AuthUI.closeMenu();
    try {
      const { error } = await this.client.auth.signOut();
      if (error) throw error;
      this.user = null;
      this.session = null;
      this.profile = null;
      this.profileError = null;
      this.applyState(); // listener SIGNED_OUT cũng chạy - idempotent
      Toast.show("Đã đăng xuất. Giỏ hàng của bạn vẫn được giữ.", "success");
      if (Modal.isOpen && $("#auth-modal")) Modal.close();
      if (Router.current === "account") Router.go("home");
    } catch (e) {
      Toast.show(this.message(e), "error");
    } finally {
      this._signingOut = false;
    }
  },

  message(e) {
    const code = (e && (e.code || e.error_code)) || "";
    const msg = String((e && e.message) || e || "").toLowerCase();
    if (e && e.name === "TypeError")
      return "Không thể kết nối máy chủ xác thực. Kiểm tra Internet rồi thử lại.";
    if (code === "invalid_credentials" || msg.includes("invalid login"))
      return "Email hoặc mật khẩu chưa đúng.";
    if (code === "email_not_confirmed" || msg.includes("email not confirmed"))
      return "Email chưa được xác minh. Mở thư xác minh hoặc bấm gửi lại bên dưới.";
    if (
      code === "over_email_send_rate_limit" ||
      code === "over_request_rate_limit" ||
      (e && e.status === 429)
    )
      return "Bạn thao tác quá nhanh. Vui lòng đợi khoảng 1 phút rồi thử lại.";
    if (
      code === "weak_password" ||
      msg.includes("weak password") ||
      msg.includes("password should")
    )
      return "Mật khẩu chưa đạt yêu cầu bảo mật của hệ thống (tối thiểu 6 ký tự; có thể bị yêu cầu mạnh hơn).";
    if (code === "same_password" || msg.includes("different from the old"))
      return "Mật khẩu mới phải khác mật khẩu hiện tại.";
    if (code === "otp_expired" || msg.includes("expired"))
      return "Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại yêu cầu mới.";
    if (code === "reauthentication_needed")
      return "Vì bảo mật, vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.";
    if (msg.includes("provider is not enabled") || code === "validation_failed")
      return "Đăng nhập Google chưa được bật/cấu hình trên Supabase. Xem hướng dẫn Dashboard.";
    if (msg.includes("already") && msg.includes("confirm"))
      return "Email này đã được xác minh. Bạn có thể đăng nhập.";
    if (code === "user_already_exists" || msg.includes("already registered"))
      return "Đăng ký chưa hoàn tất. Nếu bạn đã có tài khoản, hãy đăng nhập hoặc dùng Quên mật khẩu.";
    return this.dbMessage(e);
  },
  dbMessage(e) {
    const code = (e && e.code) || "";
    if (code === "42P01" || code === "PGRST205")
      return "Bảng hồ sơ chưa được khởi tạo. Quản trị cần chạy SQL tạo bảng profiles (mục VI).";
    if (code === "42501" || (e && e.status === 403))
      return "Bạn không có quyền thao tác trên hồ sơ này (RLS từ chối). Kiểm tra chính sách trên Supabase.";
    if (e && e.name === "TypeError")
      return "Không thể kết nối cơ sở dữ liệu. Kiểm tra Internet rồi thử lại.";
    return "Có lỗi xảy ra. Vui lòng thử lại.";
  },
  profileErrorCode(e) {
    const c = (e && e.code) || "";
    if (c === "42P01" || c === "PGRST205") return "missing";
    if (c === "42501" || (e && (e.status === 403 || e.status === 401)))
      return "denied";
    return "network";
  },
};
