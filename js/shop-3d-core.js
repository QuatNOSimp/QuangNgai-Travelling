"use strict";

const Shop3D = {
  overlay: null,
  THREE: null,
  renderer: null,
  scene: null,
  camera: null,
  raycaster: null,
  environment: null,
  player: null,
  raf: 0,
  lastTime: 0,
  selectedId: null,
  focusMode: false,
  restoreMode: false,
  focusTarget: null,
  focusCameraTarget: null,
  savedCamera: null,
  cartTween: null,
  watchLater: [],
  state: {
    category: "all",
    query: "",
    quality: "medium",
    pointerLocked: false,
  },

  supports() {
    if (
      window.innerWidth <= 900 ||
      !window.matchMedia("(pointer:fine)").matches
    )
      return false;
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ||
        canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  },

  initEntry() {
    const entry = $(".shop-3d-entry");
    if (entry) entry.hidden = !this.supports();
  },

  ensureOverlay() {
    if (this.overlay) return this.overlay;
    const overlay = document.createElement("div");
    overlay.id = "shop-3d";
    overlay.className = "shop-3d";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Cửa hàng đặc sản 3D");
    overlay.innerHTML =
      '<div class="s3d-loading" id="s3d-loading"><div class="s3d-loader-mark"><i class="fa-solid fa-store"></i></div><span>ĐANG DỰNG CỬA HÀNG OCOP</span><strong id="s3d-loading-text">Đang tải Three.js…</strong><div class="s3d-loading-bar"><i></i></div><button type="button" class="btn btn-line" data-action="shop-3d-fallback" hidden id="s3d-fallback">Quay lại cửa hàng thường</button></div>' +
      '<canvas id="s3d-canvas" aria-label="Không gian cửa hàng đặc sản 3D"></canvas>' +
      '<div class="s3d-vignette"></div>' +
      '<header class="s3d-header"><div><span>CỬA HÀNG OCOP · QUẢNG NGÃI</span><h2>THƯƠNG HIỆU ĐỊA PHƯƠNG</h2></div><div class="s3d-head-actions"><button type="button" data-action="shop-3d-saved" aria-label="Danh sách đã lưu"><i class="fa-regular fa-bookmark"></i></button><button type="button" data-action="shop-3d-settings" aria-label="Cài đặt đồ họa"><i class="fa-solid fa-sliders"></i></button><button type="button" data-action="shop-3d-cart" aria-label="Mở giỏ hàng"><i class="fa-solid fa-bag-shopping"></i><b id="s3d-cart-count">0</b></button><button type="button" data-action="shop-3d-close" aria-label="Thoát cửa hàng 3D"><i class="fa-solid fa-xmark"></i></button></div></header>' +
      '<aside class="s3d-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-input="shop-3d-search" placeholder="Tìm đặc sản…"><div id="s3d-search-results" class="s3d-search-results" hidden></div></aside>' +
      '<nav class="s3d-categories" id="s3d-categories" aria-label="Lọc danh mục"></nav>' +
      '<div class="s3d-crosshair"></div>' +
      '<div class="s3d-pointer" id="s3d-pointer" hidden><strong>NHẤP ĐỂ BƯỚC VÀO CỬA HÀNG</strong><span>WASD để di chuyển · Chuột để xoay · ESC để thả chuột</span><button type="button" class="btn btn-primary" data-action="shop-3d-enter">Bắt đầu tham quan</button></div>' +
      '<div class="s3d-help"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Di chuyển</span><span><i class="fa-solid fa-mouse"></i> Xoay camera</span><span><i class="fa-solid fa-crosshairs"></i> Nhấp sản phẩm</span></div>' +
      '<div class="s3d-card" id="s3d-card" hidden></div>' +
      '<aside class="s3d-settings" id="s3d-settings" hidden><h3>Cài đặt đồ họa</h3><p>Chế độ điều chỉnh độ phân giải, bóng đổ, chi tiết trang trí, hạt môi trường và chất lượng kết cấu.</p><div class="s3d-quality" id="s3d-quality"><button type="button" data-action="shop-3d-quality" data-quality="low">Low</button><button type="button" data-action="shop-3d-quality" data-quality="medium">Medium</button><button type="button" data-action="shop-3d-quality" data-quality="high">High</button><button type="button" data-action="shop-3d-quality" data-quality="ultra">Ultra</button></div><button type="button" class="btn btn-line btn-sm" data-action="shop-3d-settings">Đóng</button></aside>' +
      '<aside class="s3d-saved" id="s3d-saved" hidden><div><h3>Đã lưu</h3><button type="button" data-action="shop-3d-saved" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div><div id="s3d-saved-list"></div></aside>' +
      '<p class="s3d-status" id="s3d-status" hidden></p>';
    document.body.appendChild(overlay);
    this.overlay = overlay;
    return overlay;
  },

  async open() {
    if (!this.supports()) {
      Toast.show(
        "Cửa hàng 3D cần desktop có WebGL và chuột chính xác.",
        "info",
      );
      return;
    }
    if (this._opening || this.renderer) return;
    this._opening = true;
    const overlay = this.ensureOverlay();
    overlay.hidden = false;
    document.body.classList.add("shop-3d-open");
    try {
      this.watchLater = JSON.parse(
        localStorage.getItem(CONFIG.WATCH_LATER_KEY) || "[]",
      );
      if (!Array.isArray(this.watchLater)) this.watchLater = [];
    } catch (e) {
      this.watchLater = [];
    }
    this.setStatus("Đang tải Three.js…");
    try {
      this.THREE = await import("three");
      if (!this.overlay) return;
      if (typeof window.Shop3DPlayer === "undefined") {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "js/shop-3d-player.js";
          script.onload = resolve;
          script.onerror = () =>
            reject(new Error("Không nạp được js/shop-3d-player.js"));
          document.head.appendChild(script);
        });
      }
      const loadingText = $("#s3d-loading-text");
      if (loadingText) loadingText.textContent = "Đang dựng cửa hàng…";
      this.initScene();
      this.renderCategories();
      this.bind();
      this.applyFilter();
      this.applyQuality(this.state.quality);
      this.updateCartBadge();
      $("#s3d-loading").hidden = true;
      $("#s3d-pointer").hidden = false;
      this.animate();
    } catch (error) {
      console.error("Không khởi tạo được cửa hàng 3D:", error);
      this.setStatus(
        "Không thể khởi tạo cửa hàng 3D. Hãy quay lại cửa hàng thường.",
      );
      const fallback = $("#s3d-fallback");
      if (fallback) fallback.hidden = false;
    } finally {
      this._opening = false;
    }
  },

  initScene() {
    const THREE = this.THREE;
    const canvas = $("#s3d-canvas");
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e2b25);
    this.scene.fog = new THREE.FogExp2(0x0e2b25, 0.018);
    this.camera = new THREE.PerspectiveCamera(
      60,
      canvas.clientWidth / canvas.clientHeight,
      0.1,
      80,
    );
    this.camera.position.set(0, 1.65, 10.5);
    this.camera.rotation.order = "YXZ";
    this.raycaster = new THREE.Raycaster();
    this._lookMatrix = new THREE.Matrix4();
    this._lookQuat = new THREE.Quaternion();
    this._center = new THREE.Vector2(0, 0);
    const categories = Store.data.categories || [];
    this.environment = new Shop3DEnvironment(THREE, this.scene);
    this.environment.build(categories, Store.data.products || []);
    this.player = new Shop3DPlayer(
      THREE,
      this.camera,
      canvas,
      this.environment.colliders,
      () => this.pointerLockChanged(),
    );
    this.player.bind();
  },

  bind() {
    this._onCanvasClick = this.onCanvasClick.bind(this);
    this._onResize = this.onResize.bind(this);
    this._onPointerLock = this.pointerLockChanged.bind(this);
    this._onContext = (e) => e.preventDefault();
    $("#s3d-canvas").addEventListener("click", this._onCanvasClick);
    document.addEventListener("pointerlockchange", this._onPointerLock);
    window.addEventListener("resize", this._onResize);
    document.addEventListener("contextmenu", this._onContext);
    this._onCardWheel = (e) => e.stopPropagation();
    $("#s3d-card").addEventListener("wheel", this._onCardWheel, {
      passive: true,
    });
  },
  unbind() {
    const canvas = $("#s3d-canvas");
    if (canvas && this._onCanvasClick)
      canvas.removeEventListener("click", this._onCanvasClick);
    if (this._onPointerLock)
      document.removeEventListener("pointerlockchange", this._onPointerLock);
    if (this._onResize) window.removeEventListener("resize", this._onResize);
    if (this._onContext)
      document.removeEventListener("contextmenu", this._onContext);
    const card = $("#s3d-card");
    if (card && this._onCardWheel)
      card.removeEventListener("wheel", this._onCardWheel);
  },

  onCanvasClick() {
    if (this.selectedId) return;
    const canvas = $("#s3d-canvas");
    if (document.pointerLockElement !== canvas) {
      this.requestPointerLock();
      return;
    }
    this.raycaster.setFromCamera(this._center, this.camera);
    const hit = this.raycaster.intersectObjects(
      this.environment.productMeshes,
      false,
    )[0];
    if (hit && hit.object.userData.productId)
      this.focusProduct(hit.object.userData.productId);
  },

  pointerLockChanged() {
    const locked = document.pointerLockElement === $("#s3d-canvas");
    this.state.pointerLocked = locked;
    const prompt = $("#s3d-pointer");
    if (prompt) prompt.hidden = locked || !!this.selectedId;
    if (!locked && this.player) this.player.keys.clear();
  },

  requestPointerLock() {
    if (this.player) this.player.requestLock();
  },

  onResize() {
    if (!this.renderer || !this.camera) return;
    const canvas = $("#s3d-canvas");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  },

  animate() {
    if (!this.renderer || !this.scene || !this.camera) return;
    const now = performance.now();
    const delta = this.lastTime ? (now - this.lastTime) / 1000 : 0;
    this.lastTime = now;
    if (this.player) this.player.update(delta);
    if (this.environment) this.environment.update(delta, now / 1000);
    this.updateFocus();
    this.updateCartTween(now);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(() => this.animate());
  },

  updateFocus() {
    if (!this.focusMode && !this.restoreMode) return;
    if (this.focusMode) {
      this.camera.position.lerp(this.focusCameraTarget, 0.08);
      this._lookMatrix.lookAt(
        this.camera.position,
        this.focusTarget,
        this.camera.up,
      );
      this._lookQuat.setFromRotationMatrix(this._lookMatrix);
      this.camera.quaternion.slerp(this._lookQuat, 0.12);
      if (this.camera.position.distanceTo(this.focusCameraTarget) < 0.08)
        this.focusMode = false;
    }
    if (this.restoreMode) {
      this.camera.position.lerp(this.savedCamera.position, 0.12);
      this.camera.quaternion.slerp(this.savedCamera.quaternion, 0.12);
      if (
        this.camera.position.distanceTo(this.savedCamera.position) < 0.08 &&
        this.camera.quaternion.angleTo(this.savedCamera.quaternion) < 0.08
      ) {
        this.restoreMode = false;
        this.savedCamera = null;
        if (this.player) this.player.setEnabled(true);
      }
    }
  },

  updateCartTween(now) {
    if (!this.cartTween) return;
    const t = Math.min(1, (now - this.cartTween.start) / 620);
    const eased = 1 - Math.pow(1 - t, 3);
    this.cartTween.mesh.position.lerpVectors(
      this.cartTween.from,
      this.cartTween.to,
      eased,
    );
    this.cartTween.mesh.scale.setScalar(1 - eased * 0.72);
    if (t >= 1) {
      this.scene.remove(this.cartTween.mesh);
      this.cartTween.mesh.geometry.dispose();
      this.cartTween.mesh.material.dispose();
      this.cartTween = null;
      const cart = document.querySelector('[data-action="shop-3d-cart"]');
      if (cart && hasAnime())
        window.anime({
          targets: cart,
          scale: [1.18, 1],
          duration: 420,
          easing: "easeOutBack",
        });
    }
  },

  setStatus(message) {
    const status = $("#s3d-status");
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  },

  renderCategories() {
    const categories = Store.data.categories || [];
    const wrap = $("#s3d-categories");
    if (!wrap) return;
    wrap.innerHTML =
      '<button type="button" data-action="shop-3d-filter" data-category="all" class="active">Tất cả</button>' +
      categories
        .map(
          (category) =>
            '<button type="button" data-action="shop-3d-filter" data-category="' +
            esc(category.id) +
            '">' +
            esc(category.name || category.label || category.id) +
            "</button>",
        )
        .join("");
  },

  setCategory(category) {
    this.state.category = category;
    $$("#s3d-categories button").forEach((button) =>
      button.classList.toggle("active", button.dataset.category === category),
    );
    this.applyFilter();
  },

  search(query) {
    this.state.query = query || "";
    this.applyFilter();
    this.renderSearchResults();
  },

  applyFilter() {
    if (!this.environment) return;
    const count = this.environment.setFilter(
      this.state.category,
      this.state.query,
    );
    this.setStatus(count + " sản phẩm đang hiển thị trong cửa hàng 3D.");
    window.clearTimeout(this._statusTimer);
    this._statusTimer = window.setTimeout(() => this.setStatus(""), 1200);
  },

  renderSearchResults() {
    const wrap = $("#s3d-search-results");
    if (!wrap) return;
    const q = norm(this.state.query);
    if (!q) {
      wrap.hidden = true;
      wrap.innerHTML = "";
      return;
    }
    const list = (Store.data.products || [])
      .filter((product) =>
        norm(
          product.name +
            " " +
            (product.summary || "") +
            " " +
            (product.origin || ""),
        ).includes(q),
      )
      .slice(0, 8);
    wrap.innerHTML = list.length
      ? list
          .map(
            (product) =>
              '<button type="button" data-action="shop-3d-focus" data-id="' +
              esc(product.id) +
              '"><img src="' +
              esc(product.image || CONFIG.FALLBACK_IMG) +
              '" alt=""><span><strong>' +
              esc(product.name) +
              "</strong><small>" +
              esc(product.origin || "") +
              "</small></span></button>",
          )
          .join("")
      : "<p>Không tìm thấy sản phẩm.</p>";
    wrap.hidden = false;
  },

  focusProduct(id) {
    const product = Store.prod(id);
    const group = this.environment?.productGroups.get(id);
    if (!product || !group) return;
    if (!this.savedCamera) {
      this.savedCamera = {
        position: this.camera.position.clone(),
        quaternion: this.camera.quaternion.clone(),
      };
    }
    this.selectedId = id;
    this.focusTarget = new this.THREE.Vector3();
    group.getWorldPosition(this.focusTarget);
    this.focusCameraTarget = this.focusTarget
      .clone()
      .add(new this.THREE.Vector3(0, 0.15, 2.65));
    this.focusMode = true;
    this.restoreMode = false;
    if (this.player) this.player.setEnabled(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.showProduct(product);
  },

  showProduct(product) {
    const card = $("#s3d-card");
    if (!card) return;
    const category = Store.catName(product.category);
    const related = (Store.data.products || [])
      .filter(
        (item) => item.id !== product.id && item.category === product.category,
      )
      .slice(0, 3);
    card.innerHTML =
      '<button type="button" class="s3d-card-close" data-action="shop-3d-card-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
      '<div class="s3d-card-image"><img src="' +
      esc(product.image || CONFIG.FALLBACK_IMG) +
      '" alt="' +
      esc(product.name) +
      '"></div><div class="s3d-card-body"><span>' +
      esc(category) +
      "</span><h3>" +
      esc(product.name) +
      "</h3>" +
      (product.origin
        ? '<p class="s3d-origin"><i class="fa-solid fa-location-dot"></i>' +
          esc(product.origin) +
          "</p>"
        : "") +
      (product.description ? "<p>" + esc(product.description) + "</p>" : "") +
      (product.badge
        ? '<b class="s3d-badge"><i class="fa-solid fa-award"></i>' +
          esc(product.badge) +
          "</b>"
        : "") +
      '<div class="s3d-price">' +
      Tpl.price(product.price) +
      "<small>/ " +
      esc(product.unit || "sản phẩm") +
      "</small></div>" +
      '<div class="s3d-card-actions"><button type="button" class="btn btn-primary" data-action="shop-3d-add" data-id="' +
      esc(product.id) +
      '"><i class="fa-solid fa-bag-shopping"></i> Thêm vào giỏ</button><button type="button" data-action="shop-3d-fav" data-id="' +
      esc(product.id) +
      '" aria-label="Yêu thích"><i class="' +
      (Favorites.has(product.id) ? "fa-solid" : "fa-regular") +
      ' fa-heart"></i></button><button type="button" data-action="shop-3d-watch" data-id="' +
      esc(product.id) +
      '" aria-label="Xem sau"><i class="' +
      (this.watchLater.includes(product.id) ? "fa-solid" : "fa-regular") +
      ' fa-bookmark"></i></button></div>' +
      (related.length
        ? '<div class="s3d-related"><small>SẢN PHẨM CÙNG DANH MỤC</small>' +
          related
            .map(
              (item) =>
                '<button type="button" data-action="shop-3d-focus" data-id="' +
                esc(item.id) +
                '">' +
                esc(item.name) +
                "</button>",
            )
            .join("") +
          "</div>"
        : "") +
      "</div>";
    card.hidden = false;
    const cardBody = card.querySelector(".s3d-card-body");
    if (cardBody) cardBody.scrollTop = 0;
  },

  closeCard() {
    const card = $("#s3d-card");
    if (card) card.hidden = true;
    this.selectedId = null;
    this.focusMode = false;
    if (this.savedCamera) {
      this.restoreMode = true;
      if (this.player) this.player.setEnabled(false);
    }
    const prompt = $("#s3d-pointer");
    if (prompt)
      prompt.hidden = document.pointerLockElement === $("#s3d-canvas");
  },

  addToCart(id) {
    const product = Store.prod(id);
    if (!product) return;
    Cart.add(id, 1);
    Toast.show("Đã thêm “" + product.name + "” vào giỏ hàng.", "success");
    this.updateCartBadge();
    this.startCartTween(id);
  },

  startCartTween(id) {
    const group = this.environment?.productGroups.get(id);
    if (!group || !this.renderer) return;
    if (this.cartTween) {
      this.scene.remove(this.cartTween.mesh);
      this.cartTween.mesh.geometry.dispose();
      this.cartTween.mesh.material.dispose();
      this.cartTween = null;
    }
    const from = new this.THREE.Vector3();
    group.getWorldPosition(from);
    const button = document.querySelector('[data-action="shop-3d-cart"]');
    const rect = button?.getBoundingClientRect();
    const target = new this.THREE.Vector3();
    if (rect) {
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 2 - 1;
      const y = -((rect.top + rect.height / 2) / window.innerHeight) * 2 + 1;
      target.set(x, y, 0.95).unproject(this.camera);
    } else {
      target.copy(this.camera.position);
    }
    const mesh = new this.THREE.Mesh(
      new this.THREE.BoxGeometry(0.42, 0.42, 0.42),
      new this.THREE.MeshBasicMaterial({ color: 0xe8d8b8 }),
    );
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.cartTween = { mesh, from, to: target, start: performance.now() };
  },

  toggleFavorite(id) {
    Favorites.toggle(id);
    const card = $("#s3d-card");
    const button = card?.querySelector('[data-action="shop-3d-fav"]');
    if (button) {
      const icon = button.querySelector("i");
      icon.className =
        (Favorites.has(id) ? "fa-solid" : "fa-regular") + " fa-heart";
    }
  },

  toggleWatchLater(id) {
    if (this.watchLater.includes(id))
      this.watchLater = this.watchLater.filter((item) => item !== id);
    else this.watchLater.push(id);
    try {
      localStorage.setItem(
        CONFIG.WATCH_LATER_KEY,
        JSON.stringify(this.watchLater),
      );
    } catch (e) {
      Toast.show(
        "Không thể lưu danh sách xem sau trên trình duyệt này.",
        "info",
      );
    }
    const card = $("#s3d-card");
    const button = card?.querySelector('[data-action="shop-3d-watch"]');
    if (button) {
      const icon = button.querySelector("i");
      icon.className =
        (this.watchLater.includes(id) ? "fa-solid" : "fa-regular") +
        " fa-bookmark";
    }
  },

  toggleSaved() {
    const panel = $("#s3d-saved");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) this.renderSaved();
  },

  renderSaved() {
    const list = $("#s3d-saved-list");
    if (!list) return;
    const ids = Array.from(new Set(Favorites.list.concat(this.watchLater)));
    list.innerHTML = ids.length
      ? ids
          .map((id) => {
            const product = Store.prod(id);
            if (!product) return "";
            return (
              '<button type="button" data-action="shop-3d-focus" data-id="' +
              esc(id) +
              '"><img src="' +
              esc(product.image || CONFIG.FALLBACK_IMG) +
              '" alt=""><span><strong>' +
              esc(product.name) +
              "</strong><small>" +
              (Favorites.has(id) ? "Yêu thích" : "Xem sau") +
              "</small></span></button>"
            );
          })
          .join("")
      : "<p>Chưa có sản phẩm đã lưu.</p>";
  },

  toggleSettings() {
    const panel = $("#s3d-settings");
    if (panel) panel.hidden = !panel.hidden;
  },

  applyQuality(quality) {
    if (!this.renderer) return;
    const presets = {
      low: { ratio: 0.75, shadow: false, size: 512, exposure: 1 },
      medium: { ratio: 1, shadow: true, size: 1024, exposure: 1.06 },
      high: { ratio: 1.35, shadow: true, size: 2048, exposure: 1.09 },
      ultra: { ratio: 1.75, shadow: true, size: 2048, exposure: 1.12 },
    };
    const preset = presets[quality] || presets.medium;
    this.state.quality = quality;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, preset.ratio),
    );
    this.renderer.shadowMap.enabled = preset.shadow;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMappingExposure = preset.exposure;
    if (this.environment) this.environment.setQuality(quality);
    $$("#s3d-quality button").forEach((button) =>
      button.classList.toggle("active", button.dataset.quality === quality),
    );
  },

  setQuality(quality) {
    if (!["low", "medium", "high", "ultra"].includes(quality)) return;
    this.applyQuality(quality);
  },

  updateCartBadge() {
    const badge = $("#s3d-cart-count");
    if (badge) badge.textContent = Cart.count();
  },

  onEscape() {
    if (!this.overlay) return;
    if (this.selectedId) {
      this.closeCard();
      return;
    }
    const settings = $("#s3d-settings");
    if (settings && !settings.hidden) {
      settings.hidden = true;
      return;
    }
    const saved = $("#s3d-saved");
    if (saved && !saved.hidden) saved.hidden = true;
  },

  close() {
    if (document.pointerLockElement) document.exitPointerLock();
    cancelAnimationFrame(this.raf);
    this.unbind();
    window.clearTimeout(this._statusTimer);
    if (this.cartTween && this.scene) {
      this.scene.remove(this.cartTween.mesh);
      this.cartTween.mesh.geometry.dispose();
      this.cartTween.mesh.material.dispose();
    }
    if (this.player) {
      this.player.destroy();
      this.player = null;
    }
    if (this.environment) {
      this.environment.dispose();
      this.environment = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
    document.body.classList.remove("shop-3d-open");
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.raycaster = null;
    this.THREE = null;
    this.selectedId = null;
    this.focusMode = false;
    this.restoreMode = false;
    this.savedCamera = null;
    this.focusTarget = null;
    this.focusCameraTarget = null;
    this.cartTween = null;
    this.lastTime = 0;
    this.raf = 0;
    this._opening = false;
    this._lookMatrix = null;
    this._lookQuat = null;
    this._center = null;
    this.state.pointerLocked = false;
  },
};

window.Shop3D = Shop3D;
