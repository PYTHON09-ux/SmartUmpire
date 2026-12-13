/** Constant-velocity Kalman filter for one axis. State [pos, vel]. Units: whatever you feed it. */
export class Kalman1D {
  constructor(q = 50, r = 1e-4) { this.q = q; this.r = r; this.x0 = 0; this.x1 = 0; this.p00 = 1; this.p01 = 0; this.p11 = 1; }
  init(pos) { this.x0 = pos; this.x1 = 0; this.p00 = this.r; this.p01 = 0; this.p11 = 10; }
  predict(dt) {
    this.x0 += this.x1 * dt;
    const { p00, p01, p11, q } = this;
    this.p00 = p00 + 2 * dt * p01 + dt * dt * p11 + q * dt ** 3 / 3;
    this.p01 = p01 + dt * p11 + q * dt * dt / 2;
    this.p11 = p11 + q * dt;
  }
  update(z) {
    const S = this.p00 + this.r, k0 = this.p00 / S, k1 = this.p01 / S, y = z - this.x0;
    this.x0 += k0 * y; this.x1 += k1 * y;
    const { p00, p01 } = this;
    this.p00 = (1 - k0) * p00; this.p01 = (1 - k0) * p01; this.p11 -= k1 * p01;
  }
}
