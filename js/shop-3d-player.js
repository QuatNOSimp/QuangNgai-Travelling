"use strict";
window.Shop3DPlayer = class {
  constructor(THREE, camera, canvas, colliders, onLockChange) {
    this.THREE = THREE;
    this.camera = camera;
    this.canvas = canvas;
    this.colliders = colliders;
    this.onLockChange = onLockChange;
    this.keys = new Set();
    this.enabled = true;
    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 0.0022;
    this.radius = 0.34;
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.bounds = { minX: -12.35, maxX: 12.35, minZ: -12.35, maxZ: 12.35 };
    this._onMouseMove = this.onMouseMove.bind(this);
    this._onKeyDown = this.onKeyDown.bind(this);
    this._onKeyUp = this.onKeyUp.bind(this);
  }

  bind() {
    document.addEventListener("mousemove", this._onMouseMove);
    document.addEventListener("keydown", this._onKeyDown);
    document.addEventListener("keyup", this._onKeyUp);
  }

  unbind() {
    document.removeEventListener("mousemove", this._onMouseMove);
    document.removeEventListener("keydown", this._onKeyDown);
    document.removeEventListener("keyup", this._onKeyUp);
    this.keys.clear();
  }

  requestLock() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch (e) {}
  }

  onMouseMove(e) {
    if (!this.enabled || document.pointerLockElement !== this.canvas) return;
    this.yaw -= e.movementX * this.sensitivity;
    this.pitch -= e.movementY * this.sensitivity;
    this.pitch = clamp(this.pitch, -1.45, 1.45);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  onKeyDown(e) {
    if (
      !this.enabled ||
      (e.target instanceof Element &&
        e.target.matches("input, textarea, select")) ||
      document.pointerLockElement !== this.canvas
    )
      return;
    const key = e.key.toLowerCase();
    if (
      [
        "w",
        "a",
        "s",
        "d",
        "arrowup",
        "arrowleft",
        "arrowdown",
        "arrowright",
      ].includes(key)
    ) {
      e.preventDefault();
      this.keys.add(key);
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.key.toLowerCase());
  }

  update(delta) {
    if (!this.enabled || document.pointerLockElement !== this.canvas) return;
    const forward =
      this.keys.has("w") || this.keys.has("arrowup")
        ? 1
        : this.keys.has("s") || this.keys.has("arrowdown")
          ? -1
          : 0;
    const right =
      this.keys.has("d") || this.keys.has("arrowright")
        ? 1
        : this.keys.has("a") || this.keys.has("arrowleft")
          ? -1
          : 0;
    if (!forward && !right) return;
    const speed = 4.25 * Math.min(delta, 0.05);
    this.camera.getWorldDirection(this.forward);
    this.forward.y = 0;
    if (this.forward.lengthSq() < 0.0001) {
      this.forward.set(0, 0, -1);
    } else {
      this.forward.normalize();
    }
    // FIX A/D ngược hướng: vector phải = forward × up.
    // Camera Three.js nhìn theo -Z nên right = (-forward.z, 0, forward.x);
    // dấu bị đảo ở bước này sẽ khiến D đi sang trái, A đi sang phải.
    this.right.crossVectors(this.forward, this.camera.up).normalize();
    const moveX = this.forward.x * forward + this.right.x * right;
    const moveZ = this.forward.z * forward + this.right.z * right;
    const length = Math.hypot(moveX, moveZ);
    const dx = (length > 1 ? moveX / length : moveX) * speed;
    const dz = (length > 1 ? moveZ / length : moveZ) * speed;
    this.tryMove(dx, dz);
  }

  tryMove(dx, dz) {
    const nextX = this.camera.position.x + dx;
    const nextZ = this.camera.position.z + dz;
    if (this.canMove(nextX, this.camera.position.z)) {
      this.camera.position.x = nextX;
    }
    if (this.canMove(this.camera.position.x, nextZ)) {
      this.camera.position.z = nextZ;
    }
  }

  canMove(x, z) {
    if (
      x - this.radius < this.bounds.minX ||
      x + this.radius > this.bounds.maxX ||
      z - this.radius < this.bounds.minZ ||
      z + this.radius > this.bounds.maxZ
    )
      return false;
    return !this.colliders.some(
      (box) =>
        x + this.radius > box.minX &&
        x - this.radius < box.maxX &&
        z + this.radius > box.minZ &&
        z - this.radius < box.maxZ,
    );
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
  }

  setPosition(x, y, z, yaw, pitch) {
    this.camera.position.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.camera.rotation.set(pitch, yaw, 0, "YXZ");
  }

  destroy() {
    this.unbind();
    this.keys.clear();
  }
};
