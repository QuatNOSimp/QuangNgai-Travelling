"use strict";
/* ---------- FAVORITES (demo localStorage) ---------- */
const Favorites = {
  list: [],
  load() {
    try {
      this.list = JSON.parse(localStorage.getItem(CONFIG.FAVORITES_KEY)) || [];
    } catch (e) {
      this.list = [];
    }
    if (!Array.isArray(this.list)) this.list = [];
  },
  save() {
    try {
      localStorage.setItem(CONFIG.FAVORITES_KEY, JSON.stringify(this.list));
    } catch (e) {}
  },
  has(id) {
    return this.list.indexOf(id) >= 0;
  },
  toggle(id) {
    if (this.has(id)) {
      this.list = this.list.filter((x) => x !== id);
      Toast.show("Đã bỏ lưu yêu thích.", "info");
    } else {
      this.list.push(id);
      Toast.show("Đã lưu vào yêu thích (demo trên trình duyệt).", "success");
    }
    this.save();
    $$('[data-action="fav-toggle"][data-id="' + id + '"]').forEach((b) => {
      const on = this.has(id);
      b.classList.toggle("active", on);
      const checkbox = b.querySelector(".fav-hidden-checkbox");
      if (checkbox) {
        checkbox.checked = on;
        b.setAttribute(
          "aria-label",
          on ? "Bỏ yêu thích" : "Thêm vào yêu thích",
        );
      } else {
        b.innerHTML =
          '<i class="' +
          (on ? "fa-solid" : "fa-regular") +
          ' fa-heart"></i> ' +
          (on ? "Đã lưu" : "Lưu yêu thích");
      }
    });
  },
};

/* ---------- SHARE ---------- */
const Share = {
  async do(title) {
    const url = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: title, url: url });
        return;
      } catch (e) {}
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
        Toast.show("Đã sao chép liên kết.", "success");
        return;
      } catch (e) {}
    }
    Toast.show("Liên kết: " + url, "info");
  },
};
