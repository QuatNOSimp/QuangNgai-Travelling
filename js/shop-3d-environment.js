"use strict";

window.Shop3DEnvironment = class {
  constructor(THREE, scene) {
    this.THREE = THREE;
    this.scene = scene;
    this.colliders = [];
    this.productMeshes = [];
    this.productGroups = new Map();
    this.categoryGroups = new Map();
    this.textures = new Set();
    this.shared = {};
  }

  token(name, fallback) {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return value || fallback;
  }

  build(categories, products) {
    const THREE = this.THREE;
    const forest = new THREE.Color(this.token("--forest", "#173f37"));
    const deep = new THREE.Color(this.token("--forest-deep", "#0e2b25"));
    const sand = new THREE.Color(this.token("--sand", "#e8d8b8"));
    const earth = new THREE.Color(this.token("--earth", "#bd7954"));
    const teal = new THREE.Color(this.token("--teal", "#438d83"));

    const floorMat = new THREE.MeshStandardMaterial({
      color: sand,
      roughness: 0.82,
      metalness: 0.02,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: forest,
      roughness: 0.9,
      metalness: 0.02,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: earth,
      roughness: 0.72,
      metalness: 0.04,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: teal,
      roughness: 0.4,
      metalness: 0.45,
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      wallMat,
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 5;
    this.scene.add(ceiling);

    [-13, 13].forEach((x) => {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 5, 26),
        wallMat,
      );
      wall.position.set(x, 2.5, 0);
      wall.receiveShadow = true;
      this.scene.add(wall);
    });
    [-13, 13].forEach((z) => {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(26, 5, 0.25),
        wallMat,
      );
      wall.position.set(0, 2.5, z);
      wall.receiveShadow = true;
      this.scene.add(wall);
    });

    const hemi = new THREE.HemisphereLight(0xf7f5ef, deep, 1.15);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xf7f5ef, 2.1);
    sun.position.set(-5, 8, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    this.scene.add(sun);
    [-8, 0, 8].forEach((x) => {
      const spot = new THREE.SpotLight(0xe8d8b8, 12, 24, 0.55, 0.75, 1);
      spot.position.set(x, 4.7, 8);
      spot.target.position.set(x, 1.2, -4);
      this.scene.add(spot, spot.target);
    });

    const byCategory = new Map();
    products.forEach((product) => {
      if (!byCategory.has(product.category)) {
        byCategory.set(product.category, []);
      }
      byCategory.get(product.category).push(product);
    });

    categories.forEach((category, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = (col - 1) * 7;
      const z = (row - 1) * 7;
      const shelf = this.buildShelf(
        category,
        x,
        z,
        woodMat,
        metalMat,
        byCategory.get(category.id) || [],
      );
      this.categoryGroups.set(category.id, shelf.group);
      this.colliders.push({
        minX: x - 2.65,
        maxX: x + 2.65,
        minZ: z - 0.82,
        maxZ: z + 0.82,
      });
    });

    this.buildCounter(woodMat, metalMat);
    this.buildDecor(forest, earth, teal);
    this.buildParticles();
    this.shared = { floorMat, wallMat, woodMat, metalMat };
  }

  buildShelf(category, x, z, woodMat, metalMat, products) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.category = category.id;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(5.25, 0.16, 1.18),
      woodMat,
    );
    frame.position.y = 0.12;
    frame.castShadow = true;
    frame.receiveShadow = true;
    group.add(frame);

    [0.55, 1.18, 1.81].forEach((y) => {
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(5.1, 0.11, 1.08),
        woodMat,
      );
      shelf.position.y = y;
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      group.add(shelf);
    });

    [-2.48, 2.48].forEach((sx) => {
      const side = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.15, 1.18),
        metalMat,
      );
      side.position.set(sx, 1.08, 0);
      side.castShadow = true;
      group.add(side);
    });

    const sign = this.buildSign(category.label || category.name || category.id);
    sign.position.set(0, 2.35, 0.15);
    group.add(sign);
    this.scene.add(group);

    products.forEach((product, index) => {
      const level = Math.floor(index / 6);
      const slot = index % 6;
      if (level > 2) return;
      const proxy = this.buildProduct(
        product,
        (slot - 2.5) * 0.78,
        0.75 + level * 0.63,
        0.66,
      );
      group.add(proxy);
    });
    return { group };
  }

  buildProduct(product, x, y, z) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.userData.productId = product.id;

    const proxyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.token("--warm-white", "#f7f5ef")),
      roughness: 0.64,
      metalness: 0.02,
    });
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.46, 0.34),
      proxyMat,
    );
    proxy.castShadow = true;
    proxy.receiveShadow = true;
    proxy.userData.productId = product.id;
    group.add(proxy);

    const imageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0,
    });
    const image = new THREE.Mesh(
      new THREE.PlaneGeometry(0.49, 0.37),
      imageMat,
    );
    image.position.z = 0.176;
    image.userData.productId = product.id;
    group.add(image);
    this.loadTexture(product, imageMat);

    this.productGroups.set(product.id, group);
    this.productMeshes.push(proxy, image);
    this.scene.add(group);
    return group;
  }

  loadTexture(product, material) {
    const THREE = this.THREE;
    const loader = new THREE.TextureLoader();
    const fallback = () => {
      const texture = this.createFallbackTexture(product.name);
      material.map = texture;
      material.needsUpdate = true;
      this.textures.add(texture);
    };
    loader.load(
      product.image || "",
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        material.map = texture;
        material.needsUpdate = true;
        this.textures.add(texture);
      },
      undefined,
      fallback,
    );
  }

  createFallbackTexture(name) {
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e8d8b8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#173f37";
    ctx.font = "600 34px Arial";
    ctx.textAlign = "center";
    ctx.fillText("QUẢNG NGÃI", 256, 145);
    ctx.font = "500 28px Arial";
    ctx.fillText(name || "Đặc sản", 256, 210);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  buildSign(text) {
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#173f37";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#e8d8b8";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.fillStyle = "#f7f5ef";
    ctx.font = "700 54px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.add(texture);
    const mat = new THREE.MeshBasicMaterial({ map: texture });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.78), mat);
    sign.userData.sign = true;
    return sign;
  }

  buildCounter(woodMat, metalMat) {
    const THREE = this.THREE;
    const counter = new THREE.Group();
    counter.position.set(0, 0, -10.35);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 1.1, 1.45),
      woodMat,
    );
    base.position.y = 0.55;
    base.castShadow = true;
    base.receiveShadow = true;
    counter.add(base);
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(6.45, 0.14, 1.65),
      metalMat,
    );
    top.position.y = 1.16;
    top.castShadow = true;
    counter.add(top);
    const sign = this.buildSign("QUẦY THANH TOÁN");
    sign.position.set(0, 2.15, 0.15);
    counter.add(sign);
    this.scene.add(counter);
    this.colliders.push({
      minX: -3.25,
      maxX: 3.25,
      minZ: -11.15,
      maxZ: -9.55,
    });
  }

  buildDecor(forest, earth, teal) {
    const THREE = this.THREE;
    [-11, 11].forEach((x) => {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.58, 0.72, 12),
        new THREE.MeshStandardMaterial({ color: earth, roughness: 0.82 }),
      );
      pot.position.set(x, 0.36, -10);
      pot.castShadow = true;
      this.scene.add(pot);
      const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 2.3, 10),
        new THREE.MeshStandardMaterial({ color: forest, roughness: 0.9 }),
      );
      leaves.position.set(x, 1.52, -10);
      leaves.castShadow = true;
      this.scene.add(leaves);
    });
    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 32),
      new THREE.MeshBasicMaterial({ color: teal, transparent: true, opacity: 0.35 }),
    );
    sea.position.set(-11.85, 2.3, 0);
    sea.rotation.y = Math.PI / 2;
    this.scene.add(sea);
  }

  buildParticles() {
    const THREE = this.THREE;
    const positions = new Float32Array(180);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = (Math.random() - 0.5) * 24;
      positions[i + 1] = Math.random() * 4.5;
      positions[i + 2] = (Math.random() - 0.5) * 24;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xe8d8b8,
      size: 0.025,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geometry, material);
    this.scene.add(this.particles);
  }

  setFilter(category, query) {
    const q = norm(query || "").replace(/\s+/g, " ").trim();
    let count = 0;
    this.productGroups.forEach((group, id) => {
      const product = Store.prod(id);
      const categoryMatch =
        category === "all" || !category || product.category === category;
      const hay = norm(
        product.name +
          " " +
          (product.summary || "") +
          " " +
          (product.origin || "") +
          " " +
          (product.description || ""),
      );
      const queryMatch = !q || hay.indexOf(q) >= 0;
      const visible = categoryMatch && queryMatch;
      group.visible = visible;
      if (visible) count += 1;
    });
    this.categoryGroups.forEach((group, id) => {
      group.scale.setScalar(
        category === "all" || category === id ? 1 : 0.94,
      );
    });
    return count;
  }

  setQuality(quality) {
    if (!this.particles) return;
    this.particles.visible = quality !== "low";
  }

  dispose() {
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        const list = Array.isArray(object.material)
          ? object.material
          : [object.material];
        list.forEach((material) => materials.add(material));
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.textures.forEach((texture) => texture.dispose());
    this.textures.clear();
    this.productMeshes = [];
    this.productGroups.clear();
    this.categoryGroups.clear();
    this.colliders = [];
  }
};
