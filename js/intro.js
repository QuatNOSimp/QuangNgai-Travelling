/* =============================================================
QUẢNG NGÃI · INTRO "SỢI DÂY & TẤM RÈM"
File độc lập (classic script, không ES Module). Không sửa code cũ.
Chờ #loader có class "done" (Loader.hide() đã đặt) rồi mới chạy.
Three.js nạp bằng dynamic import() từ CDN, chỉ khi Intro thực sự chạy.
Tự bỏ qua (không khóa web) nếu: đã xem trong phiên, reduced-motion,
không có WebGL2 / chỉ có render phần mềm, máy yếu, lỗi tải tài nguyên.
Sự kiện phát ra khi xong: window "qn:intro-done" (detail.reason).
============================================================= */
(() => {
  "use strict";
  if (window.QN_INTRO) return;
  window.QN_INTRO = true;

  /* ---------- CẤU HÌNH (ghi đè bằng window.QN_INTRO_CONFIG trước khi nạp file) ---------- */
  const CFG = Object.assign(
    {
      // Ảnh riêng của bạn: đặt file vào đúng đường dẫn này (khuyến nghị JPG 1600x900, <= 350KB)
      photoUrl:
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHjRjvLDJiczjiUGQqT0Wfd1uTYhSiUL-qor6LxlNux_g6pN4-GktQbP0&s=10",
      // Dự phòng khi chưa có ảnh riêng: chính ảnh Lý Sơn đang dùng ở hero (data.json). Đặt null để tắt.
      photoFallbackUrl:
        "https://images.pexels.com/photos/39090224/pexels-photo-39090224.jpeg?auto=compress&cs=tinysrgb&w=1600",
      threeUrl: "three",
      sessionKey: "qn_intro_seen",
      assetTimeoutMs: 9000,
      sound: true,
    },
    window.QN_INTRO_CONFIG || {},
  );

  /* ---------- HẰNG SỐ ---------- */
  const VIEW_H = 10; // chiều cao khung nhìn (đơn vị thế giới) tại mặt phẳng rèm z=0
  const FOV = 32;
  const CAM_Z = VIEW_H / 2 / Math.tan((FOV * Math.PI) / 360);
  const N = 26; // số điểm của dây
  const RADIAL = 6;
  const SAMPLES = (N - 1) * 2 + 1;
  const SUB = 1 / 120; // bước vật lý cố định
  const MAX_SUBSTEPS = 10;
  const T_DROP = 3.0;
  const T_RETRACT = 1.9;
  const T_OPEN = 3.2;

  /* Khung gỗ mới (nhỏ hơn Polaroid cũ): ảnh 3:2, viền gỗ + passe-partout kem */
  const PHOTO_AR = 3 / 2; // tỉ lệ ảnh trong khung
  const FRAME_B = 0.052; // bề dày viền gỗ (theo pw)
  const FRAME_M = 0.062; // passe-partout trên + hai bên (theo pw)
  const FRAME_MB = 0.175; // passe-partout dưới, chỗ dòng chữ (theo pw)
  const FRAME_ASPECT =
    2 * FRAME_B + FRAME_M + (1 - 2 * (FRAME_B + FRAME_M)) / PHOTO_AR + FRAME_MB; // cao/rộng của khung
  const THK = 0.045;
  const ROPE_R = 0.034;
  const SEG_X = 160;
  const SEG_Y = 20;
  const CURTAIN_PAD = 0.35;
  const CURTAIN_OVERLAP = 0.25;
  const CURTAIN_EXTRA = 0.16;
  const CURTAIN_LEAD = 0.14; // rèm phải luôn nổi trước rèm trái ở dải chồng mép
  const SHADOW_W = 0.9;
  const MAX_STRETCH = 2.6;
  const SH_RECT_W = 300;
  const SH_RECT_H = Math.round(SH_RECT_W * FRAME_ASPECT);

  /* ---------- TRẠNG THÁI ---------- */
  const S = {
    WAIT: "waiting-for-loader",
    INIT: "initializing-intro",
    DROP: "dropping-rope",
    IDLE: "idle-physics",
    DRAG: "dragging",
    RETRACT: "retracting",
    OPEN: "opening-curtains",
    DONE: "completed",
    SKIP: "skipped",
    ERR: "error",
  };
  const NEXT = {};
  NEXT[S.WAIT] = [S.INIT, S.SKIP, S.ERR];
  NEXT[S.INIT] = [S.DROP, S.SKIP, S.ERR];
  NEXT[S.DROP] = [S.IDLE, S.SKIP, S.ERR];
  NEXT[S.IDLE] = [S.DRAG, S.RETRACT, S.SKIP, S.ERR];
  NEXT[S.DRAG] = [S.IDLE, S.RETRACT, S.SKIP, S.ERR];
  NEXT[S.RETRACT] = [S.OPEN, S.SKIP, S.ERR];
  NEXT[S.OPEN] = [S.DONE, S.SKIP, S.ERR];
  NEXT[S.DONE] = [];
  NEXT[S.SKIP] = [];
  NEXT[S.ERR] = [];
  const isTerminal = (s) => s === S.DONE || s === S.SKIP || s === S.ERR;

  /* @@physics:begin */
  /* ================= TIỆN ÍCH + VẬT LÝ (thuần JS, không phụ thuộc Three) ================= */
  const GRAVITY = 40;
  const Z_ROPE = 0.55;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutBack = (x, s) => {
    const c1 = s === undefined ? 1.2 : s;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const easeInOutCubic = (x) =>
    x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const smootherstep = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const mulberry32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const gauss = (rng) => {
    let u = 0;
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };

  /* Dây: Verlet + ràng buộc khoảng cách (PBD). Điểm 0 ghim ở cuộn dây phía trên màn hình. */
  class RopeSim {
    constructor(n, rng) {
      this.n = n;
      this.rng = rng || Math.random;
      this.pos = new Float64Array(n * 3);
      this.prev = new Float64Array(n * 3);
      this.anchor = [0, 10, Z_ROPE];
      this.total = 1; // tổng chiều dài nghỉ
      this.tipInvMass = 0.15; // đầu dây mang ảnh nặng -> ít bị ràng buộc kéo đi
      this.tipKinematic = false; // true khi người dùng đang giữ
      this.damping = 0.9992;
      this.wind = 0.6;
      this.iter = 14;
      this.time = 0;
      this.ph = [
        this.rng() * 6.283,
        this.rng() * 6.283,
        this.rng() * 6.283,
        this.rng() * 6.283,
      ];
    }
    reset(anchor, len) {
      this.anchor = anchor.slice();
      this.total = len;
      this.time = 0;
      this.tipKinematic = false;
      const seg = len / (this.n - 1);
      for (let i = 0; i < this.n; i++) {
        const k = i * 3;
        this.pos[k] = anchor[0] + (this.rng() - 0.5) * 0.004 * i;
        this.pos[k + 1] = anchor[1] - seg * i;
        this.pos[k + 2] = anchor[2] + (this.rng() - 0.5) * 0.004 * i;
        this.prev[k] = this.pos[k];
        this.prev[k + 1] = this.pos[k + 1];
        this.prev[k + 2] = this.pos[k + 2];
      }
    }
    get seg() {
      return this.total / (this.n - 1);
    }
    /* cho dây một vận tốc ngang (đơn vị/giây), mạnh dần về phía đầu dây */
    kick(vx, vz) {
      for (let i = 2; i < this.n; i++) {
        const f = i / (this.n - 1);
        this.prev[i * 3] -= vx * f * SUB;
        this.prev[i * 3 + 2] -= vz * f * SUB;
      }
    }
    integrate(h) {
      const n = this.n;
      const pos = this.pos;
      const prev = this.prev;
      const t = this.time;
      const h2 = h * h;
      const d = this.damping;
      const ph = this.ph;
      pos[0] = this.anchor[0];
      pos[1] = this.anchor[1];
      pos[2] = this.anchor[2];
      prev[0] = pos[0];
      prev[1] = pos[1];
      prev[2] = pos[2];
      for (let i = 1; i < n; i++) {
        if (i === n - 1 && this.tipKinematic) continue;
        const k = i * 3;
        const f = Math.sqrt(i / (n - 1));
        const wx =
          this.wind *
          f *
          (Math.sin(t * 0.83 + 0.31 * i + ph[0]) +
            0.5 * Math.sin(t * 1.61 + 0.17 * i + ph[1]));
        const wz =
          this.wind *
          0.6 *
          f *
          (Math.sin(t * 0.71 + 0.27 * i + ph[2]) +
            0.5 * Math.sin(t * 1.43 + 0.19 * i + ph[3]));
        const ax = wx;
        const ay = -GRAVITY;
        const az = wz - 2.0 * (pos[k + 2] - Z_ROPE); // lò xo rất yếu giữ dây gần mặt phẳng
        const vx = (pos[k] - prev[k]) * d;
        const vy = (pos[k + 1] - prev[k + 1]) * d;
        const vz = (pos[k + 2] - prev[k + 2]) * d;
        prev[k] = pos[k];
        prev[k + 1] = pos[k + 1];
        prev[k + 2] = pos[k + 2];
        pos[k] += vx + ax * h2;
        pos[k + 1] += vy + ay * h2;
        pos[k + 2] += vz + az * h2;
      }
    }
    _pair(a, b, rest, stiff, oneSided) {
      const pos = this.pos;
      const n = this.n;
      const wa = a === 0 ? 0 : 1;
      const wb = b === n - 1 ? (this.tipKinematic ? 0 : this.tipInvMass) : 1;
      const ws = wa + wb;
      if (ws === 0) return;
      const ka = a * 3;
      const kb = b * 3;
      const dx = pos[kb] - pos[ka];
      const dy = pos[kb + 1] - pos[ka + 1];
      const dz = pos[kb + 2] - pos[ka + 2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
      if (oneSided && dist >= rest) return;
      const c = ((dist - rest) / dist / ws) * stiff;
      pos[ka] += dx * c * wa;
      pos[ka + 1] += dy * c * wa;
      pos[ka + 2] += dz * c * wa;
      pos[kb] -= dx * c * wb;
      pos[kb + 1] -= dy * c * wb;
      pos[kb + 2] -= dz * c * wb;
    }
    solve() {
      const n = this.n;
      const pos = this.pos;
      const seg = this.seg;
      for (let it = 0; it < this.iter; it++) {
        pos[0] = this.anchor[0];
        pos[1] = this.anchor[1];
        pos[2] = this.anchor[2];
        for (let i = 0; i < n - 1; i++) this._pair(i, i + 1, seg, 1, false);
        // độ cứng uốn rất nhẹ: chống gập góc nhọn
        for (let i = 0; i < n - 2; i++)
          this._pair(i, i + 2, seg * 1.94, 0.08, true);
      }
      pos[0] = this.anchor[0];
      pos[1] = this.anchor[1];
      pos[2] = this.anchor[2];
      if (!this.tipKinematic) {
        // chống giãn tuyệt đối từ trên xuống, giữ nguyên vận tốc (dịch cả prev)
        const prev = this.prev;
        for (let i = 1; i < n; i++) {
          const k = i * 3;
          const j = k - 3;
          const dx = pos[k] - pos[j];
          const dy = pos[k + 1] - pos[j + 1];
          const dz = pos[k + 2] - pos[j + 2];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
          if (dist > seg) {
            const s = seg / dist;
            const mx = pos[j] + dx * s - pos[k];
            const my = pos[j + 1] + dy * s - pos[k + 1];
            const mz = pos[j + 2] + dz * s - pos[k + 2];
            pos[k] += mx;
            pos[k + 1] += my;
            pos[k + 2] += mz;
            prev[k] += mx;
            prev[k + 1] += my;
            prev[k + 2] += mz;
          }
        }
      }
    }
    step(h) {
      this.time += h;
      this.integrate(h);
      this.solve();
    }
    maxStretch() {
      let m = 0;
      const seg = this.seg;
      for (let i = 1; i < this.n; i++) {
        const k = i * 3;
        const j = k - 3;
        const d = Math.hypot(
          this.pos[k] - this.pos[j],
          this.pos[k + 1] - this.pos[j + 1],
          this.pos[k + 2] - this.pos[j + 2],
        );
        m = Math.max(m, d / seg - 1);
      }
      return m;
    }
  }

  /* Tấm ảnh: con lắc 2 trục (lắc ngang, lắc theo chiều sâu) + xoắn quanh trục dọc.
     Chịu gia tốc của điểm treo => trễ pha và dao động riêng, không dính cứng vào dây. */
  class PhotoBody {
    constructor(rng) {
      this.rng = rng || Math.random;
      this.th = 0;
      this.thv = 0;
      this.ph = 0;
      this.phv = 0;
      this.psi = 0;
      this.psiv = 0;
      this.noise = 0;
      this.lp = 2.4; // chiều dài con lắc tương đương
      this.c = 1.25; // cản lắc
      this.kPsi = 5.5; // độ cứng xoắn
      this.cPsi = 0.75; // cản xoắn
      this.noiseAmp = 1.0;
    }
    step(h, ax, ay, az) {
      const g = GRAVITY;
      const lp = this.lp;
      const th = this.th;
      const ph = this.ph;
      const tha =
        (-g * Math.sin(th) - ax * Math.cos(th) - ay * Math.sin(th)) / lp -
        this.c * this.thv;
      const pha =
        (-g * Math.sin(ph) - az * Math.cos(ph) - ay * Math.sin(ph)) / lp -
        this.c * this.phv;
      this.thv += tha * h;
      this.th += this.thv * h;
      this.phv += pha * h;
      this.ph += this.phv * h;
      this.noise += (-this.noise / 1.6) * h + Math.sqrt(h) * gauss(this.rng);
      const psia =
        -this.kPsi * this.psi -
        this.cPsi * this.psiv +
        this.noise * this.noiseAmp;
      this.psiv += psia * h;
      this.psi += this.psiv * h;
      this.th = clamp(this.th, -1.2, 1.2);
      this.ph = clamp(this.ph, -1.2, 1.2);
      this.psi = clamp(this.psi, -1.6, 1.6);
    }
  }
  /* @@physics:end */

  /* ================= SHADER ================= */
  /* @@shaders:begin */
  const CURTAIN_VS = `
uniform float uSide;
uniform float uHalfW;
uniform float uPad;
uniform float uOverlap;
uniform float uExtra;
uniform float uH;
uniform float uOpen;
uniform float uTime;
uniform float uSwing;
uniform float uWave;
uniform float uPleats;
uniform float uZ;
uniform float uLead;
uniform vec2 uEps;
varying vec3 vN;
varying vec2 vUv;
varying float vFold;
varying float vHem;
const float PI = 3.14159265;
vec3 cloth(vec2 t) {
  float Wc = uHalfW + uPad + uOverlap;
  float outer = uSide * (uHalfW + uPad + uOpen * uExtra * Wc);
  float g = 1.0 - 0.86 * uOpen;
  float x = outer - uSide * (t.x * Wc * g);
  float y = (t.y - 0.5) * uH;
  float hem = 1.0 - t.y;
  float wl = Wc * g / uPleats;
  float amp = wl * mix(0.10, 0.55, smoothstep(0.0, 1.0, uOpen));
  float vm = 0.55 + 0.45 * hem;
  float ph = 2.0 * PI * uPleats * t.x;
  float f1 = sin(ph + 0.6 * sin(t.y * 2.2 + t.x * 3.0));
  float f2 = 0.35 * sin(ph * 0.5 + t.y * 1.7 + 1.3);
  /* CHỐNG XUYÊN RÈM: làm phẳng nếp vải ở mép trong (t.x -> 1),
     rồi nâng rèm phải lên trước một khoảng cố định trong dải chồng.
     Nhờ vậy rèm phải LUÔN phủ trước rèm trái, nhất quán từ trên xuống dưới. */
  float edge = smoothstep(1.0, 0.78, t.x);
  float fm = mix(0.04, 1.0, edge);
  float z = amp * vm * (f1 + 0.6 * f2) * fm;
  x -= uSide * uSwing * hem * hem * 0.9;
  z += uWave * sin(t.x * 7.0 - uTime * 2.6 + t.y * 1.5) * hem * fm;
  z += 0.02 * sin(uTime * 0.8 + t.x * 3.0) * hem * fm;
  z += uLead * (1.0 - edge);
  return vec3(x, y, z + uZ);
}
void main() {
  vec3 p = cloth(uv);
  vec3 pu = cloth(uv + vec2(uEps.x, 0.0));
  vec3 pv = cloth(uv + vec2(0.0, uEps.y));
  vec3 n = normalize(cross(pu - p, pv - p));
  n *= -uSide;
  float Wc = uHalfW + uPad + uOverlap;
  float g = 1.0 - 0.86 * uOpen;
  vFold = (p.z - uZ) / max(Wc * g / uPleats * 0.6, 0.001);
  vN = n;
  vUv = uv;
  vHem = 1.0 - uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
  const CURTAIN_FS = `
uniform vec3 uLight;
uniform vec3 uCol0;
uniform vec3 uCol1;
uniform vec3 uCol2;
varying vec3 vN;
varying vec2 vUv;
varying float vFold;
varying float vHem;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float diff = dot(n, normalize(uLight));
  float wrap = clamp(diff * 0.55 + 0.55, 0.0, 1.0);
  float ao = 0.70 + 0.30 * smoothstep(-1.0, 0.8, vFold);
  float shade = wrap * ao;
  vec3 col = mix(uCol2, uCol1, smoothstep(0.15, 0.62, shade));
  col = mix(col, uCol0, smoothstep(0.58, 0.98, shade));
  float slub = vnoise(vec2(vUv.x * 140.0, vUv.y * 6.0));
  col *= 0.985 + 0.03 * slub;
  col *= 1.0 - 0.16 * smoothstep(0.90, 1.0, vUv.y);
  col *= 1.0 - 0.06 * vHem;
  gl_FragColor = vec4(col, 1.0);
}
`;
  const SHADOW_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
  const SHADOW_FS = `
uniform float uSide;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float d = uSide < 0.0 ? vUv.x : 1.0 - vUv.x;
  float a = pow(1.0 - d, 2.2) * uStrength;
  gl_FragColor = vec4(0.10, 0.07, 0.03, a);
}
`;
  /* @@shaders:end */

  /* ================= LAYOUT ================= */
  function computeLayout(w, h) {
    const aspect = w / Math.max(1, h);
    const vpW = VIEW_H * aspect;
    const wCap = aspect < 0.8 ? 0.82 : aspect < 1.3 ? 0.6 : 0.34;
    // khung mới nhỏ hơn hẳn Polaroid cũ (trần 3.1 thay vì 5.4, cao ~30% màn thay vì 42%)
    const pw = Math.min(vpW * wCap, 3.1, (VIEW_H * 0.3) / FRAME_ASPECT);
    const hP = pw * FRAME_ASPECT;
    const anchorY = VIEW_H / 2 + hP + 0.6;
    const tipRestY = -0.35 + hP / 2;
    const Wc = vpW / 2 + CURTAIN_PAD + CURTAIN_OVERLAP;
    return {
      w,
      h,
      aspect,
      vpW,
      pw,
      hP,
      anchorY,
      tipRestY,
      baseLen: anchorY - tipRestY,
      endLen: 0.3,
      Wc,
      pleats: clamp(Math.round(Wc / 0.85), 4, 12),
    };
  }

  /* ================= THREE STAGE ================= */
  function makeFallbackPhotoCanvas() {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 900;
    const x = c.getContext("2d");
    const sky = x.createLinearGradient(0, 0, 0, 520);
    sky.addColorStop(0, "#f0e6cf");
    sky.addColorStop(1, "#e8d8b8");
    x.fillStyle = sky;
    x.fillRect(0, 0, 1600, 520);
    const sea = x.createLinearGradient(0, 520, 0, 900);
    sea.addColorStop(0, "#438d83");
    sea.addColorStop(1, "#173f37");
    x.fillStyle = sea;
    x.fillRect(0, 520, 1600, 380);
    x.fillStyle = "#bd7954";
    x.beginPath();
    x.arc(1150, 380, 70, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#173f37";
    x.beginPath();
    x.moveTo(300, 520);
    x.lineTo(620, 300);
    x.lineTo(800, 430);
    x.lineTo(960, 520);
    x.closePath();
    x.fill();
    return c;
  }

  function buildStage(THREE, canvas, img, w, h, lowPower) {
    const disposables = [];
    const track = (o) => {
      disposables.push(o);
      return o;
    };
    let layout = computeLayout(w, h);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !lowPower,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    let pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      lowPower ? 1.25 : 2,
    );
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, layout.aspect, 2, 60);
    camera.position.set(0, 0, CAM_Z);
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.9);
    dirLight.position.set(-2, 3, 6);
    scene.add(dirLight);

    /* --- rèm (plane 3D, nếp vải tính trong vertex shader) --- */
    const curtainGeo = track(new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y));
    const unitPlane = track(new THREE.PlaneGeometry(1, 1, 1, 1));
    const makeCurtainMat = (side) =>
      track(
        new THREE.ShaderMaterial({
          vertexShader: CURTAIN_VS,
          fragmentShader: CURTAIN_FS,
          side: THREE.DoubleSide,
          uniforms: {
            uSide: { value: side },
            uHalfW: { value: layout.vpW / 2 },
            uPad: { value: CURTAIN_PAD },
            uOverlap: { value: CURTAIN_OVERLAP },
            uExtra: { value: CURTAIN_EXTRA },
            uH: { value: VIEW_H * 1.08 },
            uOpen: { value: 0 },
            uTime: { value: 0 },
            uSwing: { value: 0 },
            uWave: { value: 0 },
            uPleats: { value: layout.pleats },
            uZ: { value: 0 },
            uLead: { value: side > 0 ? CURTAIN_LEAD : 0 },
            uEps: { value: new THREE.Vector2(1 / SEG_X, 1 / SEG_Y) },
            uLight: { value: new THREE.Vector3(-0.35, 0.55, 0.75).normalize() },
            uCol0: { value: new THREE.Vector3(0.965, 0.933, 0.859) },
            uCol1: { value: new THREE.Vector3(0.91, 0.851, 0.722) },
            uCol2: { value: new THREE.Vector3(0.718, 0.616, 0.451) },
          },
        }),
      );
    const makeShadowMat = (side) =>
      track(
        new THREE.ShaderMaterial({
          vertexShader: SHADOW_VS,
          fragmentShader: SHADOW_FS,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          uniforms: { uSide: { value: side }, uStrength: { value: 0 } },
        }),
      );
    const curtains = [-1, 1].map((side) => {
      const mat = makeCurtainMat(side);
      const mesh = new THREE.Mesh(curtainGeo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 0;
      scene.add(mesh);
      const smat = makeShadowMat(side);
      const ribbon = new THREE.Mesh(unitPlane, smat);
      ribbon.frustumCulled = false;
      ribbon.renderOrder = 1;
      scene.add(ribbon);
      return { side, mat, mesh, smat, ribbon };
    });

    /* --- bóng đổ của ảnh lên rèm (vẽ đúng tỉ lệ khung mới) --- */
    const shCanvas = document.createElement("canvas");
    shCanvas.width = 512;
    shCanvas.height = 512;
    {
      const x = shCanvas.getContext("2d");
      x.shadowColor = "rgba(60,40,14,0.55)";
      x.shadowBlur = 34;
      x.shadowOffsetX = 600;
      x.fillStyle = "#000";
      x.fillRect(106 - 600, (512 - SH_RECT_H) / 2, SH_RECT_W, SH_RECT_H);
    }
    const shTex = track(new THREE.CanvasTexture(shCanvas));
    shTex.colorSpace = THREE.SRGBColorSpace;
    const photoShadow = new THREE.Mesh(
      unitPlane,
      track(
        new THREE.MeshBasicMaterial({
          map: shTex,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          depthTest: false,
        }),
      ),
    );
    photoShadow.renderOrder = 1;
    photoShadow.frustumCulled = false;
    scene.add(photoShadow);

    /* --- dây --- */
    const ropeCanvas = document.createElement("canvas");
    ropeCanvas.width = 64;
    ropeCanvas.height = 64;
    {
      const x = ropeCanvas.getContext("2d");
      x.fillStyle = "#d6c49c";
      x.fillRect(0, 0, 64, 64);
      x.strokeStyle = "#a89166";
      x.lineWidth = 7;
      for (let k = -64; k < 128; k += 16) {
        x.beginPath();
        x.moveTo(k, 64);
        x.lineTo(k + 64, 0);
        x.stroke();
      }
      x.strokeStyle = "#efe4c6";
      x.lineWidth = 3;
      for (let k = -56; k < 128; k += 16) {
        x.beginPath();
        x.moveTo(k, 64);
        x.lineTo(k + 64, 0);
        x.stroke();
      }
    }
    const ropeTex = track(new THREE.CanvasTexture(ropeCanvas));
    ropeTex.colorSpace = THREE.SRGBColorSpace;
    ropeTex.wrapS = THREE.RepeatWrapping;
    ropeTex.wrapT = THREE.RepeatWrapping;
    const ropeGeo = track(new THREE.BufferGeometry());
    const ropePos = new Float32Array(SAMPLES * (RADIAL + 1) * 3);
    const ropeNor = new Float32Array(SAMPLES * (RADIAL + 1) * 3);
    const ropeUv = new Float32Array(SAMPLES * (RADIAL + 1) * 2);
    const ropeIdx = new Uint16Array((SAMPLES - 1) * RADIAL * 6);
    {
      let q = 0;
      for (let i = 0; i < SAMPLES - 1; i++) {
        for (let j = 0; j < RADIAL; j++) {
          const a = i * (RADIAL + 1) + j;
          const b = a + RADIAL + 1;
          ropeIdx[q++] = a;
          ropeIdx[q++] = b;
          ropeIdx[q++] = a + 1;
          ropeIdx[q++] = b;
          ropeIdx[q++] = b + 1;
          ropeIdx[q++] = a + 1;
        }
      }
    }
    const posAttr = new THREE.BufferAttribute(ropePos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const norAttr = new THREE.BufferAttribute(ropeNor, 3);
    norAttr.setUsage(THREE.DynamicDrawUsage);
    const uvAttr = new THREE.BufferAttribute(ropeUv, 2);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    ropeGeo.setAttribute("position", posAttr);
    ropeGeo.setAttribute("normal", norAttr);
    ropeGeo.setAttribute("uv", uvAttr);
    ropeGeo.setIndex(new THREE.BufferAttribute(ropeIdx, 1));
    const ropeMat = track(
      new THREE.MeshStandardMaterial({
        map: ropeTex,
        roughness: 0.95,
        metalness: 0,
        side: THREE.DoubleSide,
        transparent: true,
      }),
    );
    const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    ropeMesh.frustumCulled = false;
    ropeMesh.renderOrder = 2;
    scene.add(ropeMesh);
    const samples = new Float64Array(SAMPLES * 3);

    /* --- KHUNG ẢNH MỚI: khung gỗ óc chó nhỏ + passe-partout kem + ảnh 3:2 --- */
    const photoTex = track(
      img instanceof HTMLCanvasElement || !img
        ? new THREE.CanvasTexture(img || makeFallbackPhotoCanvas())
        : new THREE.Texture(img),
    );
    photoTex.colorSpace = THREE.SRGBColorSpace;
    photoTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    photoTex.needsUpdate = true;
    {
      // crop ảnh về đúng cửa sổ 3:2 của khung (ít bị cắt hơn khung 16:9 cũ)
      const iw = (img && (img.naturalWidth || img.width)) || 16;
      const ih = (img && (img.naturalHeight || img.height)) || 9;
      const ia = iw / ih;
      const ta = PHOTO_AR;
      if (ia > ta) {
        photoTex.repeat.x = ta / ia;
        photoTex.offset.x = (1 - photoTex.repeat.x) / 2;
      } else {
        photoTex.repeat.y = ia / ta;
        photoTex.offset.y = (1 - photoTex.repeat.y) / 2;
      }
    }
    const photo = new THREE.Group();
    photo.rotation.order = "ZXY";
    const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));

    /* vân gỗ óc chó vẽ thủ tục */
    const woodCanvas = document.createElement("canvas");
    woodCanvas.width = 256;
    woodCanvas.height = 256;
    {
      const x = woodCanvas.getContext("2d");
      x.fillStyle = "#5f4226";
      x.fillRect(0, 0, 256, 256);
      const wr = mulberry32(7);
      for (let i = 0; i < 90; i++) {
        const gx = wr() * 256;
        x.strokeStyle =
          wr() < 0.5 ? "rgba(43,28,14,0.35)" : "rgba(146,104,62,0.30)";
        x.lineWidth = 0.6 + wr() * 2.4;
        x.beginPath();
        x.moveTo(gx, -8);
        x.bezierCurveTo(
          gx + (wr() - 0.5) * 14,
          85,
          gx + (wr() - 0.5) * 14,
          170,
          gx + (wr() - 0.5) * 10,
          264,
        );
        x.stroke();
      }
      const sheen = x.createLinearGradient(0, 0, 256, 256);
      sheen.addColorStop(0, "rgba(255,230,190,0.10)");
      sheen.addColorStop(0.5, "rgba(255,230,190,0)");
      sheen.addColorStop(1, "rgba(20,10,4,0.12)");
      x.fillStyle = sheen;
      x.fillRect(0, 0, 256, 256);
    }
    const woodTex = track(new THREE.CanvasTexture(woodCanvas));
    woodTex.colorSpace = THREE.SRGBColorSpace;
    const frameMat = track(
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.62,
        metalness: 0.05,
        transparent: true,
      }),
    );
    const frame = new THREE.Mesh(boxGeo, frameMat);
    frame.renderOrder = 2;
    photo.add(frame);

    /* passe-partout kem, mép cắt vát quanh cửa sổ ảnh */
    const matCanvas = document.createElement("canvas");
    matCanvas.width = 512;
    matCanvas.height = Math.round(
      (512 * (FRAME_ASPECT - 2 * FRAME_B)) / (1 - 2 * FRAME_B),
    );
    {
      const x = matCanvas.getContext("2d");
      const W = matCanvas.width;
      const H = matCanvas.height;
      const k = W / (1 - 2 * FRAME_B); // px theo đơn vị chuẩn hoá pw = 1
      x.fillStyle = "#f2ead7";
      x.fillRect(0, 0, W, H);
      const mr = mulberry32(21);
      x.fillStyle = "rgba(120,100,70,0.05)";
      for (let i = 0; i < 900; i++) x.fillRect(mr() * W, mr() * H, 1.2, 1.2);
      const wx = FRAME_M * k;
      const wy = FRAME_M * k;
      const ww = (1 - 2 * (FRAME_B + FRAME_M)) * k;
      const wh = ww / PHOTO_AR;
      // vát 2 lớp: mép tối ngoài + mép sáng trong, như lát cắt giấy bồi
      x.fillStyle = "#cfc2a4";
      x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      x.fillStyle = "#f7f1e2";
      x.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
    }
    const matTex = track(new THREE.CanvasTexture(matCanvas));
    matTex.colorSpace = THREE.SRGBColorSpace;
    matTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const mat = new THREE.Mesh(
      unitPlane,
      track(
        new THREE.MeshStandardMaterial({
          map: matTex,
          roughness: 0.9,
          metalness: 0,
          transparent: true,
        }),
      ),
    );
    mat.renderOrder = 2;
    photo.add(mat);

    const pic = new THREE.Mesh(
      unitPlane,
      track(
        new THREE.MeshStandardMaterial({
          map: photoTex,
          roughness: 0.55,
          metalness: 0,
          transparent: true,
        }),
      ),
    );
    pic.renderOrder = 2;
    photo.add(pic);

    /* ánh kính loá chéo rất nhẹ trên mặt ảnh */
    const glassCanvas = document.createElement("canvas");
    glassCanvas.width = 128;
    glassCanvas.height = 128;
    {
      const x = glassCanvas.getContext("2d");
      const g = x.createLinearGradient(0, 0, 128, 128);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.42, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255,0.16)");
      g.addColorStop(0.58, "rgba(255,255,255,0.03)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    }
    const glassTex = track(new THREE.CanvasTexture(glassCanvas));
    glassTex.colorSpace = THREE.SRGBColorSpace;
    const glass = new THREE.Mesh(
      unitPlane,
      track(
        new THREE.MeshBasicMaterial({
          map: glassTex,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      ),
    );
    glass.renderOrder = 3;
    photo.add(glass);

    /* --- chữ "KÉO XUỐNG" trên dải passe-partout dưới --- */
    const labelCanvas = document.createElement("canvas");
    labelCanvas.width = 512;
    labelCanvas.height = 128;
    {
      const x = labelCanvas.getContext("2d");
      x.clearRect(0, 0, 512, 128);
      x.fillStyle = "#6b5136"; // mực nâu ấm trên giấy kem
      x.textAlign = "center";
      x.textBaseline = "middle";
      try {
        x.letterSpacing = "7px";
      } catch (e) {}
      x.font = "600 48px system-ui, 'Segoe UI', sans-serif";
      x.fillText("KÉO XUỐNG", 226, 60);
      // mũi tên cong chỉ xuống, vẽ tay cạnh chữ
      x.strokeStyle = "#6b5136";
      x.lineWidth = 7;
      x.lineCap = "round";
      x.lineJoin = "round";
      x.beginPath();
      x.moveTo(432, 28);
      x.quadraticCurveTo(456, 60, 438, 92);
      x.stroke();
      x.beginPath();
      x.moveTo(419, 76);
      x.lineTo(438, 94);
      x.lineTo(455, 74);
      x.stroke();
    }
    const labelTex = track(new THREE.CanvasTexture(labelCanvas));
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const label = new THREE.Mesh(
      unitPlane,
      track(
        new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    label.renderOrder = 3;
    photo.add(label);

    /* nút thắt dây + khoen đồng nhỏ ở mép trên khung */
    const knot = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.06, 12, 8)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xbfa97a,
          roughness: 0.9,
          transparent: true,
        }),
      ),
    );
    knot.position.set(0, 0.045, 0.02);
    knot.renderOrder = 2;
    photo.add(knot);
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.05, 0.012, 8, 20)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x9c7c46,
          roughness: 0.4,
          metalness: 0.6,
          transparent: true,
        }),
      ),
    );
    ring.position.set(0, -0.045, THK / 2 + 0.01);
    ring.renderOrder = 2;
    photo.add(ring);

    photo.frustumCulled = false;
    scene.add(photo);

    function applyLayout() {
      const { pw, hP } = layout;
      const B = pw * FRAME_B;
      const M = pw * FRAME_M;
      const wi = pw - 2 * (B + M);
      const hi = wi / PHOTO_AR;
      frame.position.set(0, -hP / 2, 0);
      frame.scale.set(pw, hP, THK);
      mat.position.set(0, -hP / 2, THK / 2 + 0.001);
      mat.scale.set(pw - 2 * B, hP - 2 * B, 1);
      pic.position.set(0, -(B + M + hi / 2), THK / 2 + 0.002);
      pic.scale.set(wi, hi, 1);
      glass.position.set(0, -(B + M + hi / 2), THK / 2 + 0.003);
      glass.scale.set(wi, hi, 1);
      const capTop = B + M + hi;
      const capH = hP - B - capTop; // dải passe-partout dưới
      label.position.set(0, -(capTop + capH / 2), THK / 2 + 0.004);
      label.scale.set(pw * 0.62, pw * 0.62 * (128 / 512), 1);
      curtains.forEach((c) => {
        c.mat.uniforms.uHalfW.value = layout.vpW / 2;
        c.mat.uniforms.uPleats.value = layout.pleats;
      });
    }
    applyLayout();

    /* --- cập nhật hình học dây từ mô phỏng --- */
    const cr = (a, b, c, d, t) =>
      0.5 *
      (2 * b +
        (-a + c) * t +
        (2 * a - 5 * b + 4 * c - d) * t * t +
        (-a + 3 * b - 3 * c + d) * t * t * t);
    function updateRope(sim, twist) {
      const P = sim.pos;
      let si = 0;
      for (let i = 0; i < N - 1; i++) {
        const i0 = Math.max(i - 1, 0) * 3;
        const i1 = i * 3;
        const i2 = (i + 1) * 3;
        const i3 = Math.min(i + 2, N - 1) * 3;
        for (let s = 0; s < 2; s++) {
          const t = s * 0.5;
          samples[si * 3] = cr(P[i0], P[i1], P[i2], P[i3], t);
          samples[si * 3 + 1] = cr(
            P[i0 + 1],
            P[i1 + 1],
            P[i2 + 1],
            P[i3 + 1],
            t,
          );
          samples[si * 3 + 2] = cr(
            P[i0 + 2],
            P[i1 + 2],
            P[i2 + 2],
            P[i3 + 2],
            t,
          );
          si++;
        }
      }
      const e = (N - 1) * 3;
      samples[si * 3] = P[e];
      samples[si * 3 + 1] = P[e + 1];
      samples[si * 3 + 2] = P[e + 2];
      let nx = 0;
      let ny = 0;
      let nz = 0;
      let cum = 0;
      for (let i = 0; i < SAMPLES; i++) {
        const a = Math.max(i - 1, 0) * 3;
        const b = Math.min(i + 1, SAMPLES - 1) * 3;
        let tx = samples[b] - samples[a];
        let ty = samples[b + 1] - samples[a + 1];
        let tz = samples[b + 2] - samples[a + 2];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        if (i === 0) {
          let rx = 0;
          let rz = 1;
          if (Math.abs(tz) > 0.9) {
            rx = 1;
            rz = 0;
          }
          nx = ty * rz;
          ny = tz * rx - tx * rz;
          nz = -ty * rx;
        } else {
          const d = nx * tx + ny * ty + nz * tz;
          nx -= tx * d;
          ny -= ty * d;
          nz -= tz * d;
          cum += Math.hypot(
            samples[i * 3] - samples[i * 3 - 3],
            samples[i * 3 + 1] - samples[i * 3 - 2],
            samples[i * 3 + 2] - samples[i * 3 - 1],
          );
        }
        let nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-6) {
          nx = 1;
          ny = 0;
          nz = 0;
          nl = 1;
        }
        nx /= nl;
        ny /= nl;
        nz /= nl;
        const bx = ty * nz - tz * ny;
        const by = tz * nx - tx * nz;
        const bz = tx * ny - ty * nx;
        const tw = twist * (i / (SAMPLES - 1));
        for (let j = 0; j <= RADIAL; j++) {
          const ang = (j / RADIAL) * Math.PI * 2 + tw;
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          const dx = nx * c + bx * s;
          const dy = ny * c + by * s;
          const dz = nz * c + bz * s;
          const v = i * (RADIAL + 1) + j;
          ropePos[v * 3] = samples[i * 3] + dx * ROPE_R;
          ropePos[v * 3 + 1] = samples[i * 3 + 1] + dy * ROPE_R;
          ropePos[v * 3 + 2] = samples[i * 3 + 2] + dz * ROPE_R;
          ropeNor[v * 3] = dx;
          ropeNor[v * 3 + 1] = dy;
          ropeNor[v * 3 + 2] = dz;
          ropeUv[v * 2] = j / RADIAL;
          ropeUv[v * 2 + 1] = cum / 0.22;
        }
      }
      posAttr.needsUpdate = true;
      norAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
    }

    const tmp = new THREE.Vector3();
    function update(f) {
      const { sim, body, twist, open, time, swing, wave } = f;
      updateRope(sim, twist);
      const e = (N - 1) * 3;
      photo.position.set(sim.pos[e], sim.pos[e + 1], sim.pos[e + 2]);
      photo.rotation.set(-body.ph, body.psi, body.th);
      photo.updateMatrixWorld(true);
      frame.getWorldPosition(tmp);
      photoShadow.position.set(tmp.x + 0.3, tmp.y - 0.26, 0.02);
      photoShadow.rotation.z = body.th * 0.6;
      photoShadow.scale.set(
        layout.pw *
          (512 / SH_RECT_W) *
          Math.max(0.3, Math.abs(Math.cos(body.psi))),
        layout.hP * (512 / SH_RECT_H),
        1,
      );
      const g = 1 - 0.86 * open;
      curtains.forEach((c) => {
        const u = c.mat.uniforms;
        u.uOpen.value = open;
        u.uTime.value = time;
        u.uSwing.value = swing;
        u.uWave.value = wave;
        const outer =
          c.side *
          (layout.vpW / 2 + CURTAIN_PAD + open * CURTAIN_EXTRA * layout.Wc);
        const innerX = outer - c.side * (layout.Wc * g);
        c.ribbon.position.set(innerX - (c.side * SHADOW_W) / 2, 0, 0);
        c.ribbon.scale.set(SHADOW_W, VIEW_H * 1.2, 1);
        const gate = c.side < 0 ? smoothstep(0.02, 0.2, open) : 1;
        c.smat.uniforms.uStrength.value =
          0.3 * gate * (1 - smoothstep(0.55, 0.95, open));
      });
    }

    return {
      get layout() {
        return layout;
      },
      update,
      render() {
        renderer.render(scene, camera);
      },
      resize(nw, nh) {
        layout = computeLayout(nw, nh);
        camera.aspect = layout.aspect;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
        applyLayout();
        return layout;
      },
      setPixelRatio(r) {
        pixelRatio = r;
        renderer.setPixelRatio(r);
        renderer.setSize(layout.w, layout.h, false);
      },
      get pixelRatio() {
        return pixelRatio;
      },
      /* tọa độ màn hình (client px) của một điểm thế giới */
      screenOf(x, y, z, rect) {
        tmp.set(x, y, z).project(camera);
        return [
          rect.left + (tmp.x * 0.5 + 0.5) * rect.width,
          rect.top + (-tmp.y * 0.5 + 0.5) * rect.height,
        ];
      },
      photoCorners(rect) {
        const { pw, hP } = layout;
        photo.updateMatrixWorld(true);
        return [
          [-pw / 2, 0],
          [pw / 2, 0],
          [pw / 2, -hP],
          [-pw / 2, -hP],
        ].map((c) => {
          tmp
            .set(c[0], c[1], 0)
            .applyMatrix4(photo.matrixWorld)
            .project(camera);
          return [
            rect.left + (tmp.x * 0.5 + 0.5) * rect.width,
            rect.top + (-tmp.y * 0.5 + 0.5) * rect.height,
          ];
        });
      },
      /* điểm thế giới nằm trên mặt phẳng z=zPlane dưới con trỏ */
      worldAt(cx, cy, rect, zPlane) {
        const nx = ((cx - rect.left) / rect.width) * 2 - 1;
        const ny = -(((cy - rect.top) / rect.height) * 2 - 1);
        tmp.set(nx, ny, 0.5).unproject(camera);
        const dx = tmp.x - camera.position.x;
        const dy = tmp.y - camera.position.y;
        const dz = tmp.z - camera.position.z;
        const t = (zPlane - camera.position.z) / dz;
        return [camera.position.x + dx * t, camera.position.y + dy * t, zPlane];
      },
      dispose() {
        disposables.forEach((d) => {
          try {
            d.dispose();
          } catch (e) {}
        });
        disposables.length = 0;
        try {
          renderer.dispose();
          renderer.forceContextLoss();
        } catch (e) {}
        scene.clear();
      },
    };
  }

  /* ================= ÂM THANH (Web Audio, chỉ sau thao tác người dùng) ================= */
  class SoundFX {
    constructor(enabled) {
      this.enabled = enabled;
      this.ctx = null;
      this.master = null;
      this.noise = null;
      this.drag = null;
    }
    get running() {
      return !!this.ctx && this.ctx.state === "running";
    }
    unlock() {
      if (!this.enabled) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) {
            this.enabled = false;
            return;
          }
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.55;
          this.master.connect(this.ctx.destination);
          const len = this.ctx.sampleRate * 2;
          const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          this.noise = buf;
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) {
        this.enabled = false;
        this.ctx = null;
      }
    }
    _src(freq, q) {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      return { src, bp, g };
    }
    rustle(o) {
      if (!this.enabled || !this.running) return;
      try {
        const c = this.ctx;
        const now = c.currentTime;
        const n = this._src(o.f0, o.q || 0.8);
        n.bp.frequency.setValueAtTime(o.f0, now);
        n.bp.frequency.exponentialRampToValueAtTime(o.f1, now + o.dur);
        n.g.gain.setValueAtTime(0.0001, now);
        n.g.gain.linearRampToValueAtTime(o.vol, now + (o.attack || 0.15));
        n.g.gain.exponentialRampToValueAtTime(0.0001, now + o.dur);
        n.src.start(now, Math.random());
        n.src.stop(now + o.dur + 0.05);
      } catch (e) {}
    }
    drop() {
      this.rustle({ dur: 2.6, f0: 900, f1: 600, vol: 0.035, attack: 0.4 });
    }
    retract() {
      this.rustle({ dur: 1.9, f0: 700, f1: 2400, vol: 0.05, attack: 0.5 });
    }
    curtain() {
      this.rustle({
        dur: 3.0,
        f0: 300,
        f1: 700,
        vol: 0.07,
        attack: 0.6,
        q: 0.6,
      });
      this.rustle({
        dur: 2.6,
        f0: 1500,
        f1: 900,
        vol: 0.02,
        attack: 0.5,
        q: 0.9,
      });
    }
    dragStart() {
      if (!this.enabled || !this.running || this.drag) return;
      try {
        const n = this._src(700, 0.8);
        n.src.start(0, Math.random());
        this.drag = n;
      } catch (e) {}
    }
    dragMove(speed) {
      if (!this.drag) return;
      try {
        const now = this.ctx.currentTime;
        this.drag.g.gain.setTargetAtTime(
          Math.min(0.06, speed * 0.00006),
          now,
          0.05,
        );
        this.drag.bp.frequency.setTargetAtTime(
          700 + Math.min(1800, speed * 0.9),
          now,
          0.05,
        );
      } catch (e) {}
    }
    dragEnd() {
      if (!this.drag) return;
      try {
        const d = this.drag;
        this.drag = null;
        const now = this.ctx.currentTime;
        d.g.gain.setTargetAtTime(0, now, 0.06);
        d.src.stop(now + 0.4);
      } catch (e) {}
    }
    suspend() {
      try {
        if (this.ctx && this.ctx.state === "running") this.ctx.suspend();
      } catch (e) {}
    }
    resume() {
      try {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) {}
    }
    close() {
      try {
        if (this.ctx) this.ctx.close();
      } catch (e) {}
      this.ctx = null;
    }
  }

  /* ================= TIỆN ÍCH HÌNH HỌC CHO HIT-TEST ================= */
  function distToSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }
  function inPoly(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0];
      const yi = poly[i][1];
      const xj = poly[j][0];
      const yj = poly[j][1];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)
        inside = !inside;
    }
    return inside;
  }
  function rubber(dx, dy) {
    const m = 2.3;
    const r = Math.hypot(dx, dy);
    if (r < 1e-6) return [0, 0];
    const k = (m * (1 - Math.exp(-r / m))) / r;
    return [dx * k, dy * k * (dy > 0 ? 0.4 : 1)];
  }

  /* ================= ĐIỀU KHIỂN (Intro Manager) ================= */
  const seen = () => {
    try {
      return sessionStorage.getItem(CFG.sessionKey) === "1";
    } catch (e) {
      return false;
    }
  };
  const markSeen = () => {
    try {
      sessionStorage.setItem(CFG.sessionKey, "1");
    } catch (e) {}
  };
  function webgl2Ok() {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  }
  function lowEnd() {
    const n = navigator;
    if (n.connection && n.connection.saveData) return true;
    if (n.deviceMemory && n.deviceMemory < 2) return true;
    if (n.hardwareConcurrency && n.hardwareConcurrency <= 2) return true;
    return false;
  }
  function loadImage(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.decoding = "async";
      im.onload = () => res(im);
      im.onerror = () => rej(new Error("img"));
      im.src = url;
    });
  }
  async function loadPhoto() {
    const list = [CFG.photoUrl, CFG.photoFallbackUrl];
    for (let i = 0; i < list.length; i++) {
      if (!list[i]) continue;
      try {
        return await loadImage(list[i]);
      } catch (e) {}
    }
    return null; // dùng ảnh vẽ sẵn
  }

  function boot() {
    const loader = document.getElementById("loader");
    if (!loader) return;
    if (seen()) return;
    if (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    if (lowEnd() || !webgl2Ok()) return;

    let state = S.WAIT;
    let destroyed = false;
    const lowPower = false;
    const bootAbort = new AbortController();
    const abort = new AbortController();
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    };
    const listen = (t, type, fn, opts) =>
      t.addEventListener(
        type,
        fn,
        Object.assign({ signal: abort.signal }, opts || {}),
      );
    const sound = new SoundFX(CFG.sound);
    const assets = {
      three: import(CFG.threeUrl), // tải song song với Loading
      photo: loadPhoto(),
    };
    assets.three.catch(() => {});
    assets.photo.catch(() => {});

    // mở khóa âm thanh ở thao tác đầu tiên của người dùng (kể cả khi đang ở màn Loading)
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock, {
      capture: true,
      signal: bootAbort.signal,
    });
    window.addEventListener("keydown", unlock, {
      capture: true,
      signal: bootAbort.signal,
    });

    let root = null;
    let canvas = null;
    let skipBtn = null;
    let stage = null;
    let sim = null;
    let body = null;
    let layout = null;
    let ro = null;
    let mo = null;
    let rafId = 0;
    let lastTs = 0;
    let frames = 0;
    let slowSum = 0;
    let slowCount = 0;
    let degraded = false;
    let drag = null;
    let hoverRaf = 0;
    let hoverPt = null;
    const inerted = [];
    let prevPad = "";
    const rng = Math.random;
    const ctl = {
      t: 0,
      acc: 0,
      stateT: 0,
      retractFrom: 0,
      retractT: 0,
      openT: 0,
      openPrev: 0,
      open: 0,
      swing: 0,
      wave: 0,
      stretch: 0,
      stretchV: 0,
      target: [0, 0, 0],
      lx: 0,
      ly: 0,
      lz: 0,
      lvx: 0,
      lvy: 0,
      lvz: 0,
      ax: 0,
      ay: 0,
      az: 0,
      doneTimer: 0,
    };

    function setState(next) {
      if (destroyed || NEXT[state].indexOf(next) < 0) return false;
      state = next;
      ctl.stateT = 0;
      if (root) root.dataset.state = next;
      return true;
    }

    /* ---------- vòng đời ---------- */
    function destroy(reason) {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      abort.abort();
      bootAbort.abort();
      if (mo) mo.disconnect();
      if (ro) ro.disconnect();
      try {
        if (stage) stage.dispose();
      } catch (e) {}
      stage = null;
      sound.dragEnd();
      sound.close();
      inerted.forEach((el) => el.removeAttribute("inert"));
      inerted.length = 0;
      const de = document.documentElement;
      de.classList.remove("qn-intro-lock");
      de.style.paddingRight = prevPad;
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = canvas = skipBtn = null;
      markSeen();
      try {
        window.dispatchEvent(
          new CustomEvent("qn:intro-done", { detail: { reason, state } }),
        );
      } catch (e) {}
    }
    function fail(reason, err) {
      if (err) console.warn("[intro] " + reason, err);
      setState(S.ERR);
      destroy(reason);
    }
    function quickFinish(reason) {
      if (destroyed || isTerminal(state)) return;
      setState(S.SKIP);
      if (drag) endDrag("cancel");
      if (root) root.classList.add("is-leaving");
      later(() => destroy(reason), 380);
    }

    /* ---------- DOM ---------- */
    function createRoot() {
      root = document.createElement("div");
      root.id = "intro-root";
      root.setAttribute("role", "region");
      root.setAttribute("aria-label", "Màn hình mở đầu");
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      skipBtn = document.createElement("button");
      skipBtn.type = "button";
      skipBtn.className = "intro-skip";
      skipBtn.textContent = "Bỏ qua phần mở đầu";
      root.appendChild(canvas);
      root.appendChild(skipBtn);
      document.body.appendChild(root);
      if (getComputedStyle(root).position !== "fixed")
        throw new Error("intro.css chưa được nạp");
      void root.offsetWidth;
      root.classList.add("is-visible");
      root.dataset.state = state;
    }
    function lockScroll() {
      const de = document.documentElement;
      const sbw = window.innerWidth - de.clientWidth;
      prevPad = de.style.paddingRight;
      if (sbw > 0) de.style.paddingRight = sbw + "px"; // bù thanh cuộn để web không giật khi mở khóa
      de.classList.add("qn-intro-lock");
    }
    function inertSiblings() {
      Array.prototype.forEach.call(document.body.children, (el) => {
        if (el === root || el.nodeType !== 1 || el.hasAttribute("inert"))
          return;
        el.setAttribute("inert", "");
        inerted.push(el);
      });
      const a = document.activeElement;
      if (a && a !== document.body && a.blur) a.blur();
    }

    /* ---------- khởi tạo sau khi Loading xong ---------- */
    async function start() {
      if (destroyed || !setState(S.INIT)) return;
      try {
        createRoot();
        lockScroll();
        inertSiblings();
      } catch (e) {
        return fail("setup", e);
      }
      let THREE;
      let img;
      try {
        const timeout = new Promise((_, rej) =>
          later(() => rej(new Error("timeout")), CFG.assetTimeoutMs),
        );
        const r = await Promise.race([
          Promise.all([assets.three, assets.photo]),
          timeout,
        ]);
        THREE = r[0];
        img = r[1];
      } catch (e) {
        return fail("assets", e);
      }
      if (destroyed) return;
      try {
        const rect = root.getBoundingClientRect();
        stage = buildStage(
          THREE,
          canvas,
          img,
          rect.width,
          rect.height,
          lowPower,
        );
        layout = stage.layout;
        sim = new RopeSim(N, rng);
        body = new PhotoBody(rng);
        body.lp = layout.hP * 0.62;
        sim.reset([0, layout.anchorY, Z_ROPE], 0.05);
        resetHook();
        attachRuntimeListeners();
      } catch (e) {
        return fail("webgl", e);
      }
      if (!setState(S.DROP)) return;
      body.psiv = (rng() < 0.5 ? -1 : 1) * 0.9;
      sound.drop();
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }
    function resetHook() {
      const e = (N - 1) * 3;
      ctl.lx = sim.pos[e];
      ctl.ly = sim.pos[e + 1];
      ctl.lz = sim.pos[e + 2];
      ctl.lvx = ctl.lvy = ctl.lvz = 0;
      ctl.ax = ctl.ay = ctl.az = 0;
    }

    /* ---------- listener runtime ---------- */
    function attachRuntimeListeners() {
      listen(canvas, "webglcontextlost", (e) => {
        e.preventDefault();
        fail("context-lost");
      });
      listen(root, "pointerdown", onPointerDown);
      listen(root, "pointermove", onPointerMove);
      listen(root, "pointerup", (e) => {
        if (drag && e.pointerId === drag.id) endDrag("up");
      });
      listen(root, "pointercancel", (e) => {
        if (drag && e.pointerId === drag.id) endDrag("cancel");
      });
      listen(root, "lostpointercapture", (e) => {
        if (drag && e.pointerId === drag.id) endDrag("cancel");
      });
      listen(root, "wheel", (e) => e.preventDefault(), { passive: false });
      listen(root, "touchmove", (e) => e.preventDefault(), { passive: false });
      listen(root, "contextmenu", (e) => e.preventDefault());
      listen(root, "dragstart", (e) => e.preventDefault());
      listen(skipBtn, "click", () => quickFinish("skipped"));
      listen(document, "keydown", (e) => {
        if (e.key === "Escape") {
          quickFinish("skipped");
          return;
        }
        if (
          e.target !== skipBtn &&
          [
            " ",
            "PageUp",
            "PageDown",
            "Home",
            "End",
            "ArrowUp",
            "ArrowDown",
          ].indexOf(e.key) >= 0
        )
          e.preventDefault();
      });
      listen(window, "blur", () => {
        if (drag) endDrag("cancel");
      });
      listen(window, "hashchange", () => quickFinish("route"));
      listen(document, "visibilitychange", onVisibility);
      if ("ResizeObserver" in window) {
        ro = new ResizeObserver(onResize);
        ro.observe(root);
      } else listen(window, "resize", onResize);
    }
    function onVisibility() {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        if (drag) endDrag("cancel");
        sound.suspend();
      } else if (!destroyed && !rafId && stage && !isTerminal(state)) {
        lastTs = 0;
        sound.resume();
        rafId = requestAnimationFrame(loop);
      }
    }
    let resizePending = false;
    function onResize() {
      if (resizePending || destroyed) return;
      resizePending = true;
      requestAnimationFrame(() => {
        resizePending = false;
        if (destroyed || !stage || !root) return;
        const r = root.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) return;
        layout = stage.resize(r.width, r.height);
        sim.anchor[1] = layout.anchorY;
        body.lp = layout.hP * 0.62;
      });
    }

    /* ---------- tương tác kéo dây ---------- */
    function hitTest(cx, cy, ptype) {
      const rect = canvas.getBoundingClientRect();
      const pad = ptype === "touch" ? 44 : ptype === "pen" ? 30 : 22;
      const poly = stage.photoCorners(rect);
      if (inPoly(cx, cy, poly)) return true;
      for (let i = 0; i < 4; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % 4];
        if (distToSeg(cx, cy, a[0], a[1], b[0], b[1]) <= pad * 0.6) return true;
      }
      let prev = null;
      for (let i = 0; i < N; i++) {
        const k = i * 3;
        const p = stage.screenOf(
          sim.pos[k],
          sim.pos[k + 1],
          sim.pos[k + 2],
          rect,
        );
        if (prev && !(p[1] < rect.top - 30 && prev[1] < rect.top - 30)) {
          if (distToSeg(cx, cy, prev[0], prev[1], p[0], p[1]) <= pad)
            return true;
        }
        prev = p;
      }
      return false;
    }
    function onPointerDown(e) {
      if (state !== S.IDLE || drag) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!hitTest(e.clientX, e.clientY, e.pointerType)) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const tip = (N - 1) * 3;
      const t0 = [sim.pos[tip], sim.pos[tip + 1], sim.pos[tip + 2]];
      const w0 = stage.worldAt(e.clientX, e.clientY, rect, t0[2]);
      drag = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: performance.now(),
        t0: performance.now(),
        path: 0,
        w0,
        tip0: t0,
        rect,
      };
      try {
        root.setPointerCapture(e.pointerId);
      } catch (err) {}
      if (!setState(S.DRAG)) {
        drag = null;
        return;
      }
      sim.tipKinematic = true;
      ctl.target = t0.slice();
      root.classList.add("is-grabbing");
      sound.unlock();
      sound.dragStart();
    }
    function onPointerMove(e) {
      if (drag && e.pointerId === drag.id) {
        const now = performance.now();
        const step = Math.hypot(e.clientX - drag.lastX, e.clientY - drag.lastY);
        const dtm = Math.max(1, now - drag.lastT);
        drag.path += step;
        sound.dragMove((step / dtm) * 1000);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        drag.lastT = now;
        const w = stage.worldAt(e.clientX, e.clientY, drag.rect, drag.tip0[2]);
        const r = rubber(w[0] - drag.w0[0], w[1] - drag.w0[1]);
        ctl.target = [drag.tip0[0] + r[0], drag.tip0[1] + r[1], drag.tip0[2]];
        return;
      }
      if (state === S.IDLE && !drag && e.pointerType === "mouse") {
        hoverPt = [e.clientX, e.clientY];
        if (!hoverRaf)
          hoverRaf = requestAnimationFrame(() => {
            hoverRaf = 0;
            if (destroyed || !root || state !== S.IDLE || !hoverPt) return;
            root.classList.toggle(
              "is-grab",
              hitTest(hoverPt[0], hoverPt[1], "mouse"),
            );
          });
      }
    }
    function endDrag(kind) {
      if (!drag) return;
      const d = drag;
      drag = null;
      sim.tipKinematic = false;
      try {
        if (root) root.releasePointerCapture(d.id);
      } catch (err) {}
      sound.dragEnd();
      if (root) root.classList.remove("is-grabbing");
      if (state !== S.DRAG) return;
      let commit = false;
      if (kind === "up") {
        const thr = clamp(window.innerHeight * 0.14, 80, 150);
        const pull = d.lastY - d.y0;
        const dur = performance.now() - d.t0;
        commit = pull >= thr && dur >= 140 && d.path >= thr * 0.9;
      }
      if (commit) startRetract();
      else setState(S.IDLE);
    }

    /* ---------- chuyển cảnh ---------- */
    function startRetract() {
      if (!setState(S.RETRACT)) return;
      ctl.retractFrom = sim.total;
      ctl.retractT = 0;
      body.psiv += (rng() < 0.5 ? -1 : 1) * 0.5;
      sound.retract();
    }
    function startOpen() {
      if (!setState(S.OPEN)) return;
      root.classList.add("is-clear");
      ctl.openT = 0;
      ctl.openPrev = 0;
      sound.curtain();
    }
    function checkOpenTrigger() {
      const tipY = sim.pos[(N - 1) * 3 + 1];
      const bottom = tipY - layout.hP;
      if (
        bottom >= VIEW_H / 2 - 0.25 * layout.hP ||
        ctl.retractT > T_RETRACT + 0.5
      )
        startOpen();
    }
    function updateCurtain(dt) {
      ctl.openT += dt;
      const x = clamp(ctl.openT / T_OPEN, 0, 1);
      const o = smootherstep(x);
      const vel = (o - ctl.openPrev) / Math.max(dt, 1e-3);
      ctl.openPrev = o;
      ctl.open = o;
      const k = 1 - Math.exp(-7 * dt);
      ctl.swing += (clamp(vel * 1.4, 0, 1.2) - ctl.swing) * k;
      ctl.wave += (clamp(vel * 0.5, 0, 0.4) - ctl.wave) * k;
      if (x >= 1 && !ctl.doneTimer)
        ctl.doneTimer = later(() => {
          if (setState(S.DONE)) destroy("completed");
        }, 180);
    }

    /* ---------- vật lý ---------- */
    function physicsStep(h) {
      const st = state;
      ctl.stateT += h;
      ctl.t += h;
      if (st === S.DROP) {
        const x = Math.min(1, ctl.stateT / T_DROP);
        sim.total = Math.max(
          0.05,
          lerp(0.05, layout.baseLen, easeOutBack(x, 1.1)),
        );
        if (x >= 1) {
          if (setState(S.IDLE)) {
            ctl.stretch = 0;
            ctl.stretchV = 0;
            sim.kick((rng() < 0.5 ? -1 : 1) * 1.1, (rng() - 0.5) * 0.8);
            body.thv += (rng() - 0.5) * 0.6;
          }
        }
      } else if (st === S.IDLE || st === S.DRAG) {
        let sT = 0;
        if (st === S.DRAG) {
          const dx = ctl.target[0] - sim.anchor[0];
          const dy = ctl.target[1] - sim.anchor[1];
          const dz = ctl.target[2] - sim.anchor[2];
          sT = clamp(Math.hypot(dx, dy, dz) - layout.baseLen, 0, MAX_STRETCH);
        }
        const sa = -110 * (ctl.stretch - sT) - 9 * ctl.stretchV;
        ctl.stretchV += sa * h;
        ctl.stretch = clamp(ctl.stretch + ctl.stretchV * h, -0.5, MAX_STRETCH);
        sim.total = layout.baseLen + ctl.stretch;
      } else if (st === S.RETRACT || st === S.OPEN) {
        ctl.retractT += h;
        const x = clamp(ctl.retractT / T_RETRACT, 0, 1);
        sim.total = lerp(ctl.retractFrom, layout.endLen, easeInOutCubic(x));
      }
      const tip = (N - 1) * 3;
      if (st === S.DRAG && sim.tipKinematic) {
        const k = 1 - Math.exp(-22 * h);
        for (let c = 0; c < 3; c++) {
          sim.prev[tip + c] = sim.pos[tip + c];
          sim.pos[tip + c] += (ctl.target[c] - sim.pos[tip + c]) * k;
        }
      }
      sim.step(h);
      // gia tốc điểm treo (lọc) -> con lắc ảnh
      const vx = (sim.pos[tip] - ctl.lx) / h;
      const vy = (sim.pos[tip + 1] - ctl.ly) / h;
      const vz = (sim.pos[tip + 2] - ctl.lz) / h;
      const f = 0.25;
      ctl.ax += (clamp((vx - ctl.lvx) / h, -220, 220) - ctl.ax) * f;
      ctl.ay += (clamp((vy - ctl.lvy) / h, -220, 220) - ctl.ay) * f;
      ctl.az += (clamp((vz - ctl.lvz) / h, -220, 220) - ctl.az) * f;
      ctl.lx = sim.pos[tip];
      ctl.ly = sim.pos[tip + 1];
      ctl.lz = sim.pos[tip + 2];
      ctl.lvx = vx;
      ctl.lvy = vy;
      ctl.lvz = vz;
      body.step(h, ctl.ax, ctl.ay, ctl.az);
      /* --- CHỐNG XUYÊN RÈM: mọi góc ảnh luôn ở trước mặt vải ---
         Đỉnh vải cao nhất ~0.125 (nếp gấp) hoặc ~0.145 (dải lead mép trong),
         nên khe hở 0.22 vẫn an toàn; ctl.wave bù sóng vải lúc rèm mở. */
      const tipZ = sim.pos[(N - 1) * 3 + 2];
      const room = Math.max(0, tipZ - (0.22 + ctl.wave));
      // lắc sâu (ph): mép dưới ăn vào khoảng trống trước (nhân 1.15 bù độ nghiêng th)
      const maxPh = Math.asin(clamp(room / (layout.hP * 1.15), 0, 1));
      if (body.ph < -maxPh) {
        body.ph = -maxPh;
        body.phv *= -0.25;
      } else if (body.ph > maxPh) {
        body.ph = maxPh;
        body.phv *= -0.25;
      }
      // xoắn (psi): dùng phần khoảng trống còn lại sau khi ph đã chiếm
      const used = layout.hP * 1.15 * Math.max(0, -Math.sin(body.ph));
      const maxPsi = Math.asin(clamp((room - used) / (layout.pw * 0.5), 0, 1));
      if (body.psi < -maxPsi) {
        body.psi = -maxPsi;
        body.psiv *= -0.25;
      } else if (body.psi > maxPsi) {
        body.psi = maxPsi;
        body.psiv *= -0.25;
      }
    }

    /* ---------- bảo vệ hiệu năng ---------- */
    function perfGuard(dt) {
      if (frames < 12 || state === S.WAIT || state === S.INIT) return;
      slowSum += dt;
      slowCount++;
      if (slowCount < 90) return;
      const avg = slowSum / slowCount;
      slowSum = 0;
      slowCount = 0;
      if (avg > 0.055 && degraded) quickFinish("slow");
      else if (avg > 0.04 && !degraded) {
        degraded = true;
        stage.setPixelRatio(1);
      }
    }

    /* ---------- vòng lặp ---------- */
    function loop(ts) {
      rafId = 0;
      if (destroyed) return;
      try {
        const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.1) : 1 / 60;
        lastTs = ts;
        frames++;
        perfGuard(dt);
        ctl.acc += Math.min(dt, 0.05);
        let n = 0;
        while (ctl.acc >= SUB && n < MAX_SUBSTEPS) {
          physicsStep(SUB);
          ctl.acc -= SUB;
          n++;
          if (destroyed) return;
        }
        if (n === MAX_SUBSTEPS) ctl.acc = 0;
        if (state === S.RETRACT) checkOpenTrigger();
        if (state === S.OPEN) updateCurtain(dt);
        if (destroyed || !stage) return;
        stage.update({
          sim,
          body,
          twist: body.psi * 2,
          open: ctl.open,
          time: ctl.t,
          swing: ctl.swing,
          wave: ctl.wave,
        });
        stage.render();
        if (frames === 2 && canvas) canvas.classList.add("is-ready");
      } catch (e) {
        return fail("runtime", e);
      }
      if (!destroyed && !document.hidden) rafId = requestAnimationFrame(loop);
    }

    /* ---------- chờ Loading hoàn tất ---------- */
    const ready = () => loader.classList.contains("done");
    const go = () => {
      if (mo) {
        mo.disconnect();
        mo = null;
      }
      start();
    };
    window.addEventListener("qn:loader-done", go, {
      once: true,
      signal: bootAbort.signal,
    });
    if (ready()) go();
    else {
      mo = new MutationObserver(() => {
        if (ready()) go();
      });
      mo.observe(loader, { attributes: true, attributeFilter: ["class"] });
    }
    window.QNIntro = {
      get state() {
        return state;
      },
      skip() {
        if (state === S.WAIT) {
          setState(S.SKIP);
          destroy("skipped");
        } else quickFinish("skipped");
      },
    };
  }

  try {
    boot();
  } catch (e) {
    console.warn("[intro] boot lỗi, bỏ qua Intro", e);
  }
})();
