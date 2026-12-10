"use strict";
/* ---------- LIGHTBOX ---------- */
const Lightbox = {
  images: [],
  index: 0,
  isOpen: false,
  open(images, index) {
    this.images = images;
    this.index = index || 0;
    this.isOpen = true;
    let root = $("#lightbox-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "lightbox-root";
      document.body.appendChild(root);
    }
    root.innerHTML =
      '<div class="lb-backdrop" data-action="lightbox-close"></div>' +
      '<button type="button" class="lb-close" data-action="lightbox-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      '<button type="button" class="lb-nav lb-prev" data-action="lightbox-prev" aria-label="Ảnh trước"><i class="fa-solid fa-chevron-left"></i></button>' +
      '<figure class="lb-figure"><img id="lb-img" src="" alt=""><figcaption id="lb-cap"></figcaption></figure>' +
      '<button type="button" class="lb-nav lb-next" data-action="lightbox-next" aria-label="Ảnh sau"><i class="fa-solid fa-chevron-right"></i></button>' +
      '<span class="lb-count" id="lb-count"></span>';
    root.classList.add("open");
    document.body.classList.add("modal-open");
    this.render();
  },
  render() {
    const im = this.images[this.index];
    if (!im) return;
    const img = $("#lb-img");
    img.src = im.url;
    img.alt = im.alt || "";
    $("#lb-cap").textContent =
      (im.alt || "") + (im.isIllustrative ? " · ảnh minh họa" : "");
    $("#lb-count").textContent = this.index + 1 + " / " + this.images.length;
    if (hasAnime())
      window.anime({
        targets: "#lb-img",
        opacity: [0.3, 1],
        scale: [0.98, 1],
        duration: 350,
        easing: "easeOutCubic",
      });
  },
  step(d) {
    this.index = (this.index + d + this.images.length) % this.images.length;
    this.render();
  },
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const r = $("#lightbox-root");
    if (r) {
      r.classList.remove("open");
      r.innerHTML = "";
    }
    document.body.classList.remove("modal-open");
  },
};
