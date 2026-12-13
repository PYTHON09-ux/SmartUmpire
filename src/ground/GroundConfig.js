// Ground configuration. NOTHING here is an official cricket dimension: every value is a
// user-entered default placeholder that the organiser must overwrite for their own ground.
// Coordinate system: origin = centre of striker's stumps, +x = across pitch, +y = towards bowler.
export const UNITS = ['feet', 'inches', 'metres'];

export function newGroundConfig() {
  return {
    id: crypto.randomUUID(),
    name: 'New ground',
    unit: 'feet',
    pitchLength: 40,        // striker's stumps -> bowler's stumps
    pitchWidth: 8,          // width of the strip you will mark as corners
    strikerCrease: 4,       // distance of popping crease from striker's stumps
    bowlerCrease: 4,        // distance of bowler's crease from bowler's stumps
    returnCreaseHalfWidth: 4,
    returnCreaseLength: 6,  // how far return creases extend from the popping crease
    wideLeft: 3,            // distance left of centre line (as seen from camera)
    wideRight: 3,
    stumpSpacing: 0.5,      // centre-to-centre spacing of stumps (set to your own)
    stumpHeight: 2.5,
    calibration: null       // { imagePoints: [{x,y}*4] normalised 0..1, videoSize:{w,h} }
  };
}

export function validateGround(g) {
  const e = [];
  const pos = ['pitchLength', 'pitchWidth', 'wideLeft', 'wideRight', 'strikerCrease', 'bowlerCrease'];
  pos.forEach(k => { if (!(g[k] > 0)) e.push(`${k} must be greater than 0`); });
  if (g.strikerCrease + g.bowlerCrease >= g.pitchLength) e.push('Creases overlap: reduce crease distances or increase pitch length');
  return e;
}

// The 4 pitch corners the umpire taps, in ground coordinates, in tap order:
// near-left, near-right, far-right, far-left (as seen from the camera).
// "Near" = striker's end if the camera sits behind/beside the striker.
export function pitchCornersGround(g) {
  const w = g.pitchWidth / 2;
  return [{ x: -w, y: 0 }, { x: w, y: 0 }, { x: w, y: g.pitchLength }, { x: -w, y: g.pitchLength }];
}

// Overlay lines in ground coordinates, ready to be projected with a homography.
export function groundLines(g) {
  const yp = g.strikerCrease, yb = g.pitchLength - g.bowlerCrease, r = g.returnCreaseHalfWidth;
  return [
    { id: 'popping', color: '#e6ff3d', pts: [{ x: -r, y: yp }, { x: r, y: yp }] },
    { id: 'bowling', color: '#e6ff3d', pts: [{ x: -r, y: yb }, { x: r, y: yb }] },
    { id: 'returnL', color: '#8fd3ff', pts: [{ x: -r, y: yp }, { x: -r, y: yp + g.returnCreaseLength }] },
    { id: 'returnR', color: '#8fd3ff', pts: [{ x: r, y: yp }, { x: r, y: yp + g.returnCreaseLength }] },
    { id: 'wideL', color: '#ff6b5a', pts: [{ x: -g.wideLeft, y: 0 }, { x: -g.wideLeft, y: g.pitchLength }] },
    { id: 'wideR', color: '#ff6b5a', pts: [{ x: g.wideRight, y: 0 }, { x: g.wideRight, y: g.pitchLength }] },
    { id: 'stumpsStriker', color: '#ffffff', pts: [{ x: -g.stumpSpacing, y: 0 }, { x: g.stumpSpacing, y: 0 }] },
    { id: 'stumpsBowler', color: '#ffffff', pts: [{ x: -g.stumpSpacing, y: g.pitchLength }, { x: g.stumpSpacing, y: g.pitchLength }] }
  ];
}
