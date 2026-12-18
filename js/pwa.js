"use strict";

const PWA = {
  installButton: null,
  installButtonLabel: null,
  installBanner: null,
  installAction: null,
  installActionLabel: null,
  installDismiss: null,
  updateBanner: null,
  updateAction: null,
  updateDismiss: null,
  deferredPrompt: null,
  registration: null,
  waitingForController: false,
  isIOS: false,
  isInstalled: false,
  isDesktop: false,

  init() {
    this.installButton = $("#pwa-install-btn");
    this.installButtonLabel = $("#pwa-install-btn-label");
    this.installBanner = $("#pwa-install-banner");
    this.installAction = $("#pwa-install-action");
    this.installActionLabel = $("#pwa-install-action-label");
    this.installDismiss = $("#pwa-install-dismiss");
    this.updateBanner = $("#pwa-update-banner");
    this.updateAction = $("#pwa-update-action");
    this.updateDismiss = $("#pwa-update-dismiss");

    this.isIOS = this.detectIOS();
    this.isDesktop = window.matchMedia("(min-width: 901px)").matches;
    this.isInstalled =
      this.detectStandalone() || this.readStorage("qn_pwa_installed") === "true";
    this.bind();
    this.updateInstallUI();

    if (this.isIOS && !this.isInstalled) {
      setTimeout(() => this.showInstallBanner(), 1400);
    }

    window.addEventListener(
      "qn:app-ready",
      () => {
        this.register();
      },
      { once: true },
    );
  },

  bind() {
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      this.deferredPrompt = event;
      this.updateInstallUI();
      this.showInstallBanner();
    });

    window.addEventListener("appinstalled", () => {
      this.markInstalled();
      Toast.show("Đã cài đặt QuangNgai Travelling.", "success");
    });

    if (this.installButton)
      this.installButton.addEventListener("click", () => this.promptInstall());
    if (this.installAction)
      this.installAction.addEventListener("click", () => this.promptInstall());
    if (this.installDismiss)
      this.installDismiss.addEventListener("click", () =>
        this.dismissInstallBanner(),
      );
    if (this.updateAction)
      this.updateAction.addEventListener("click", () => this.applyUpdate());
    if (this.updateDismiss)
      this.updateDismiss.addEventListener("click", () =>
        this.hideUpdateBanner(),
      );

    document.addEventListener("visibilitychange", () => {
      if (
        document.visibilityState === "visible" &&
        this.registration &&
        this.registration.update
      ) {
        this.registration.update().catch((error) =>
          console.warn("[PWA] Không thể kiểm tra cập nhật:", error),
        );
      }
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!this.waitingForController) return;
        this.waitingForController = false;
        location.reload();
      });
    }
  },

  detectIOS() {
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  },

  detectStandalone() {
    return (
      (window.matchMedia &&
        window.matchMedia("(display-mode: standalone)").matches) ||
      navigator.standalone === true ||
      document.referrer.indexOf("android-app://") === 0
    );
  },

  updateInstallUI() {
    if (this.isInstalled) {
      this.hideInstallButton();
      this.hideInstallBanner();
      return;
    }

    if (this.isDesktop) {
      this.hideInstallButton();
      return;
    }

    const canInstall = this.isIOS || Boolean(this.deferredPrompt);
    if (canInstall) {
      this.showInstallButton();
      if (this.installButton)
        this.installButton.setAttribute(
          "aria-label",
          this.isIOS
            ? "Thêm QuangNgai Travelling vào màn hình chính"
            : "Cài đặt QuangNgai Travelling",
        );
      if (this.installButtonLabel)
        this.installButtonLabel.textContent = this.isIOS
          ? "Thêm vào màn hình chính"
          : "Cài đặt ứng dụng";
      if (this.installActionLabel)
        this.installActionLabel.textContent = this.isIOS
          ? "Thêm vào màn hình chính"
          : "Cài đặt ứng dụng";
    } else {
      this.hideInstallButton();
    }
  },

  showInstallButton() {
    if (this.installButton) this.installButton.hidden = false;
  },

  hideInstallButton() {
    if (this.installButton) this.installButton.hidden = true;
  },

  showInstallBanner() {
    if (
      this.isInstalled ||
      (!this.isIOS && !this.deferredPrompt) ||
      (!this.isDesktop && this.bannerDismissed())
    ) {
      return;
    }
    if (this.installBanner) {
      this.installBanner.hidden = false;
      document.body.classList.add("pwa-install-visible");
    }
  },

  hideInstallBanner() {
    if (this.installBanner) this.installBanner.hidden = true;
    document.body.classList.remove("pwa-install-visible");
  },

  dismissInstallBanner() {
    if (!this.isDesktop) {
      this.writeStorage(
        "qn_pwa_install_banner_dismissed",
        String(Date.now()),
      );
    }
    this.hideInstallBanner();
  },

  bannerDismissed() {
    const value = this.readStorage("qn_pwa_install_banner_dismissed");
    const dismissedAt = Number(value);
    return (
      Number.isFinite(dismissedAt) &&
      Date.now() - dismissedAt < 7 * 24 * 60 * 60 * 1000
    );
  },

  async promptInstall() {
    if (this.isIOS) {
      this.showIOSInstructions();
      return;
    }

    if (!this.deferredPrompt) {
      console.warn("[PWA] Không có sự kiện beforeinstallprompt.");
      return;
    }

    try {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      this.deferredPrompt = null;
      this.updateInstallUI();
      this.hideInstallBanner();
      if (choice.outcome === "accepted") {
        Toast.show("Đang cài đặt QuangNgai Travelling...", "info");
      }
    } catch (error) {
      console.error("[PWA] Không thể mở hộp thoại cài đặt:", error);
      Toast.show("Không thể mở hộp thoại cài đặt.", "error");
    }
  },

  showIOSInstructions() {
    Modal.open(
      '<div class="pwa-ios-modal">' +
        '<div class="pwa-ios-icon"><i class="fa-solid fa-mobile-screen-button"></i></div>' +
        "<h2>Thêm QuangNgai Travelling vào màn hình chính</h2>" +
        "<p>Mở trang này bằng Safari rồi thực hiện:</p>" +
        '<ol class="pwa-ios-steps">' +
        '<li><span>1</span><div><strong>Nhấn nút Share</strong><p>Chọn biểu tượng chia sẻ ở thanh công cụ Safari.</p></div></li>' +
        '<li><span>2</span><div><strong>Chọn Add to Home Screen</strong><p>Cuộn danh sách thao tác nếu cần.</p></div></li>' +
        '<li><span>3</span><div><strong>Nhấn Add</strong><p>Ứng dụng sẽ xuất hiện trên màn hình chính.</p></div></li>' +
        "</ol>" +
        "</div>",
    );
  },

  markInstalled() {
    this.isInstalled = true;
    this.writeStorage("qn_pwa_installed", "true");
    this.updateInstallUI();
  },

  async register() {
    if (window.Capacitor) {
      return;
    }
    if (!("serviceWorker" in navigator)) {
      console.warn("[PWA] Trình duyệt không hỗ trợ Service Worker.");
      return;
    }
    if (!window.isSecureContext) {
      console.warn("[PWA] Service Worker cần HTTPS hoặc localhost.");
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register(
        CONFIG.PWA.SW_URL,
        { scope: CONFIG.PWA.SCOPE },
      );
      this.registration = registration;
      registration.addEventListener("updatefound", () =>
        this.onUpdateFound(registration),
      );
      if (registration.waiting) this.showUpdateBanner();
      registration.update().catch((error) =>
        console.warn("[PWA] Không thể kiểm tra cập nhật:", error),
      );
    } catch (error) {
      console.error("[PWA] Không thể đăng ký Service Worker:", error);
    }
  },

  onUpdateFound(registration) {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) {
        this.showUpdateBanner();
      }
    });
  },

  showUpdateBanner() {
    this.hideInstallBanner();
    if (this.updateBanner) {
      this.updateBanner.hidden = false;
      document.body.classList.add("pwa-update-visible");
    }
  },

  hideUpdateBanner() {
    if (this.updateBanner) this.updateBanner.hidden = true;
    document.body.classList.remove("pwa-update-visible");
  },

  applyUpdate() {
    const waiting = this.registration && this.registration.waiting;
    if (!waiting) {
      this.hideUpdateBanner();
      return;
    }
    this.waitingForController = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
    this.hideUpdateBanner();
    Toast.show("Đang cập nhật ứng dụng...", "info");
  },

  readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.warn("[PWA] Không thể đọc localStorage:", error);
      return null;
    }
  },

  writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn("[PWA] Không thể ghi localStorage:", error);
    }
  },
};

PWA.init();
