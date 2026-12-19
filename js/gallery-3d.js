"use strict";
/* ---------- 3D NATURE EXHIBITION GALLERY ---------- */
const Gallery3D = {
  overlay: null,
  THREE: null,
  renderer: null,
  scene: null,
  camera: null,
  raycaster: null,
  pointer: null,
  frames: [],
  frameTargets: [],
  textures: new Map(),
  shared: {},
  raf: 0,
  abort: null,
  closeTimer: 0,
  textureFrame: 0,
  hovered: null,
  detail: null,
  state: {
    region: "all",
    query: "",
    targetZ: 8,
    currentZ: 8,
    targetYaw: 0,
    currentYaw: 0,
    targetPitch: 0,
    currentPitch: 0,
    detailOpen: false,
    savedCamera: null,
  },

  token(name, fallback) {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return value || fallback;
  },

  supports() {
    if (window.innerWidth <= 900 || !window.matchMedia("(pointer:fine)").matches)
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
    const button = $(".gallery-3d-entry");
    if (button) button.hidden = !this.supports();
  },

  ensureOverlay() {
    if (this.overlay) return this.overlay;
    const overlay = document.createElement("div");
    overlay.id = "gallery-3d";
    overlay.className = "gallery-3d";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Triển lãm thiên nhiên Quảng Ngãi");
    overlay.innerHTML =
      '<div class="g3d-loading" id="g3d-loading"><span></span><p>Đang dựng không gian triển lãm…</p></div>' +
      '<canvas id="g3d-canvas" aria-label="Không gian triển lãm 3D"></canvas>' +
      '<div class="g3d-vignette"></div>' +
      '<header class="g3d-header"><div><span class="g3d-kicker">QUẢNG NGÃI · NATURE EXHIBITION</span><h2>A JOURNEY THROUGH NATURE</h2></div>' +
      '<button type="button" class="g3d-icon-btn" data-action="gallery-close" aria-label="Đóng triển lãm"><i class="fa-solid fa-xmark"></i></button></header>' +
      '<aside class="g3d-info"><span class="g3d-count" id="g3d-count"></span><strong id="g3d-region"></strong><p>Cuộn để tiến vào hành lang · Kéo để quan sát · Nhấp vào khung tranh</p></aside>' +
      '<div class="g3d-search"><i class="fa-solid fa-magnifying-glass"></i><input id="g3d-search" type="search" placeholder="Tìm địa điểm…" aria-label="Tìm địa điểm"><div class="g3d-search-results" id="g3d-search-results" hidden></div></div>' +
      '<div class="g3d-filters" aria-label="Lọc khu vực"><button type="button" data-action="gallery-region" data-region="all" class="active">Tất cả</button>' +
      '<button type="button" data-action="gallery-region" data-region="east">Phía Đông</button><button type="button" data-action="gallery-region" data-region="west">Phía Tây</button></div>' +
      '<div class="g3d-controls"><button type="button" data-action="gallery-prev" aria-label="Địa điểm trước"><i class="fa-solid fa-arrow-left"></i></button>' +
      '<button type="button" data-action="gallery-reset" aria-label="Về vị trí ban đầu"><i class="fa-solid fa-crosshairs"></i></button>' +
      '<button type="button" data-action="gallery-next" aria-label="Địa điểm tiếp theo"><i class="fa-solid fa-arrow-right"></i></button></div>' +
      '<div class="g3d-hover" id="g3d-hover" hidden><span></span><small>EXPLORE DESTINATION</small></div>' +
      '<div class="g3d-detail" id="g3d-detail" role="dialog" aria-modal="true" aria-label="Thông tin địa điểm"></div>' +
      '<p class="g3d-status" id="g3d-status" hidden></p>';
    document.body.appendChild(overlay);
    this.overlay = overlay;
    return overlay;
  },

  async open() {
    if (!this.supports()) return;
    clearTimeout(this.closeTimer);
    if (this.overlay) {
      this.overlay.hidden = false;
      this.overlay.classList.add("open");
      document.body.classList.add("gallery-3d-open");
      return;
    }
    const overlay = this.ensureOverlay();
    overlay.hidden = false;
    document.body.classList.add("gallery-3d-open");
    requestAnimationFrame(() => overlay.classList.add("open"));
    this.state.region = "all";
    this.state.query = "";
    this.state.detailOpen = false;
    this.state.savedCamera = null;
    this.setStatus("Đang tải Three.js…");
    try {
      this.THREE = await import("three");
      if (!this.overlay) return;
      this.initScene();
      this.bind();
      this.applyRegion("all");
      this.setStatus("");
      $("#g3d-loading").hidden = true;
      this.animate();
    } catch (err) {
      console.error("Không khởi tạo được 3D Gallery:", err);
      this.setStatus(
        "Không thể mở triển lãm 3D. Hãy thử trình duyệt hỗ trợ WebGL.",
      );
    }
  },

  close(immediate) {
    if (!this.overlay) return;
    clearTimeout(this.closeTimer);
    this.overlay.classList.remove("open");
    document.body.classList.remove("gallery-3d-open");
    const finish = () => {
      this.destroy();
      if (this.overlay) {
        this.overlay.remove();
        this.overlay = null;
      }
    };
    if (immediate) finish();
    else this.closeTimer = setTimeout(finish, 420);
  },

  setStatus(message) {
    const status = $("#g3d-status");
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  },

  initScene() {
    const THREE = this.THREE;
    const canvas = $("#g3d-canvas");
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(new THREE.Color(this.token("--forest-deep", "#0e2b25")));

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(
      new THREE.Color(this.token("--forest-deep", "#0e2b25")),
      0.018,
    );
    this.camera = new THREE.PerspectiveCamera(
      58,
      canvas.clientWidth / canvas.clientHeight,
      0.1,
      320,
    );
    this.camera.position.set(0, 1.72, 8);
    this.camera.rotation.order = "YXZ";
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.buildHall();
    this.buildSharedFrame();
  },

  buildHall() {
    const THREE = this.THREE;
    const forest = new THREE.Color(this.token("--forest", "#173f37"));
    const deep = new THREE.Color(this.token("--forest-deep", "#0e2b25"));
    const sand = new THREE.Color(this.token("--sand", "#e8d8b8"));
    const earth = new THREE.Color(this.token("--earth", "#bd7954"));
    const wallMat = new THREE.MeshStandardMaterial({
      color: forest,
      roughness: 0.88,
      metalness: 0.02,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: sand,
      roughness: 0.9,
      metalness: 0,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: earth,
      roughness: 0.72,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 285),
      floorMat,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.95, -125);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 285),
      wallMat,
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 4.4, -125);
    this.scene.add(ceiling);

    [-1, 1].forEach((side) => {
      const wall = new THREE.Mesh(
        new THREE.PlaneGeometry(285, 5.35),
        wallMat,
      );
      wall.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      wall.position.set(side * 4.5, 1.72, -125);
      wall.receiveShadow = true;
      this.scene.add(wall);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.16, 285),
        trimMat,
      );
      trim.position.set(side * 4.32, -0.72, -125);
      trim.receiveShadow = true;
      this.scene.add(trim);
    });

    const ambient = new THREE.HemisphereLight(0xf7f5ef, deep, 1.2);
    this.scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xf7f5ef, 2.15);
    sun.position.set(-3, 8, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    this.scene.add(sun);
    [-1, 1].forEach((side) => {
      const spot = new THREE.SpotLight(0xe8d8b8, 18, 30, 0.58, 0.8, 1);
      spot.position.set(side * 2.5, 3.8, 5);
      spot.target.position.set(side * 3.8, 1.5, -8);
      this.scene.add(spot, spot.target);
    });
    this.shared.hallMaterials = [wallMat, floorMat, trimMat];
  },

  buildSharedFrame() {
    const THREE = this.THREE;
    this.shared.frameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.token("--earth", "#bd7954")),
      roughness: 0.66,
      metalness: 0.12,
    });
    this.shared.edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.token("--sand", "#e8d8b8")),
      roughness: 0.72,
      metalness: 0.04,
    });
    this.shared.frameGeo = new THREE.BoxGeometry(3.25, 0.16, 0.22);
    this.shared.frameVerticalGeo = new THREE.BoxGeometry(0.16, 2.08, 0.22);
    this.shared.photoGeo = new THREE.PlaneGeometry(2.84, 1.82);
    this.shared.glassMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    });
  },

  applyRegion(region) {
    this.state.region = region || "all";
    const list =
      this.state.region === "all"
        ? Store.data.destinations.slice()
        : Store.data.destinations.filter(
            (d) => d.region === this.state.region,
          );
    const sorted = Store.sortDestinations(list, "featured");
    this.rebuildFrames(sorted);
    this.state.targetZ = 8;
    this.state.currentZ = 8;
    this.state.targetYaw = 0;
    this.state.currentYaw = 0;
    this.state.targetPitch = 0;
    this.state.currentPitch = 0;
    this.updateInfo();
    this.updateRegionButtons();
    this.renderSearch();
  },

  rebuildFrames(list) {
    const THREE = this.THREE;
    this.frames.forEach((frame) => {
      this.scene.remove(frame.group);
      frame.photoMaterial.dispose();
    });
    this.frames = [];
    this.frameTargets = [];
    list.forEach((destination, index) => {
      const side = index % 2 === 0 ? "left" : "right";
      const z = 6 - Math.floor(index / 2) * 4.2;
      const group = new THREE.Group();
      group.position.set(side === "left" ? -4.28 : 4.28, 1.65, z);
      group.rotation.y = side === "left" ? Math.PI / 2 : -Math.PI / 2;

      const frameMat = this.shared.frameMat;
      const edgeMat = this.shared.edgeMat;
      const top = new THREE.Mesh(this.shared.frameGeo, frameMat);
      top.position.y = 1.12;
      const bottom = new THREE.Mesh(this.shared.frameGeo, frameMat);
      bottom.position.y = -1.12;
      const left = new THREE.Mesh(
        this.shared.frameVerticalGeo,
        edgeMat,
      );
      left.position.x = -1.55;
      const right = new THREE.Mesh(
        this.shared.frameVerticalGeo,
        edgeMat,
      );
      right.position.x = 1.55;
      [top, bottom, left, right].forEach((mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      });

      const photoMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(this.token("--forest", "#173f37")),
      });
      const photo = new THREE.Mesh(this.shared.photoGeo, photoMaterial);
      photo.position.z = 0.135;
      photo.userData.frame = { destination, side, z };
      group.add(photo);
      const glass = new THREE.Mesh(
        this.shared.photoGeo,
        this.shared.glassMat,
      );
      glass.position.z = 0.145;
      group.add(glass);

      const frame = {
        destination,
        side,
        z,
        group,
        photo,
        photoMaterial,
        loaded: false,
        loading: false,
      };
      photo.userData.frame = frame;
      group.userData.frame = frame;
      this.scene.add(group);
      this.frames.push(frame);
      this.frameTargets.push(photo);
    });
    this.updateLazyTextures();
  },

  updateLazyTextures() {
    const z = this.state.currentZ;
    this.frames.forEach((frame) => {
      if (
        !frame.loaded &&
        !frame.loading &&
        Math.abs(frame.z - z) < 24
      )
        this.loadFrameTexture(frame);
    });
  },

  async loadFrameTexture(frame) {
    frame.loading = true;
    const image = frame.destination.images && frame.destination.images[0];
    const url = image && image.url ? image.url : CONFIG.FALLBACK_IMG;
    try {
      const texture = await this.getTexture(url);
      if (!this.scene || frame.photoMaterial.disposed) return;
      frame.photoMaterial.map = texture;
      frame.photoMaterial.color.set(0xffffff);
      frame.photoMaterial.needsUpdate = true;
      frame.loaded = true;
    } catch (e) {
      if (frame.photoMaterial && !frame.photoMaterial.disposed) {
        frame.photoMaterial.map = this.placeholderTexture();
        frame.photoMaterial.color.set(0xffffff);
        frame.photoMaterial.needsUpdate = true;
      }
    } finally {
      frame.loading = false;
    }
  },

  getTexture(url) {
    if (this.textures.has(url)) return this.textures.get(url);
    const THREE = this.THREE;
    const promise = new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
          texture.generateMipmaps = true;
          texture.needsUpdate = true;
          resolve(texture);
        },
        undefined,
        reject,
      );
    });
    this.textures.set(url, promise);
    return promise;
  },

  placeholderTexture() {
    if (this._placeholder) return this._placeholder;
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 512, 320);
    gradient.addColorStop(0, this.token("--forest", "#173f37"));
    gradient.addColorStop(1, this.token("--ocean", "#438d83"));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = "#f7f5ef";
    ctx.font = "600 28px Be Vietnam Pro";
    ctx.textAlign = "center";
    ctx.fillText("QUẢNG NGÃI", 256, 150);
    ctx.font = "400 18px Be Vietnam Pro";
    ctx.fillText("Ảnh đang tải hoặc không khả dụng", 256, 184);
    this._placeholder = new THREE.CanvasTexture(canvas);
    this._placeholder.colorSpace = THREE.SRGBColorSpace;
    return this._placeholder;
  },

  bind() {
    const overlay = this.overlay;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    overlay.addEventListener(
      "click",
      (event) => this.handleClick(event),
      { signal },
    );
    overlay.addEventListener(
      "input",
      (event) => {
        if (event.target.id === "g3d-search") {
          this.state.query = event.target.value;
          this.renderSearch();
        }
      },
      { signal },
    );
    window.addEventListener("resize", () => this.resize(), { signal });
    window.addEventListener("keydown", (event) => this.keydown(event), {
      signal,
    });
    const canvas = $("#g3d-canvas");
    canvas.addEventListener(
      "wheel",
      (event) => {
        if (this.state.detailOpen) return;
        event.preventDefault();
        this.state.targetZ = clamp(
          this.state.targetZ - event.deltaY * 0.008,
          this.hallEnd(),
          8,
        );
      },
      { passive: false, signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (event) => this.pointerDown(event),
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => this.pointerMove(event),
      { signal },
    );
    canvas.addEventListener(
      "pointerup",
      (event) => this.pointerUp(event),
      { signal },
    );
    canvas.addEventListener(
      "pointerleave",
      () => this.clearHover(),
      { signal },
    );
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.setStatus("Kết nối WebGL tạm thời bị gián đoạn.");
        cancelAnimationFrame(this.raf);
      },
      { signal },
    );
  },

  handleClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "gallery-close") this.close();
    else if (action === "gallery-region")
      this.applyRegion(button.dataset.region);
    else if (action === "gallery-prev") this.navigate(-1);
    else if (action === "gallery-next") this.navigate(1);
    else if (action === "gallery-reset") this.reset();
    else if (action === "gallery-search-result")
      this.focusDestination(button.dataset.id);
    else if (action === "gallery-detail-close") this.closeDetail();
    else if (action === "gallery-open-destination") {
      const id = button.dataset.id;
      this.close(true);
      Router.goDetail("destination", id);
    }
  },

  keydown(event) {
    if (event.key === "Escape") {
      if (this.state.detailOpen) this.closeDetail();
      else this.close();
    } else if (event.key === "ArrowLeft") this.navigate(-1);
    else if (event.key === "ArrowRight") this.navigate(1);
  },

  pointerDown(event) {
    if (this.state.detailOpen) return;
    this.drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  },

  pointerMove(event) {
    if (this.drag && this.drag.id === event.pointerId) {
      const dx = event.clientX - this.drag.x,
        dy = event.clientY - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) this.drag.moved = true;
      this.state.targetYaw = clamp(
        this.state.targetYaw - dx * 0.002,
        -0.58,
        0.58,
      );
      this.state.targetPitch = clamp(
        this.state.targetPitch + dy * 0.001,
        -0.16,
        0.16,
      );
      this.drag.x = event.clientX;
      this.drag.y = event.clientY;
      return;
    }
    this.raycast(event);
  },

  pointerUp(event) {
    if (!this.drag || this.drag.id !== event.pointerId) return;
    const moved = this.drag.moved;
    this.drag = null;
    if (!moved) this.raycast(event, true);
  },

  raycast(event, click) {
    const canvas = $("#g3d-canvas");
    const rect = canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.frameTargets, false)[0];
    const frame = hit && hit.object.userData.frame;
    if (click && frame) {
      this.openDetail(frame);
      return;
    }
    if (!click) this.setHover(frame, event.clientX, event.clientY);
  },

  setHover(frame, x, y) {
    if (this.hovered === frame) {
      const label = $("#g3d-hover");
      if (label && frame) {
        label.style.left = x + "px";
        label.style.top = y + "px";
      }
      return;
    }
    if (this.hovered) this.hovered.group.userData.hovered = false;
    this.hovered = frame;
    const label = $("#g3d-hover");
    if (!frame) {
      label.hidden = true;
      return;
    }
    frame.group.userData.hovered = true;
    label.querySelector("span").textContent = frame.destination.name;
    label.hidden = false;
    label.style.left = x + "px";
    label.style.top = y + "px";
  },

  clearHover() {
    if (this.hovered) this.hovered.group.userData.hovered = false;
    this.hovered = null;
    const label = $("#g3d-hover");
    if (label) label.hidden = true;
  },

  focusDestination(id) {
    const frame = this.frames.find((f) => f.destination.id === id);
    if (!frame) return;
    this.focusFrame(frame);
    const results = $("#g3d-search-results");
    if (results) results.hidden = true;
  },

  focusFrame(frame) {
    this.state.targetZ = clamp(frame.z + 1.45, this.hallEnd(), 8);
    this.state.targetYaw = frame.side === "left" ? 0.48 : -0.48;
    this.state.targetPitch = 0;
  },

  navigate(direction) {
    if (!this.frames.length) return;
    let nearest = this.frames[0],
      distance = Infinity;
    this.frames.forEach((frame) => {
      const d = Math.abs(frame.z - this.state.currentZ);
      if (d < distance) {
        distance = d;
        nearest = frame;
      }
    });
    const index = this.frames.indexOf(nearest);
    const next = this.frames[
      clamp(index + direction, 0, this.frames.length - 1)
    ];
    if (next) this.focusFrame(next);
  },

  reset() {
    this.state.targetZ = 8;
    this.state.targetYaw = 0;
    this.state.targetPitch = 0;
  },

  hallEnd() {
    if (!this.frames.length) return -1;
    return Math.min(...this.frames.map((f) => f.z)) - 1.8;
  },

  openDetail(frame) {
    if (!frame) return;
    const d = frame.destination;
    this.state.savedCamera = {
      z: this.state.targetZ,
      yaw: this.state.targetYaw,
      pitch: this.state.targetPitch,
    };
    this.state.detailOpen = true;
    const panel = $("#g3d-detail");
    const image = d.images && d.images[0] ? d.images[0] : null;
    const cats = (d.categories || [])
      .map((id) => Store.catName(id))
      .join(" · ");
    const highlights = (d.highlights || [])
      .slice(0, 4)
      .map((x) => "<li>" + esc(x) + "</li>")
      .join("");
    const source =
      image && image.sourceUrl
        ? '<a href="' +
          esc(image.sourceUrl) +
          '" target="_blank" rel="noopener">Nguồn ảnh · ' +
          esc(image.credit || "Xem nguồn") +
          "</a>"
        : "";
    panel.innerHTML =
      '<button type="button" class="g3d-detail-close" data-action="gallery-detail-close" aria-label="Đóng thông tin"><i class="fa-solid fa-xmark"></i></button>' +
      '<div class="g3d-detail-media"><img src="' +
      esc(image ? image.url : CONFIG.FALLBACK_IMG) +
      '" alt="' +
      esc(image && image.alt ? image.alt : d.name) +
      '"><span>' +
      (image && image.isIllustrative
        ? "Ảnh minh họa"
        : "Ảnh địa điểm") +
      "</span></div>" +
      '<div class="g3d-detail-body"><span class="g3d-detail-region">' +
      esc(Store.regionName(d.region)) +
      "</span><h3>" +
      esc(d.name) +
      "</h3><p>" +
      esc(d.shortDescription || d.description || "") +
      "</p>" +
      (cats ? '<p class="g3d-detail-cats">' + esc(cats) + "</p>" : "") +
      (highlights ? "<ul>" + highlights + "</ul>" : "") +
      (source ? '<div class="g3d-detail-source">' + source + "</div>" : "") +
      '<button type="button" class="g3d-detail-action" data-action="gallery-open-destination" data-id="' +
      esc(d.id) +
      '">Xem chi tiết địa điểm <i class="fa-solid fa-arrow-right"></i></button></div>';
    panel.classList.add("open");
    this.focusFrame(frame);
  },

  closeDetail() {
    const panel = $("#g3d-detail");
    if (panel) panel.classList.remove("open");
    this.state.detailOpen = false;
    if (this.state.savedCamera) {
      this.state.targetZ = this.state.savedCamera.z;
      this.state.targetYaw = this.state.savedCamera.yaw;
      this.state.targetPitch = this.state.savedCamera.pitch;
      this.state.savedCamera = null;
    }
  },

  renderSearch() {
    const results = $("#g3d-search-results");
    if (!results) return;
    const query = this.state.query.trim();
    if (!query) {
      results.hidden = true;
      results.innerHTML = "";
      return;
    }
    const list = Store.searchDestinations(query)
      .filter(
        (d) =>
          this.state.region === "all" || d.region === this.state.region,
      )
      .slice(0, 8);
    results.hidden = false;
    results.innerHTML = list.length
      ? list
          .map(
            (d) =>
              '<button type="button" data-action="gallery-search-result" data-id="' +
              esc(d.id) +
              '"><strong>' +
              esc(d.name) +
              "</strong><span>" +
              esc(Store.regionName(d.region)) +
              "</span></button>",
          )
          .join("")
      : '<p class="g3d-empty">Không tìm thấy địa điểm phù hợp.</p>';
  },

  updateRegionButtons() {
    $$("#gallery-3d [data-action='gallery-region']").forEach((button) =>
      button.classList.toggle(
        "active",
        button.dataset.region === this.state.region,
      ),
    );
  },

  updateInfo() {
    const count = $("#g3d-count");
    const region = $("#g3d-region");
    if (count) count.textContent = this.frames.length + " địa điểm";
    if (region)
      region.textContent =
        this.state.region === "all"
          ? "TOÀN CẢNH QUẢNG NGÃI"
          : Store.regionName(this.state.region).toUpperCase();
  },

  resize() {
    if (!this.renderer || !this.camera || !this.overlay) return;
    const canvas = $("#g3d-canvas");
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
  },

  animate() {
    if (!this.renderer || !this.scene || !this.camera) return;
    const ease = 0.065;
    this.state.currentZ +=
      (this.state.targetZ - this.state.currentZ) * ease;
    this.state.currentYaw +=
      (this.state.targetYaw - this.state.currentYaw) * ease;
    this.state.currentPitch +=
      (this.state.targetPitch - this.state.currentPitch) * ease;
    this.camera.position.set(0, 1.72, this.state.currentZ);
    this.camera.rotation.set(
      this.state.currentPitch,
      this.state.currentYaw,
      0,
      "YXZ",
    );
    this.frames.forEach((frame) => {
      const target = frame.group.userData.hovered ? 1.045 : 1;
      const scale = frame.group.scale.x;
      frame.group.scale.setScalar(scale + (target - scale) * 0.12);
    });
    if (++this.textureFrame % 8 === 0) this.updateLazyTextures();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(() => this.animate());
  },

  destroy() {
    cancelAnimationFrame(this.raf);
    if (this.abort) {
      this.abort.abort();
      this.abort = null;
    }
    if (this.scene) {
      const geometries = new Set(),
        materials = new Set(),
        textures = new Set();
      this.scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          const list = Array.isArray(object.material)
            ? object.material
            : [object.material];
          list.forEach((material) => {
            materials.add(material);
            if (material.map) textures.add(material.map);
          });
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
    }
    this.textures.forEach((promise) =>
      promise.then((texture) => texture.dispose()).catch(() => {}),
    );
    if (this._placeholder) this._placeholder.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.frames = [];
    this.frameTargets = [];
    this.textures.clear();
    this.shared = {};
    this._placeholder = null;
    this.hovered = null;
    this.drag = null;
  },
};

window.Gallery3D = Gallery3D;
