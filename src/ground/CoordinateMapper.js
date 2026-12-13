import { computeHomography, applyHomography, invert3x3 } from './homography.js';
import { pitchCornersGround } from './GroundConfig.js';

/** Maps between ground-plane coordinates (config unit) and normalised image coordinates (0..1).
 *  IMPORTANT: valid only for points ON the ground plane. Airborne objects (the ball) need the
 *  separate height-estimation logic planned for Milestone 6. */
export class CoordinateMapper {
  constructor(ground) {
    this.H = null; this.Hinv = null;
    const cal = ground.calibration;
    if (cal?.imagePoints?.length === 4) {
      this.H = computeHomography(pitchCornersGround(ground), cal.imagePoints);
      this.Hinv = this.H && invert3x3(this.H);
    }
  }
  get ready() { return !!(this.H && this.Hinv); }
  groundToImage(p) { return this.ready ? applyHomography(this.H, p) : null; }
  imageToGround(p) { return this.ready ? applyHomography(this.Hinv, p) : null; }
}
