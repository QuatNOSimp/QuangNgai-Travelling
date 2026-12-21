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
    this.textureCache = new Map();
    this.pendingTextures = new Map();
    this.textureWarned = new Set();
    this.qualityGroups = new Map();
    this.leafMeshes = [];
    this.shared = {};
    this.quality = "medium";
    this.disposed = false;
    this.geometryCache = new Map();
    this.packageMats = new Map();
    this.categoryAccentMats = new Map();
    this.categoryAccents = new Map();
    this.detailGroups = [];
    this.surfaceMaps = null;
  }

  token(name, fallback) {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return value || fallback;
  }

  boxGeo(w, h, d) {
    const key = w + "x" + h + "x" + d;
    let geo = this.geometryCache.get(key);
    if (!geo) {
      geo = new this.THREE.BoxGeometry(w, h, d);
      this.geometryCache.set(key, geo);
    }
    return geo;
  }

  makeSurfaceTextures() {
    const THREE = this.THREE;
    const make = (draw) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      draw(canvas.getContext("2d"));
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = this.textureAnisotropy();
      this.textures.add(tex);
      return tex;
    };
    const wood = make((ctx) => {
      ctx.fillStyle = "#cfc2ae";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 46; i += 1) {
        ctx.strokeStyle =
          "rgba(92,62,38," + (0.05 + Math.random() * 0.12) + ")";
        ctx.lineWidth = 0.6 + Math.random() * 1.8;
        const y = Math.random() * 256;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          80,
          y + (Math.random() - 0.5) * 14,
          170,
          y + (Math.random() - 0.5) * 14,
          256,
          y + (Math.random() - 0.5) * 8,
        );
        ctx.stroke();
      }
    });
    const stone = make((ctx) => {
      ctx.fillStyle = "#d9d3c5";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i += 1) {
        ctx.fillStyle =
          Math.random() > 0.5
            ? "rgba(120,105,80,0.10)"
            : "rgba(255,250,235,0.12)";
        ctx.fillRect(
          Math.random() * 256,
          Math.random() * 256,
          1 + Math.random() * 2.4,
          1 + Math.random() * 2.4,
        );
      }
    });
    stone.repeat.set(8, 8);
    const metal = make((ctx) => {
      ctx.fillStyle = "#d2d2cf";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 220; i += 1) {
        ctx.fillStyle = "rgba(70,80,78," + (0.03 + Math.random() * 0.07) + ")";
        ctx.fillRect(0, Math.random() * 256, 256, 0.7);
      }
    });
    this.surfaceMaps = { wood, stone, metal };
  }

  categoryAccent(index, palette) {
    const cycle = [palette.earth, palette.teal, palette.sand, palette.forest];
    return cycle[index % cycle.length].clone();
  }

  accentMaterial(categoryId) {
    let mat = this.categoryAccentMats.get(categoryId);
    if (!mat) {
      const color =
        this.categoryAccents.get(categoryId) || new this.THREE.Color("#bd7954");
      mat = new this.THREE.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.08,
      });
      this.categoryAccentMats.set(categoryId, mat);
    }
    return mat;
  }

  packageMaterial(categoryId) {
    let mat = this.packageMats.get(categoryId);
    if (!mat) {
      const warm = new this.THREE.Color(this.token("--paper", "#f7f5ef"));
      const accent = this.categoryAccents.get(categoryId);
      if (accent) warm.lerp(accent, 0.14);
      mat = new this.THREE.MeshStandardMaterial({
        color: warm,
        roughness: 0.52,
        metalness: 0.03,
      });
      this.packageMats.set(categoryId, mat);
    }
    return mat;
  }

  zoneMotif(category, products) {
    const text = norm(
      [category.id, category.name || ""]
        .concat(products.map((p) => (p.name || "") + " " + (p.origin || "")))
        .join(" "),
    );
    if (/bien|ly son|sa huynh|ca |mam|rong|muoi/.test(text)) return "sea";
    if (/nui|rung|mang den|tra bong|que|sam|mac ca|mat ong/.test(text))
      return "mountain";
    if (/thu cong|gui|tre dan|may tre/.test(text)) return "weave";
    if (/banh tet|banh/.test(text)) return "cake";
    if (/ocop/.test(text)) return "star";
    if (/do uong|ruou|che bien/.test(text)) return "drop";
    if (/nong san|tu nhien/.test(text)) return "stalk";
    if (/am thuc|song tra|don|keo|duong/.test(text)) return "river";
    return "leaf";
  }

  drawZoneMotif(ctx, key, w, h, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const cx = w / 2,
      cy = h / 2;
    if (key === "sea" || key === "river") {
      const rows = key === "sea" ? 4 : 3;
      for (let r = 0; r < rows; r += 1) {
        const y = cy - 30 + r * 28;
        ctx.beginPath();
        ctx.moveTo(cx - 115, y);
        if (key === "sea") {
          for (let x = -115; x < 115; x += 23)
            ctx.quadraticCurveTo(
              cx + x + 11.5,
              y + ((x / 23) % 2 === 0 ? -12 : 12),
              cx + x + 23,
              y,
            );
        } else {
          ctx.bezierCurveTo(cx - 40, y - 26, cx + 40, y + 26, cx + 115, y);
        }
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx + (key === "sea" ? 70 : -70), cy - 72, 15, 0, Math.PI * 2);
      ctx.stroke();
    } else if (key === "mountain") {
      ctx.beginPath();
      ctx.moveTo(cx - 120, cy + 50);
      ctx.lineTo(cx - 45, cy - 55);
      ctx.lineTo(cx + 5, cy + 10);
      ctx.lineTo(cx + 55, cy - 35);
      ctx.lineTo(cx + 120, cy + 50);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 80, cy - 70, 26, 11, -0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 62, cy - 60);
      ctx.lineTo(cx + 98, cy - 80);
      ctx.stroke();
    } else if (key === "weave") {
      for (let i = -3; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 26 - 40, cy - 70);
        ctx.lineTo(cx + i * 26 + 40, cy + 70);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + i * 26 + 40, cy - 70);
        ctx.lineTo(cx + i * 26 - 40, cy + 70);
        ctx.stroke();
      }
    } else if (key === "cake") {
      ctx.strokeRect(cx - 62, cy - 62, 124, 124);
      ctx.strokeRect(cx - 40, cy - 40, 80, 80);
      ctx.beginPath();
      ctx.moveTo(cx - 62, cy);
      ctx.lineTo(cx + 62, cy);
      ctx.moveTo(cx, cy - 62);
      ctx.lineTo(cx, cy + 62);
      ctx.stroke();
    } else if (key === "star") {
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 72 : 30;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = cx + Math.cos(a) * r,
          py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (key === "drop") {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 75);
      ctx.bezierCurveTo(cx + 55, cy - 10, cx + 45, cy + 55, cx, cy + 55);
      ctx.bezierCurveTo(cx - 45, cy + 55, cx - 55, cy - 10, cx, cy - 75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + 15, 18, 0, Math.PI * 2);
      ctx.stroke();
    } else if (key === "stalk") {
      ctx.beginPath();
      ctx.moveTo(cx, cy + 75);
      ctx.lineTo(cx, cy - 60);
      ctx.stroke();
      for (let i = 0; i < 5; i += 1) {
        const y = cy - 55 + i * 24;
        ctx.beginPath();
        ctx.ellipse(cx - 20, y, 20, 8, 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx + 20, y + 10, 20, 8, -0.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34, 70, 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy + 52);
      ctx.lineTo(cx + 24, cy - 52);
      ctx.stroke();
    }
    ctx.restore();
  }

  buildZoneBackdrop(category, products, shelfHeight) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    const accent =
      this.categoryAccents.get(category.id) || new THREE.Color("#bd7954");
    const height = shelfHeight + 0.95;
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0e2b25";
    ctx.fillRect(0, 0, 384, 512);
    this.drawZoneMotif(
      ctx,
      this.zoneMotif(category, products),
      384,
      300,
      "#" + accent.getHexString(),
    );
    ctx.fillStyle = "#f7f5ef";
    ctx.font = "700 26px Arial";
    ctx.textAlign = "center";
    ctx.fillText(this.truncate(category.name || category.id, 24), 192, 372);
    const origins = Array.from(
      new Set(products.map((p) => p.origin).filter(Boolean)),
    )
      .slice(0, 2)
      .join(" · ");
    ctx.fillStyle = "#e8d8b8";
    ctx.font = "500 17px Arial";
    ctx.fillText(this.truncate(origins, 34), 192, 408);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.textureAnisotropy();
    this.textures.add(tex);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, height),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    board.position.set(0, height / 2, -0.68);
    group.add(board);
    const railGeo = this.boxGeo(5.3, 0.06, 0.08);
    [0.03, height - 0.03].forEach((y) => {
      const bar = new THREE.Mesh(railGeo, this.accentMaterial(category.id));
      bar.position.set(0, y, -0.66);
      group.add(bar);
    });
    const inlay = new THREE.Mesh(
      this.boxGeo(5.6, 0.012, 2.0),
      new THREE.MeshStandardMaterial({
        color: accent.clone().multiplyScalar(0.8),
        roughness: 0.9,
        metalness: 0.02,
      }),
    );
    inlay.position.set(0, 0.006, 1.4);
    inlay.receiveShadow = true;
    group.add(inlay);
    return group;
  }

  build(categories, products) {
    const THREE = this.THREE;
    const forest = new THREE.Color(this.token("--forest", "#173f37"));
    const deep = new THREE.Color(this.token("--forest-deep", "#0e2b25"));
    const sand = new THREE.Color(this.token("--sand", "#e8d8b8"));
    const earth = new THREE.Color(this.token("--earth", "#bd7954"));
    const teal = new THREE.Color(this.token("--ocean", "#438d83"));
    const warm = new THREE.Color(this.token("--paper", "#f7f5ef"));

    const core = this.createQualityGroup("core");
    const standard = this.createQualityGroup("standard");
    const advanced = this.createQualityGroup("advanced");
    const effects = this.createQualityGroup("effects");
    this.createQualityGroup("ultra");

    const floorMat = new THREE.MeshStandardMaterial({
      color: sand,
      roughness: 0.76,
      metalness: 0.03,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: forest,
      roughness: 0.86,
      metalness: 0.02,
    });
    const panelMat = new THREE.MeshStandardMaterial({
      color: deep,
      roughness: 0.78,
      metalness: 0.04,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: earth,
      roughness: 0.66,
      metalness: 0.04,
    });
    const woodDarkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(earth).multiplyScalar(0.68),
      roughness: 0.72,
      metalness: 0.03,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: teal,
      roughness: 0.34,
      metalness: 0.62,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: warm,
      roughness: 0.16,
      metalness: 0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: sand,
      roughness: 0.58,
      metalness: 0.08,
    });

    this.shared = {
      floorMat,
      wallMat,
      panelMat,
      woodMat,
      woodDarkMat,
      metalMat,
      glassMat,
      accentMat,
      core,
      standard,
      advanced,
      effects,
    };

    this.makeSurfaceTextures();
    floorMat.map = this.surfaceMaps.stone;
    woodMat.map = this.surfaceMaps.wood;
    woodDarkMat.map = this.surfaceMaps.wood;
    metalMat.map = this.surfaceMaps.metal;

    this.buildArchitecture(core, standard, {
      floorMat,
      wallMat,
      panelMat,
      woodMat,
      woodDarkMat,
      metalMat,
      accentMat,
    });
    this.buildLighting(core, deep, sand);

    const byCategory = new Map();
    products.forEach((product) => {
      if (!byCategory.has(product.category)) {
        byCategory.set(product.category, []);
      }
      byCategory.get(product.category).push(product);
    });

    const categoryCount = categories.length;
    const columns = Math.min(
      3,
      Math.max(1, Math.ceil(Math.sqrt(categoryCount))),
    );
    const rows = Math.max(1, Math.ceil(categoryCount / columns));
    categories.forEach((category, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = (col - (columns - 1) / 2) * 7.5;
      const z = (row - (rows - 1) / 2) * 7.5;
      this.categoryAccents.set(
        category.id,
        this.categoryAccent(index, { forest, teal, sand, earth }),
      );
      const shelf = this.buildShelf(
        category,
        x,
        z,
        byCategory.get(category.id) || [],
        { woodMat, woodDarkMat, metalMat, accentMat },
      );
      this.categoryGroups.set(category.id, shelf.group);
      core.add(shelf.group);
      shelf.group.add(
        this.buildZoneBackdrop(
          category,
          byCategory.get(category.id) || [],
          shelf.height,
        ),
      );
      this.colliders.push({
        minX: x - 2.65,
        maxX: x + 2.65,
        minZ: z - 0.82,
        maxZ: z + 0.82,
      });
    });

    this.buildCounter(core, { woodMat, woodDarkMat, metalMat, accentMat });
    this.buildDecor(standard, advanced, {
      forest,
      earth,
      teal,
      woodMat,
      woodDarkMat,
      metalMat,
      glassMat,
      accentMat,
    });
    this.buildParticles(effects);
    this.setQuality("medium");
  }

  createQualityGroup(name) {
    const group = new this.THREE.Group();
    group.name = "quality-" + name;
    this.scene.add(group);
    this.qualityGroups.set(name, group);
    return group;
  }

  buildArchitecture(core, standard, mats) {
    const THREE = this.THREE;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      mats.floorMat,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    core.add(floor);

    const tileGeometry = new THREE.BoxGeometry(0.025, 0.012, 25.5);
    const tileMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.token("--sand", "#e8d8b8")).multiplyScalar(
        0.82,
      ),
      roughness: 0.92,
    });
    for (let x = -10; x <= 10; x += 2.5) {
      const line = new THREE.Mesh(tileGeometry, tileMat);
      line.position.set(x, 0.008, 0);
      line.receiveShadow = true;
      standard.add(line);
    }
    const crossGeometry = new THREE.BoxGeometry(25.5, 0.012, 0.025);
    for (let z = -10; z <= 10; z += 2.5) {
      const line = new THREE.Mesh(crossGeometry, tileMat);
      line.position.set(0, 0.009, z);
      line.receiveShadow = true;
      standard.add(line);
    }

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      mats.panelMat,
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 5;
    core.add(ceiling);

    [-13, 13].forEach((x) => {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 5, 26),
        mats.wallMat,
      );
      wall.position.set(x, 2.5, 0);
      wall.receiveShadow = true;
      core.add(wall);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.16, 25.7),
        mats.woodMat,
      );
      trim.position.set(x + (x < 0 ? 0.19 : -0.19), 0.22, 0);
      trim.castShadow = true;
      standard.add(trim);
    });
    [-13, 13].forEach((z) => {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(26, 5, 0.25),
        mats.wallMat,
      );
      wall.position.set(0, 2.5, z);
      wall.receiveShadow = true;
      core.add(wall);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(25.7, 0.16, 0.34),
        mats.woodMat,
      );
      trim.position.set(0, 0.22, z + (z < 0 ? 0.19 : -0.19));
      trim.castShadow = true;
      standard.add(trim);
    });

    [-9, -3, 3, 9].forEach((x) => {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.18, 25.7),
        mats.woodMat,
      );
      beam.position.set(x, 4.84, 0);
      beam.castShadow = true;
      standard.add(beam);
    });
    [-9, -3, 3, 9].forEach((z) => {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(25.7, 0.18, 0.16),
        mats.woodMat,
      );
      beam.position.set(0, 4.84, z);
      beam.castShadow = true;
      standard.add(beam);
    });

    const frameMat = new THREE.MeshStandardMaterial({
      color: mats.accentMat.color,
      roughness: 0.48,
      metalness: 0.28,
    });
    [-10, 0, 10].forEach((x) => {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 4.1, 0.08),
        frameMat,
      );
      frame.position.set(x, 2.05, -12.86);
      frame.castShadow = true;
      standard.add(frame);
    });
    const advanced = this.qualityGroups.get("advanced");
    const wainscotZ = this.boxGeo(25.7, 1.05, 0.06);
    const wainscotX = this.boxGeo(0.06, 1.05, 25.7);
    const capZ = this.boxGeo(25.7, 0.05, 0.1);
    const capX = this.boxGeo(0.1, 0.05, 25.7);
    const corniceZ = this.boxGeo(25.7, 0.12, 0.3);
    const corniceX = this.boxGeo(0.3, 0.12, 25.7);
    [-12.81, 12.81].forEach((z) => {
      const w = new THREE.Mesh(wainscotZ, mats.woodDarkMat);
      w.position.set(0, 0.62, z);
      standard.add(w);
      const c = new THREE.Mesh(capZ, mats.woodMat);
      c.position.set(0, 1.17, z);
      standard.add(c);
      const co = new THREE.Mesh(corniceZ, mats.woodMat);
      co.position.set(0, 4.62, z);
      standard.add(co);
    });
    [-12.81, 12.81].forEach((x) => {
      const w = new THREE.Mesh(wainscotX, mats.woodDarkMat);
      w.position.set(x, 0.62, 0);
      standard.add(w);
      const c = new THREE.Mesh(capX, mats.woodMat);
      c.position.set(x, 1.17, 0);
      standard.add(c);
      const co = new THREE.Mesh(corniceX, mats.woodMat);
      co.position.set(x, 4.62, 0);
      standard.add(co);
    });
    const pilasterGeo = this.boxGeo(0.34, 5, 0.34);
    [
      [-12.68, -12.68],
      [12.68, -12.68],
      [-12.68, 12.68],
      [12.68, 12.68],
      [0, -12.68],
      [0, 12.68],
      [-12.68, 0],
      [12.68, 0],
    ].forEach(([x, z]) => {
      const p = new THREE.Mesh(pilasterGeo, mats.woodDarkMat);
      p.position.set(x, 2.5, z);
      p.castShadow = true;
      standard.add(p);
    });
    const entrance = new THREE.Group();
    entrance.position.set(0, 0, 12.78);
    const doorGeo = this.boxGeo(1.05, 2.5, 0.05);
    [-0.56, 0.56].forEach((x) => {
      const door = new THREE.Mesh(doorGeo, this.shared.glassMat);
      door.position.set(x, 1.25, 0);
      entrance.add(door);
    });
    const frameV = this.boxGeo(0.08, 2.7, 0.1);
    [-1.14, 0, 1.14].forEach((x) => {
      const f = new THREE.Mesh(frameV, mats.metalMat);
      f.position.set(x, 1.35, 0);
      entrance.add(f);
    });
    const lintel = new THREE.Mesh(this.boxGeo(2.5, 0.12, 0.12), mats.metalMat);
    lintel.position.set(0, 2.72, 0);
    entrance.add(lintel);
    const entranceSign = this.buildSign("SHOWROOM OCOP QUẢNG NGÃI");
    entranceSign.position.set(0, 3.2, -0.06);
    entranceSign.rotation.y = Math.PI;
    entrance.add(entranceSign);
    advanced.add(entrance);
  }

  buildLighting(core, deep, sand) {
    const THREE = this.THREE;
    const hemi = new THREE.HemisphereLight(0xf7f5ef, deep, 1.15);
    core.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.15);
    sun.position.set(-7, 10, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 40;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.02;
    core.add(sun);
    this.sun = sun;

    [-7.5, 0, 7.5].forEach((x) => {
      [-7.5, 0, 7.5].forEach((z) => {
        const spot = new THREE.SpotLight(
          sand,
          10,
          18,
          Math.PI / 4.2,
          0.72,
          1.15,
        );
        spot.position.set(x, 4.72, z);
        spot.target.position.set(x, 0.8, z);
        spot.castShadow = false;
        core.add(spot, spot.target);
      });
    });
    const fixtureMat = new THREE.MeshStandardMaterial({
      color: 0x2a3a36,
      roughness: 0.5,
      metalness: 0.6,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff1d6,
      emissive: 0xffe9c4,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    });
    const housing = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.23, 0.16, 12),
      fixtureMat,
      9,
    );
    const disc = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.16, 12),
      glowMat,
      9,
    );
    const matrix = new THREE.Matrix4();
    const downQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
    const unitScale = new THREE.Vector3(1, 1, 1);
    let idx = 0;
    [-7.5, 0, 7.5].forEach((x) => {
      [-7.5, 0, 7.5].forEach((z) => {
        matrix.compose(
          new THREE.Vector3(x, 4.8, z),
          new THREE.Quaternion(),
          unitScale,
        );
        housing.setMatrixAt(idx, matrix);
        matrix.compose(new THREE.Vector3(x, 4.71, z), downQuat, unitScale);
        disc.setMatrixAt(idx, matrix);
        idx += 1;
      });
    });
    housing.instanceMatrix.needsUpdate = true;
    disc.instanceMatrix.needsUpdate = true;
    core.add(housing, disc);
    const advanced = this.qualityGroups.get("advanced");
    [-1.8, 1.8].forEach((x) => {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 2.1, 6),
        fixtureMat,
      );
      cord.position.set(x, 3.95, -10.2);
      advanced.add(cord);
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.3, 14, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0xbd7954,
          roughness: 0.5,
          metalness: 0.35,
          side: THREE.DoubleSide,
        }),
      );
      shade.position.set(x, 2.78, -10.2);
      advanced.add(shade);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 8),
        glowMat,
      );
      bulb.position.set(x, 2.66, -10.2);
      advanced.add(bulb);
      const light = new THREE.PointLight(0xffe2b8, 5, 7, 1.6);
      light.position.set(x, 2.6, -10.2);
      this.qualityGroups.get("ultra").add(light);
    });
  }

  buildShelf(category, x, z, products, mats) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.category = category.id;

    const levelCount = Math.max(3, Math.ceil(products.length / 6));
    const shelfHeight = 0.58 + levelCount * 0.63;
    const base = new THREE.Mesh(
      this.boxGeo(5.25, 0.18, 1.22),
      mats.woodDarkMat,
    );
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    for (let level = 0; level < levelCount; level += 1) {
      const y = 0.55 + level * 0.63;
      const shelf = new THREE.Mesh(this.boxGeo(5.08, 0.12, 1.12), mats.woodMat);
      shelf.position.y = y;
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      group.add(shelf);

      const trim = new THREE.Mesh(this.boxGeo(5.14, 0.05, 0.07), mats.metalMat);
      trim.position.set(0, y + 0.08, 0.56);
      trim.castShadow = true;
      group.add(trim);
    }

    [-2.48, 2.48].forEach((sideX) => {
      const side = new THREE.Mesh(
        this.boxGeo(0.14, shelfHeight, 1.22),
        mats.woodDarkMat,
      );
      side.position.set(sideX, shelfHeight / 2, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      group.add(side);

      const joint = new THREE.Mesh(
        this.boxGeo(0.18, shelfHeight - 0.18, 0.06),
        mats.metalMat,
      );
      joint.position.set(sideX, shelfHeight / 2, 0.64);
      joint.castShadow = true;
      group.add(joint);
    });

    [-2.15, 2.15].forEach((footX) => {
      const foot = new THREE.Mesh(this.boxGeo(0.22, 0.17, 0.24), mats.metalMat);
      foot.position.set(footX, 0.08, 0.42);
      foot.castShadow = true;
      group.add(foot);
    });

    const back = new THREE.Mesh(
      this.boxGeo(5.08, shelfHeight, 0.05),
      mats.woodDarkMat,
    );
    back.position.set(0, shelfHeight / 2, -0.55);
    back.receiveShadow = true;
    group.add(back);
    const canopy = new THREE.Mesh(this.boxGeo(5.3, 0.1, 1.3), mats.woodDarkMat);
    canopy.position.set(0, shelfHeight + 0.05, 0);
    canopy.castShadow = true;
    group.add(canopy);
    const strip = new THREE.Mesh(
      this.boxGeo(5.3, 0.05, 0.05),
      this.accentMaterial(category.id),
    );
    strip.position.set(0, shelfHeight + 0.02, 0.66);
    group.add(strip);
    const kick = new THREE.Mesh(this.boxGeo(5.08, 0.14, 0.04), mats.metalMat);
    kick.position.set(0, 0.16, 0.6);
    group.add(kick);
    [-2.15, 2.15].forEach((footX) => {
      const foot = new THREE.Mesh(this.boxGeo(0.22, 0.17, 0.24), mats.metalMat);
      foot.position.set(footX, 0.08, -0.42);
      foot.castShadow = true;
      group.add(foot);
    });
    const detail = new THREE.Group();
    const grooveGeo = this.boxGeo(0.03, shelfHeight - 0.3, 0.02);
    [-2.41, 2.41].forEach((gx) => {
      [0.3, -0.3].forEach((gz) => {
        const g = new THREE.Mesh(grooveGeo, mats.metalMat);
        g.position.set(gx, shelfHeight / 2, gz);
        detail.add(g);
      });
    });
    for (let level = 0; level < levelCount; level += 1) {
      const bevel = new THREE.Mesh(
        this.boxGeo(5.08, 0.02, 0.03),
        mats.accentMat,
      );
      bevel.position.set(0, 0.62 + level * 0.63, 0.55);
      detail.add(bevel);
    }
    group.add(detail);
    this.detailGroups.push(detail);

    const sign = this.buildSign(category.label || category.name || category.id);
    sign.position.set(0, shelfHeight + 0.44, 0.16);
    group.add(sign);

    products.forEach((product, index) => {
      const level = Math.floor(index / 6);
      const slot = index % 6;
      const proxy = this.buildProduct(
        product,
        (slot - 2.5) * 0.78,
        0.84 + level * 0.63,
        0.18,
      );
      group.add(proxy);
    });
    return { group, height: shelfHeight };
  }

  buildProduct(product, x, y, z) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.userData.productId = product.id;

    const packageMat = this.packageMaterial(product.category);
    const packageMesh = new THREE.Mesh(
      this.boxGeo(0.58, 0.46, 0.34),
      packageMat,
    );
    packageMesh.castShadow = true;
    packageMesh.receiveShadow = true;
    packageMesh.userData.productId = product.id;
    group.add(packageMesh);

    if (!this.edgeMat) {
      this.edgeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.token("--sand", "#e8d8b8")),
        roughness: 0.72,
        metalness: 0.02,
      });
    }
    const edgeMat = this.edgeMat;
    [-0.3, 0.3].forEach((edgeX) => {
      const edge = new THREE.Mesh(this.boxGeo(0.025, 0.39, 0.355), edgeMat);
      edge.position.set(edgeX, 0, 0);
      edge.castShadow = true;
      group.add(edge);
    });

    const seam = new THREE.Mesh(this.boxGeo(0.58, 0.014, 0.345), edgeMat);
    seam.position.y = 0.232;
    group.add(seam);
    const imageFrame = new THREE.Mesh(
      this.boxGeo(0.515, 0.345, 0.006),
      this.accentMaterial(product.category),
    );
    imageFrame.position.set(0, 0.055, 0.169);
    group.add(imageFrame);

    const imageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0,
    });
    const image = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), imageMat);
    image.position.set(0, 0.055, 0.176);
    image.scale.set(0.49, 0.32, 1);
    image.userData.productId = product.id;
    group.add(image);

    const fallback = this.createFallbackTexture(product);
    imageMat.map = fallback;
    imageMat.needsUpdate = true;
    this.textures.add(fallback);
    this.loadTexture(product, imageMat, image);

    const labelTexture = this.createLabelTexture(product);
    const labelMat = new THREE.MeshBasicMaterial({ map: labelTexture });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.49, 0.105),
      labelMat,
    );
    label.position.set(0, -0.167, 0.178);
    label.userData.productId = product.id;
    group.add(label);
    this.textures.add(labelTexture);

    this.productGroups.set(product.id, group);
    this.productMeshes.push(packageMesh, image, label);
    return group;
  }

  loadTexture(product, material, image) {
    const THREE = this.THREE;
    const url = product.image || "";
    if (!url) return;
    const apply = (texture) => {
      if (this.disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.textureAnisotropy();
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      const previous = material.map;
      material.map = texture;
      material.needsUpdate = true;
      if (previous && previous !== texture) {
        this.textures.delete(previous);
        previous.dispose();
      }
      const source = texture.image;
      const sw = source?.naturalWidth || source?.width || 0;
      const sh = source?.naturalHeight || source?.height || 0;
      if (sw && sh) this.fitImagePlane(image, sw / sh);
    };
    const cached = this.textureCache.get(url);
    if (cached) {
      apply(cached);
      return;
    }
    const pending = this.pendingTextures.get(url);
    if (pending) {
      pending.push(apply);
      return;
    }
    this.pendingTextures.set(url, [apply]);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (texture) => {
        if (this.disposed) {
          texture.dispose();
          return;
        }
        const source = texture.image;
        const w = source?.naturalWidth || source?.width || 0;
        const h = source?.naturalHeight || source?.height || 0;
        if (w > 640 || h > 640) {
          const scale = 512 / Math.max(w, h);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          canvas
            .getContext("2d")
            .drawImage(source, 0, 0, canvas.width, canvas.height);
          const reduced = new THREE.CanvasTexture(canvas);
          texture.dispose();
          texture = reduced;
        }
        this.textureCache.set(url, texture);
        this.textures.add(texture);
        const callbacks = this.pendingTextures.get(url) || [];
        callbacks.forEach((callback) => callback(texture));
        this.pendingTextures.delete(url);
      },
      undefined,
      () => {
        if (!this.textureWarned.has(url)) {
          this.textureWarned.add(url);
          console.warn(
            "[Shop3D] Ảnh không tải được (CORS/404):",
            product.id,
            url,
          );
        }
        this.pendingTextures.delete(url);
      },
    );
  }

  fitImagePlane(image, aspect) {
    const targetAspect = 0.49 / 0.32;
    let width = 0.49;
    let height = 0.32;
    if (aspect > targetAspect) {
      height = width / aspect;
    } else {
      width = height * aspect;
    }
    image.scale.set(width, height, 1);
  }

  textureAnisotropy() {
    const values = { low: 2, medium: 4, high: 8, ultra: 16 };
    return values[this.quality] || 4;
  }

  createFallbackTexture(product) {
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 334;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e8d8b8";
    ctx.fillRect(0, 0, 512, 334);
    ctx.fillStyle = "#173f37";
    ctx.fillRect(0, 0, 18, 334);
    const accent = this.categoryAccents.get(product.category);
    if (accent) {
      ctx.fillStyle = "#" + accent.getHexString();
      ctx.fillRect(0, 322, 512, 12);
    }
    ctx.fillStyle = "#173f37";
    ctx.font = "700 30px Arial";
    ctx.textAlign = "center";
    ctx.fillText("QUẢNG NGÃI", 256, 72);
    ctx.font = "600 26px Arial";
    this.wrapCanvasText(ctx, product.name || "Đặc sản", 256, 140, 430, 34);
    ctx.font = "700 30px Arial";
    ctx.fillStyle = "#bd7954";
    ctx.fillText(this.formatPrice(product.price), 256, 292);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.textureAnisotropy();
    return texture;
  }

  createLabelTexture(product) {
    const THREE = this.THREE;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#173f37";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#f7f5ef";
    ctx.font = "700 24px Arial";
    ctx.textAlign = "left";
    ctx.fillText(this.truncate(product.name || "Đặc sản", 31), 18, 48);
    ctx.fillStyle = "#e8d8b8";
    ctx.font = "700 29px Arial";
    ctx.fillText(this.formatPrice(product.price), 18, 98);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.textureAnisotropy();
    return texture;
  }

  wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text).split(" ");
    let line = "";
    let lineY = y;
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, lineY);
        line = word;
        lineY += lineHeight;
      } else {
        line = test;
      }
    });
    ctx.fillText(line, x, lineY);
  }

  truncate(text, limit) {
    const value = String(text);
    return value.length > limit ? value.slice(0, limit - 1) + "…" : value;
  }

  formatPrice(price) {
    const value = Number(price);
    if (!Number.isFinite(value)) return "";
    return new Intl.NumberFormat("vi-VN").format(value) + "đ";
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
    ctx.font = "700 52px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.truncate(text, 28), canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.textureAnisotropy();
    this.textures.add(texture);
    const mat = new THREE.MeshBasicMaterial({ map: texture });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.78), mat);
    sign.userData.sign = true;
    return sign;
  }

  buildCounter(core, mats) {
    const THREE = this.THREE;
    const counter = new THREE.Group();
    counter.position.set(0, 0, -10.35);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 1.08, 1.45),
      mats.woodDarkMat,
    );
    base.position.y = 0.54;
    base.castShadow = true;
    base.receiveShadow = true;
    counter.add(base);

    const front = new THREE.Mesh(
      new THREE.BoxGeometry(5.9, 0.72, 0.08),
      mats.woodMat,
    );
    front.position.set(0, 0.58, 0.75);
    front.castShadow = true;
    counter.add(front);

    const stoneTopMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.token("--paper", "#f7f5ef")),
      map: this.surfaceMaps ? this.surfaceMaps.stone : null,
      roughness: 0.32,
      metalness: 0.05,
    });
    const top = new THREE.Mesh(this.boxGeo(6.45, 0.14, 1.65), stoneTopMat);
    top.position.y = 1.15;
    top.castShadow = true;
    counter.add(top);

    const sign = this.buildSign("QUẦY THANH TOÁN");
    sign.position.set(0, 2.08, 0.16);
    counter.add(sign);
    const pos = new THREE.Mesh(this.boxGeo(0.3, 0.2, 0.22), mats.metalMat);
    pos.position.set(2.2, 1.32, 0.1);
    counter.add(pos);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x0e2b25,
        emissive: 0x438d83,
        emissiveIntensity: 0.5,
        roughness: 0.3,
      }),
    );
    screen.position.set(2.2, 1.36, 0.22);
    screen.rotation.x = -0.25;
    counter.add(screen);
    const tray = new THREE.Mesh(this.boxGeo(0.5, 0.05, 0.3), mats.woodMat);
    tray.position.set(-2.2, 1.25, 0.1);
    counter.add(tray);
    const advanced = this.qualityGroups.get("advanced");
    const backbar = new THREE.Group();
    backbar.position.set(0, 0, -12.5);
    const cab = new THREE.Mesh(this.boxGeo(5.6, 0.9, 0.5), mats.woodDarkMat);
    cab.position.y = 0.45;
    cab.castShadow = true;
    backbar.add(cab);
    [1.5, 2.1].forEach((y) => {
      const shelf = new THREE.Mesh(this.boxGeo(5.2, 0.06, 0.34), mats.woodMat);
      shelf.position.set(0, y, 0.1);
      shelf.castShadow = true;
      backbar.add(shelf);
    });
    const accentIds = Array.from(this.categoryAccents.keys());
    [-1.6, 0, 1.6].forEach((x, i) => {
      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 0.3, 12),
        this.accentMaterial(accentIds[i % Math.max(1, accentIds.length)]),
      );
      vase.position.set(x, 1.68, 0.1);
      backbar.add(vase);
    });
    advanced.add(backbar);
    this.colliders.push({ minX: -2.9, maxX: 2.9, minZ: -12.85, maxZ: -12.2 });
    core.add(counter);
    this.colliders.push({
      minX: -3.25,
      maxX: 3.25,
      minZ: -11.15,
      maxZ: -9.55,
    });
  }

  buildDecor(standard, advanced, mats) {
    const THREE = this.THREE;
    const leafMat = new THREE.MeshStandardMaterial({
      color: mats.forest,
      roughness: 0.86,
    });
    [-11, 11].forEach((x) => {
      const plant = new THREE.Group();
      plant.position.set(x, 0, -10);
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.58, 0.72, 16),
        mats.woodMat,
      );
      pot.position.y = 0.36;
      pot.castShadow = true;
      plant.add(pot);

      for (let i = 0; i < 5; i += 1) {
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 8),
          leafMat,
        );
        const angle = (i / 5) * Math.PI * 2;
        leaf.position.set(
          Math.cos(angle) * 0.42,
          1.15 + (i % 2) * 0.32,
          Math.sin(angle) * 0.42,
        );
        leaf.scale.set(0.55, 1.35, 0.32);
        leaf.rotation.z = angle;
        leaf.castShadow = true;
        plant.add(leaf);
        this.leafMeshes.push({
          mesh: leaf,
          base: leaf.rotation.z,
          phase: i * 0.9,
        });
      }
      standard.add(plant);
      this.colliders.push({
        minX: x - 0.62,
        maxX: x + 0.62,
        minZ: -10.62,
        maxZ: -9.38,
      });
    });

    const artRegions = [
      { key: "sea", caption: "Lý Sơn · Sa Huỳnh" },
      { key: "mountain", caption: "Măng Đen · Trà Bồng" },
      { key: "river", caption: "Sông Trà Khúc" },
    ];
    [-10.5, 0, 10.5].forEach((x, index) => {
      const frame = new THREE.Group();
      frame.position.set(x, 2.35, -12.82);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 1.55, 0.08),
        mats.woodDarkMat,
      );
      board.castShadow = true;
      frame.add(board);
      const region = artRegions[index % artRegions.length];
      const artCanvas = document.createElement("canvas");
      artCanvas.width = 384;
      artCanvas.height = 202;
      const artCtx = artCanvas.getContext("2d");
      artCtx.fillStyle = "#f7f5ef";
      artCtx.fillRect(0, 0, 384, 202);
      this.drawZoneMotif(
        artCtx,
        region.key,
        384,
        150,
        index === 1 ? "#438d83" : "#bd7954",
      );
      artCtx.fillStyle = "#173f37";
      artCtx.font = "600 18px Arial";
      artCtx.textAlign = "center";
      artCtx.fillText(region.caption, 192, 184);
      const artTex = new THREE.CanvasTexture(artCanvas);
      artTex.colorSpace = THREE.SRGBColorSpace;
      artTex.anisotropy = this.textureAnisotropy();
      this.textures.add(artTex);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(2.42, 1.27),
        new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.82 }),
      );
      art.position.z = 0.055;
      frame.add(art);
      standard.add(frame);
    });

    [-11.8, 11.8].forEach((x) => {
      const cabinet = new THREE.Group();
      cabinet.position.set(x, 0, 0);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 2.2, 1.1),
        mats.woodMat,
      );
      body.position.y = 1.1;
      body.castShadow = true;
      cabinet.add(body);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 1.55, 0.04),
        mats.glassMat,
      );
      glass.position.set(0, 1.35, 0.57);
      cabinet.add(glass);
      advanced.add(cabinet);
      this.colliders.push({
        minX: x - 0.5,
        maxX: x + 0.5,
        minZ: -0.6,
        maxZ: 0.6,
      });
    });
    const bookMats = [
      mats.woodMat,
      mats.woodDarkMat,
      mats.metalMat,
      mats.accentMat,
    ];
    [-4.6, 4.6].forEach((x) => {
      const shelf = new THREE.Mesh(this.boxGeo(1.7, 0.06, 0.3), mats.woodMat);
      shelf.position.set(x, 1.9, 12.62);
      shelf.castShadow = true;
      advanced.add(shelf);
      for (let b = 0; b < 5; b += 1) {
        const book = new THREE.Mesh(
          this.boxGeo(0.09, 0.26 + (b % 3) * 0.04, 0.2),
          bookMats[b % 4],
        );
        book.position.set(x - 0.6 + b * 0.13, 2.08 + (b % 3) * 0.02, 12.62);
        advanced.add(book);
      }
      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.26, 12),
        mats.accentMat,
      );
      vase.position.set(x + 0.55, 2.06, 12.62);
      advanced.add(vase);
    });
    [-10.9, 10.9].forEach((x) => {
      const table = new THREE.Group();
      table.position.set(x, 0, 4);
      const top = new THREE.Mesh(this.boxGeo(1.6, 0.08, 1.1), mats.woodMat);
      top.position.y = 0.78;
      top.castShadow = true;
      table.add(top);
      [
        [-0.7, -0.45],
        [0.7, -0.45],
        [-0.7, 0.45],
        [0.7, 0.45],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(
          this.boxGeo(0.06, 0.74, 0.06),
          mats.metalMat,
        );
        leg.position.set(lx, 0.37, lz);
        table.add(leg);
      });
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.18, 14),
        mats.accentMat,
      );
      pedestal.position.set(-0.35, 0.91, 0);
      table.add(pedestal);
      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.11, 0.3, 12),
        mats.woodDarkMat,
      );
      vase.position.set(-0.35, 1.15, 0);
      table.add(vase);
      const cloth = new THREE.Mesh(
        this.boxGeo(0.5, 0.05, 0.36),
        new THREE.MeshStandardMaterial({ color: 0xe8d8b8, roughness: 0.95 }),
      );
      cloth.position.set(0.35, 0.845, 0);
      table.add(cloth);
      advanced.add(table);
      this.colliders.push({
        minX: x - 0.85,
        maxX: x + 0.85,
        minZ: 3.4,
        maxZ: 4.6,
      });
    });
    const ultra = this.qualityGroups.get("ultra");
    [-10.9, 10.9].forEach((x) => {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.1, 0.08, 14),
        mats.accentMat,
      );
      bowl.position.set(x + 0.35, 0.9, 4);
      ultra.add(bowl);
      const stems = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        leafMat,
      );
      stems.position.set(x + 0.35, 1.02, 4);
      stems.scale.set(1, 0.8, 1);
      ultra.add(stems);
    });
  }

  buildParticles(effects) {
    const THREE = this.THREE;
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = (Math.random() - 0.5) * 24;
      positions[i + 1] = Math.random() * 4.5;
      positions[i + 2] = (Math.random() - 0.5) * 24;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xe8d8b8,
      size: 0.028,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geometry, material);
    effects.add(this.particles);
  }

  setFilter(category, query) {
    const q = norm(query || "")
      .replace(/\s+/g, "")
      .trim();
    let count = 0;
    this.productGroups.forEach((group, id) => {
      const product = Store.prod(id);
      if (!product) {
        group.visible = false;
        return;
      }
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
      group.scale.setScalar(category === "all" || category === id ? 1 : 0.94);
    });
    return count;
  }

  setQuality(quality) {
    const valid = ["low", "medium", "high", "ultra"].includes(quality);
    this.quality = valid ? quality : "medium";
    const standard = this.qualityGroups.get("standard");
    const advanced = this.qualityGroups.get("advanced");
    const effects = this.qualityGroups.get("effects");
    if (standard) standard.visible = this.quality !== "low";
    if (advanced) advanced.visible = ["high", "ultra"].includes(this.quality);
    if (effects) effects.visible = this.quality !== "low";
    const ultra = this.qualityGroups.get("ultra");
    if (ultra) ultra.visible = this.quality === "ultra";
    const showDetail = this.quality !== "low";
    this.detailGroups.forEach((g) => {
      g.visible = showDetail;
    });

    const particleCounts = {
      low: 0,
      medium: 90,
      high: 180,
      ultra: 260,
    };
    if (this.particles) {
      this.particles.visible = this.quality !== "low";
      this.particles.geometry.setDrawRange(0, particleCounts[this.quality]);
      this.particles.material.opacity = this.quality === "ultra" ? 0.48 : 0.38;
    }

    if (this.sun) {
      const shadowSize = { low: 512, medium: 1024, high: 2048, ultra: 2048 };
      const size = shadowSize[this.quality];
      this.sun.castShadow = this.quality !== "low";
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
      this.sun.shadow.needsUpdate = true;
    }

    const aniso = this.textureAnisotropy();
    this.textures.forEach((texture) => {
      if (texture.anisotropy !== aniso) {
        texture.anisotropy = aniso;
        texture.needsUpdate = true;
      }
    });
  }

  update(delta, elapsedTime) {
    if (this.quality === "low") return;
    const speed =
      this.quality === "ultra" ? 0.82 : this.quality === "high" ? 0.7 : 0.55;
    const sway =
      this.quality === "ultra" ? 0.06 : this.quality === "high" ? 0.05 : 0.035;
    this.leafMeshes.forEach((leaf) => {
      leaf.mesh.rotation.z =
        leaf.base + Math.sin(elapsedTime * speed + leaf.phase) * sway;
    });
    if (this.particles) {
      this.particles.rotation.y = elapsedTime * 0.006;
      this.particles.position.y = Math.sin(elapsedTime * 0.18) * 0.035;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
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
    this.textureCache.clear();
    this.pendingTextures.clear();
    this.textureWarned.clear();
    this.textures.clear();
    this.productMeshes = [];
    this.productGroups.clear();
    this.categoryGroups.clear();
    this.qualityGroups.clear();
    this.leafMeshes = [];
    this.detailGroups = [];
    this.geometryCache.clear();
    this.packageMats.clear();
    this.categoryAccentMats.clear();
    this.categoryAccents.clear();
    this.surfaceMaps = null;
    this.edgeMat = null;
    this.colliders = [];
    if (this.sun) this.sun.shadow.dispose();
    this.scene.clear();
  }
};
