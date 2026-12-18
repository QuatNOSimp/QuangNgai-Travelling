"use strict";
/* ---------- TOAST ---------- */
const Toast = {
  icons: {
    success: "fa-circle-check",
    error: "fa-circle-exclamation",
    info: "fa-circle-info",
  },
  show(msg, type) {
    type = type || "info";
    const root = $("#toast-root");
    const el = document.createElement("div");
    el.className = "toast toast--" + type;
    el.innerHTML =
      '<i class="fa-solid ' +
      this.icons[type] +
      '"></i><p>' +
      esc(msg) +
      "</p>" +
      '<button type="button" class="toast-x" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>';
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstChild);
    el.querySelector(".toast-x").addEventListener("click", () =>
      this.dismiss(el),
    );
    setTimeout(() => this.dismiss(el), 4600);
    anim({
      targets: el,
      translateX: [-24, 0],
      opacity: [0, 1],
      duration: 360,
      easing: "easeOutCubic",
    });
  },
  dismiss(el) {
    if (!el.parentNode) return;
    if (hasAnime()) {
      window.anime({
        targets: el,
        opacity: 0,
        translateX: -16,
        duration: 220,
        easing: "easeInQuad",
        complete: () => {
          if (el.parentNode) el.parentNode.removeChild(el);
        },
      });
    } else {
      el.parentNode.removeChild(el);
    }
  },
};

/* ---------- REVEAL ON SCROLL ---------- */
const Reveal = {
  io: null,
  init() {
    if (!("IntersectionObserver" in window) || REDUCED) return;
    this.io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("revealed");
            this.io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
  },
  bind(root) {
    if (!this.io || !root) return;
    $$("[data-reveal]", root).forEach((el) => {
      if (el.classList.contains("will-reveal")) return;
      el.classList.add("will-reveal");
      this.io.observe(el);
    });
  },
};

/* ---------- MOTION ---------- */
const Motion = {
  reduced: REDUCED,
  out(el) {
    return anim({
      targets: el,
      opacity: [1, 0],
      translateY: [0, 14],
      duration: 190,
      easing: "easeInQuad",
    }).finished;
  },
  in(el) {
    return anim({
      targets: el,
      opacity: [0, 1],
      translateY: [26, 0],
      duration: 430,
      easing: "easeOutCubic",
    }).finished;
  },
  heroIntro() {
    if (this._heroDone || !hasAnime()) {
      this._heroDone = true;
      return;
    }
    this._heroDone = true;
    window.anime({
      targets: "#page-home .hero-title .line-inner",
      translateY: ["112%", "0%"],
      duration: 950,
      easing: "easeOutExpo",
      delay: window.anime.stagger(120, { start: 150 }),
    });
    window.anime({
      targets: "#page-home .hero-fade",
      opacity: [0, 1],
      translateY: [18, 0],
      duration: 700,
      easing: "easeOutCubic",
      delay: window.anime.stagger(90, { start: 550 }),
    });
  },
};

/* ---------- MODAL ---------- */
const Modal = {
  isOpen: false,
  lastFocus: null,
  open(html) {
    const root = $("#modal-root");
    if (!this.isOpen) this.lastFocus = document.activeElement;
    root.innerHTML =
      '<div class="modal-backdrop" data-action="modal-close"></div>' +
      '<div class="modal" role="dialog" aria-modal="true">' +
      '<button type="button" class="modal-close" data-action="modal-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      html +
      "</div>";
    root.classList.add("open");
    document.body.classList.add("modal-open");
    this.isOpen = true;
    root.querySelector(".modal").scrollTop = 0;
    const c = root.querySelector(".modal-close");
    if (c) c.focus();
  },
  trap(e) {
    const root = $("#modal-root");
    const modal = root && root.querySelector(".modal");
    if (!modal) return;
    const focusable = $$(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      modal,
    ).filter((el) => el.getClientRects().length);
    if (!focusable.length) {
      e.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  },
  close(instant) {
    if (!this.isOpen) return;
    this.isOpen = false;
    const root = $("#modal-root");
    root.classList.remove("open");
    document.body.classList.remove("modal-open");
    setTimeout(
      () => {
        if (!this.isOpen) root.innerHTML = "";
      },
      instant ? 0 : 380,
    );
    if (this.lastFocus && this.lastFocus.focus) {
      try {
        this.lastFocus.focus();
      } catch (e) {}
    }
  },
};
