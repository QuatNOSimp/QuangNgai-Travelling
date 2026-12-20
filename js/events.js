"use strict";
/* ---------- GLOBAL EVENTS (delegation) ---------- */
const Events = {
  _deb: {},
  debounce(key, fn, ms) {
    clearTimeout(this._deb[key]);
    this._deb[key] = setTimeout(fn, ms || 240);
  },
  init() {
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#nav-account")) AuthUI.closeMenu();
      const t = e.target.closest("[data-action]");
      if (!t) return;
      const a = t.dataset.action,
        id = t.dataset.id;
      if (a !== "account-menu") AuthUI.closeMenu();
      switch (a) {
        case "lang":
          Translator.set(t.dataset.lang);
          break;
        case "login":
          Details.login();
          break;
        case "auth-register":
          AuthUI.open("register");
          break;
        case "auth-view":
          AuthUI.setView(t.dataset.view);
          break;
        case "auth-google":
          AuthUI.google(t);
          break;
        case "auth-toggle-pass": {
          const inp = document.getElementById(t.dataset.target);
          if (inp) {
            const show = inp.type === "password";
            inp.type = show ? "text" : "password";
            const ic = t.querySelector("i");
            if (ic)
              ic.className = show
                ? "fa-regular fa-eye-slash"
                : "fa-regular fa-eye";
          }
          break;
        }
        case "auth-resend":
          Auth.resend(
            (Auth.user && Auth.user.email) ||
              AuthUI.pendingEmail ||
              AuthUI.lastLoginEmail,
            t,
          );
          break;
        case "auth-signout":
          Auth.signOut();
          break;
        case "auth-continue":
          Modal.close();
          break;
        case "account-menu":
          AuthUI.toggleMenu();
          break;
        case "account-edit":
          AccountPage.startEdit();
          break;
        case "account-cancel":
          AccountPage.cancelEdit();
          break;
        case "account-retry-profile":
          AccountPage.reloadProfile();
          break;
        case "account-avatar":
          AccountPage.pickAvatar();
          break;
        case "avatar-confirm":
          AccountPage.uploadAvatar();
          break;
        case "avatar-cancel":
          AccountPage.cancelAvatar();
          break;
        case "account-edit-nav":
          AccountPage.pendingEdit = true;
          Menu.close();
          Router.go("account");
          break;
        case "checkout-login":
          AuthUI.open("login");
          break;
        case "menu-open":
          if (Menu.isOpen) Menu.close();
          else Menu.open(t);
          break;
        case "menu-close":
          Menu.close();
          break;
        case "cart-open":
          Menu.close();
          Modal.close(true);
          Cart.open();
          break;
        case "cart-close":
          Cart.close();
          break;
        case "checkout-demo":
        case "checkout-open":
          Menu.close();
          Checkout.open();
          break;
        case "checkout-method":
          Checkout.setMethod(t.dataset.method);
          break;
        case "checkout-copy":
          Checkout.copy(t.dataset.copy);
          break;
        case "checkout-proof-remove":
          Checkout.clearProof(true);
          break;
        case "checkout-done":
          Modal.close();
          Router.go("shop");
          break;
        case "cart-go-shop":
          Cart.close();
          Router.go("shop");
          break;
        case "shop-clear":
          ShopPage.state.query = "";
          ShopPage.update();
          break;
        case "shop-3d-open":
          Shop3D.open();
          break;
        case "shop-3d-close":
        case "shop-3d-fallback":
          Shop3D.close();
          break;
        case "shop-3d-enter":
          Shop3D.requestPointerLock();
          break;
        case "shop-3d-card-close":
          Shop3D.closeCard();
          break;
        case "shop-3d-add":
          Shop3D.addToCart(id);
          break;
        case "shop-3d-fav":
          Shop3D.toggleFavorite(id);
          break;
        case "shop-3d-watch":
          Shop3D.toggleWatchLater(id);
          break;
        case "shop-3d-focus":
          Shop3D.focusProduct(id);
          break;
        case "shop-3d-cart":
          Cart.open();
          break;
        case "shop-3d-settings":
          Shop3D.toggleSettings();
          break;
        case "shop-3d-quality":
          Shop3D.setQuality(t.dataset.quality);
          break;
        case "shop-3d-filter":
          Shop3D.setCategory(t.dataset.category);
          break;
        case "shop-3d-saved":
          Shop3D.toggleSaved();
          break;
        case "retry-boot":
          location.reload();
          break;
        case "scroll-down": {
          const s = $("#home-intro");
          if (s) s.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
          break;
        }
        case "goto":
          Menu.close();
          Router.go(t.dataset.route, {
            region: t.dataset.region,
            category: t.dataset.category,
            group: t.dataset.group,
          });
          break;
        case "open-destination":
          Menu.close();
          Modal.close(true);
          if (typeof Gallery3D !== "undefined")
            Gallery3D.close(true);
          Router.goDetail("destination", id);
          break;
        case "open-itinerary":
          Menu.close();
          Modal.close(true);
          Router.goDetail("itinerary", id);
          break;
        case "open-product":
          Details.product(id);
          break;
        case "modal-close":
          Modal.close();
          break;
        case "fav-toggle":
          if (t.matches(".fav-btn")) e.preventDefault();
          Favorites.toggle(id);
          // Đang ở trang tài khoản → render lại để danh sách yêu thích cập nhật ngay
          if (Router.current === "account" && Pages.built.account)
            AccountPage.render();
          break;
        case "share":
          Share.do(t.dataset.title || "Quảng Ngãi");
          break;
        case "map-directions":
          Menu.close();
          Modal.close(true);
          if (Router.current === "map" && MapPage.ready)
            MapPage.openDirections(id);
          else {
            MapPage.state.routeTarget = id;
            Router.go("map");
          }
          break;
        case "view-on-map":
          Modal.close(true);
          MapPage.state.focus = id;
          Router.go("map");
          break;
        case "gallery-set": {
          const d = Store.dest(DestinationPage.currentId);
          if (!d) break;
          const i = parseInt(t.dataset.index, 10);
          const im = d.images[i];
          if (im) {
            const main = $("#dd-main-img");
            main.src = im.url;
            main.alt = im.alt;
            $$(".dd-thumb").forEach((x) =>
              x.classList.toggle("active", x === t),
            );
            if (hasAnime())
              window.anime({ targets: main, opacity: [0.4, 1], duration: 350 });
          }
          break;
        }
        case "lightbox-open": {
          const d = Store.dest(DestinationPage.currentId);
          if (d && d.images.length) Lightbox.open(d.images, 0);
          break;
        }
        case "lightbox-close":
          Lightbox.close();
          break;
        case "lightbox-prev":
          Lightbox.step(-1);
          break;
        case "lightbox-next":
          Lightbox.step(1);
          break;
        case "add-cart": {
          const q = $("#modal-qty");
          Cart.add(id, q ? q.value : 1);
          const p = Store.prod(id);
          Toast.show(
            "Đã thêm “" + (p ? p.name : id) + "” vào giỏ hàng.",
            "success",
          );
          break;
        }
        case "qty-plus":
        case "qty-minus": {
          const q = $("#modal-qty");
          if (q)
            q.value = clamp(
              (parseInt(q.value, 10) || 1) + (a === "qty-plus" ? 1 : -1),
              1,
              99,
            );
          break;
        }
        case "cart-inc": {
          const it = Cart.items.find((i) => i.id === id);
          if (it) Cart.setQty(id, it.qty + 1);
          break;
        }
        case "cart-dec": {
          const it = Cart.items.find((i) => i.id === id);
          if (it) Cart.setQty(id, it.qty - 1);
          break;
        }
        case "cart-remove":
          Cart.remove(id);
          break;
        case "explore-region":
          ExplorePage.state.region = t.dataset.region;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-cat": {
          const c = t.dataset.cat,
            arr = ExplorePage.state.categories;
          const i = arr.indexOf(c);
          if (i >= 0) arr.splice(i, 1);
          else arr.push(c);
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        }
        case "explore-season":
          ExplorePage.state.season = t.dataset.season;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-suit": {
          const s = t.dataset.suit,
            arr = ExplorePage.state.suitable;
          const i = arr.indexOf(s);
          if (i >= 0) arr.splice(i, 1);
          else arr.push(s);
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        }
        case "explore-view":
          ExplorePage.state.view = t.dataset.view;
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "gallery-open":
          if (typeof Gallery3D !== "undefined") Gallery3D.open();
          break;
        case "explore-clear":
          ExplorePage.state.query = "";
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-more":
          ExplorePage.state.shown += Store.data.explore.pageSize;
          ExplorePage.update();
          break;
        case "explore-reset":
          ExplorePage.state = {
            query: "",
            region: "all",
            categories: [],
            season: "all",
            suitable: [],
            sort: "featured",
            view: ExplorePage.state.view,
            shown: Store.data.explore.pageSize,
          };
          ExplorePage.syncControls();
          ExplorePage.update();
          break;
        case "explore-filters-toggle":
          $("#explore-filters").classList.toggle("open");
          break;
        case "shop-cat":
          ShopPage.state.category = t.dataset.cat;
          ShopPage.update();
          break;
        case "shop-reset":
          ShopPage.state = { query: "", category: "all", sort: "default" };
          ShopPage.update();
          break;
        case "itin-group":
          ItinPage.state.group = t.dataset.group;
          ItinPage.update();
          break;
        case "itin-region":
          ItinPage.state.region = t.dataset.region;
          ItinPage.update();
          break;
        case "itin-reset":
          ItinPage.state = { group: "all", region: "all", theme: "all" };
          ItinPage.update();
          break;
        case "map-region":
          MapPage.setRegion(t.dataset.region);
          break;
        case "map-zoom":
          MapPage.zoom(parseFloat(t.dataset.step));
          break;
        case "map-reset":
          MapPage.reset();
          break;
        case "map-marker":
          MapPage.focus(id);
          break;
        case "map-panel-close":
          MapPage.closePanel();
          break;
        case "map-cat":
          MapPage.state.cat = t.dataset.cat;
          MapPage.applyFilter();
          break;
        case "map-dist":
          MapPage.setDistance(t.dataset.dist);
          break;
        case "map-search-clear": {
          MapPage.state.query = "";
          MapPage.applyFilter();
          const inp = $('[data-input="map-search"]');
          if (inp) inp.focus();
          break;
        }
        case "map-locate":
          MapLocator.locate();
          break;
        case "map-fullscreen":
          MapPage.fullscreen();
          break;
        case "map-sidebar-toggle":
          MapPage.toggleSidebar();
          break;
        case "map-sheet-toggle":
          MobileApp.toggleMapSheet();
          break;
        case "map-retry":
          MapPage.retry();
          break;
        case "map-route-close":
          MapDirections.close();
          break;
        case "map-route-clear":
          MapDirections.clearRoute();
          break;
        case "map-route-origin-geo":
          MapLocator.locate((c) => {
            MapDirections.origin = {
              label: "Vị trí của tôi",
              coords: [c.lng, c.lat],
            };
            MapDirections.syncOriginUI();
          });
          break;
        case "map-route-profile":
          MapDirections.profile = t.dataset.profile;
          MapDirections.syncProfileUI();
          if (MapDirections.route && MapDirections.origin) MapDirections.calc();
          break;
        case "map-route-calc":
          MapDirections.calc();
          break;
        case "map-detail":
          Router.goDetail("destination", id);
          break;
      }
    });
    document.addEventListener("submit", (e) => {
      if (e.target.id === "checkout-form") {
        e.preventDefault();
        Checkout.submit();
      }
      if (e.target.id === "auth-form") {
        e.preventDefault();
        AuthUI.submit();
      }
      if (e.target.id === "profile-form") {
        e.preventDefault();
        AccountPage.save();
      }
      if (e.target.id === "password-form") {
        e.preventDefault();
        AccountPage.changePassword();
      }
    });
    document.addEventListener("input", (e) => {
      const k = e.target.dataset.input;
      if (!k) return;
      const v = e.target.value;
      if (k === "checkout") {
        Checkout.draft[e.target.name] = v;
        return;
      }
      this.debounce(k, () => {
        if (k === "explore-search") {
          ExplorePage.state.query = v;
          ExplorePage.state.shown = Store.data.explore.pageSize;
          const c = $(".search-clear");
          if (c) c.hidden = !v;
          ExplorePage.update();
        }
        if (k === "shop-search") {
          ShopPage.state.query = v;
          ShopPage.update();
        }
        if (k === "shop-3d-search") {
          Shop3D.search(v);
        }
        if (k === "map-search") {
          MapPage.state.query = v;
          MapPage.applyFilter();
        }
      });
    });
    document.addEventListener("change", (e) => {
      const k = e.target.dataset.change;
      if (k === "avatar-file") {
        AccountPage.onAvatarFile(e.target);
      }
      if (k === "explore-sort") {
        ExplorePage.state.sort = e.target.value;
        ExplorePage.update();
      }
      if (k === "shop-sort") {
        ShopPage.state.sort = e.target.value;
        ShopPage.update();
      }
      if (k === "itin-theme") {
        ItinPage.state.theme = e.target.value;
        ItinPage.update();
      }
      if (k === "map-route-origin") {
        const d = e.target.value ? Store.dest(e.target.value) : null;
        MapDirections.origin =
          d && d.coordinates.lat != null
            ? {
                id: d.id,
                label: d.name,
                coords: [d.coordinates.lng, d.coordinates.lat],
              }
            : null;
        MapDirections.syncOriginUI();
      }
      if (k === "modal-qty") {
        e.target.value = clamp(parseInt(e.target.value, 10) || 1, 1, 99);
      }
      if (k === "checkout-proof") {
        Checkout.setProof(e.target);
      }
      if (e.target.closest(".gtranslate_wrapper"))
        Translator.syncUI(Translator.current());
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Tab" && Menu.isOpen) Menu.trap(e);
      else if (e.key === "Tab" && Modal.isOpen) Modal.trap(e);
      else if (e.key === "Tab" && Cart.isOpen) Cart.trap(e);
      if (e.key === "Escape") {
        if (Shop3D.overlay) Shop3D.onEscape();
        if (Lightbox.isOpen) Lightbox.close();
        else {
          Modal.close();
          Cart.close();
          Menu.close();
          AuthUI.closeMenu();
          if (Router.current === "map") {
            MapPage.closePanel();
            MapDirections.close();
          }
        }
      }
      if (Lightbox.isOpen && e.key === "ArrowLeft") Lightbox.step(-1);
      if (Lightbox.isOpen && e.key === "ArrowRight") Lightbox.step(1);
    });
    document.addEventListener(
      "error",
      (e) => {
        const el = e.target;
        if (el && el.id === "checkout-qr-img") {
          el.hidden = true;
          const fb = $("#checkout-qr-fallback");
          if (fb) fb.hidden = false;
          return;
        }
        if (
          el &&
          el.tagName === "IMG" &&
          (el.classList.contains("acct-avatar-img") ||
            el.classList.contains("nav-acct-img"))
        ) {
          el.style.display = "none";
          return;
        }
        if (el && el.tagName === "IMG" && !el.dataset.fb) {
          el.dataset.fb = "1";
          el.src = CONFIG.FALLBACK_IMG;
        }
      },
      true,
    );
    $$(".mm-links a").forEach((a) =>
      a.addEventListener("click", () => Menu.close()),
    );
    window
      .matchMedia("(min-width: 901px)")
      .addEventListener("change", (q) => q.matches && Menu.close());
  },
};
