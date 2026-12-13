// clips.js — hand-authored keyframe clips for the virtual knight rig.
//
// RIG CONVENTION (A-pose bind — the sculpt's hanging arms ARE the rest pose):
//   upperArm.rx: 0 = hanging (bind), − = swing forward/up (−90 ≈ horizontal
//                forward, −140 ≈ up-forward diagonal, −180 = straight up),
//                + = swing backward
//   upperArm.rz: sideways raise — LEFT arm: − raises outward, + sweeps inward;
//                RIGHT arm: + raises outward, − sweeps inward (mirrored)
//   forearm.rx:  elbow bend — human elbows bend FORWARD, so − = bend
//                (−90 ≈ fully folded), 0 = straight
//   forearm.rz:  lateral elbow tilt — LEFT: − outward tilt, + inward;
//                RIGHT: mirrored (+ outward, − inward)
//   hand.ry:     wrist twist
//   thigh.rx:    − = leg forward; shin.rx: + = knee flexion
//   foot.rx:     − = toes up, + = toes down
//   torso: chest/spine.rx − = lean back, + = curl forward; .ry = turn
//
// Dual-wield: RIGHT hand longsword, LEFT hand the sculpted shield (baked into
// the mesh, riding the arm bones). Every swing is full-body: hips/torso coil
// first, feet pivot, weapon follows last; the shield arm counter-drives.
import { REST_POSE } from './rig.js';

const F = (t, pose, extra = {}) => ({ t, pose: { ...REST_POSE, ...pose }, ...extra });

// canonical dual-wield guard: sword angled forward at the right hip, shield
// raised slightly in front-left. Every clip returns here.
const GUARD = {
  spine: [2, 0, 0], chest: [2, 5, 0], head: [1, -3, 0],
  upperArmR: [-28, -6, 6], forearmR: [-55, 0, -8], handR: [0, 0, 0],
  upperArmL: [-18, 6, -4], forearmL: [-62, 0, 6], handL: [0, 0, 0],
  thighL: [-6, 4, -2], thighR: [6, -5, 2], shinL: [8, 0, 0], shinR: [6, 0, 0],
  footL: [0, -3, 0], footR: [2, 3, 0],
  hipsY: -0.02, hipsFwd: 0.02,
};
const G = (t, pose, extra = {}) => ({ t, pose: { ...REST_POSE, ...GUARD, ...pose }, ...extra });

// ---------------------------------------------------------------- idle
// 5.2 s loop: breathing, weight shifting L<->R, shield bob, head scan.
export const CLIP_IDLE = {
  loop: true,
  frames: [
    G(0.0, {}),
    G(1.3, { // breath in, weight drifts onto the shield side
      spine: [3, -2, 0], chest: [3, 7, 0], head: [2, -4, 0],
      upperArmR: [-30, -6, 7], forearmR: [-58, 0, -8],
      upperArmL: [-20, 7, -5], forearmL: [-66, 0, 6],
      hipsY: -0.004, hipsX: -0.014, ease: 'inOut',
    }),
    G(2.6, { // settle, head scans left past the shield edge
      spine: [2.5, -3, 0], chest: [2, 8, 0], head: [1.5, -8, 0],
      upperArmR: [-29, -6, 6], forearmR: [-56, 0, -8],
      upperArmL: [-19, 7, -4], forearmL: [-64, 0, 6],
      hipsY: -0.012, hipsX: -0.022, ease: 'inOut',
    }),
    G(3.9, { // breath in, weight drifts right, sword arm rises a touch
      spine: [3.5, 3, 0], chest: [3, 2, 0], head: [2, 3, 0],
      upperArmR: [-34, -6, 8], forearmR: [-62, 0, -9],
      upperArmL: [-19, 6, -4], forearmL: [-63, 0, 6],
      hipsY: -0.004, hipsX: 0.016, ease: 'inOut',
    }),
    G(5.2, { ease: 'inOut' }),
  ],
};

// ---------------------------------------------------------------- walk
// 1.05 s stride: heel-strike -> flat -> push-off, chest counter-rotation.
// Sword arm sways with the gait, shield arm stays braced.
export const CLIP_WALK = {
  loop: true,
  frames: [
    G(0.00, { // L heel strike / R toe-off
      spine: [3, -4, 0], chest: [2, 5, 0], head: [1, -2, 0],
      thighL: [-24, 3, -2], shinL: [6, 0, 0], footL: [-8, -3, 0],
      thighR: [16, -3, 2], shinR: [26, 0, 0], footR: [10, 3, 0],
      upperArmR: [-8, -6, 8], forearmR: [-48, 0, -8],
      upperArmL: [-14, 6, -4], forearmL: [-56, 0, 6],
      hips: [0, -5, 0], hipsY: 0.012, hipsX: -0.018,
    }),
    G(0.26, { // L mid-stance
      spine: [3, 0, 0], chest: [2, 0, 0], head: [1, 0, 0],
      thighL: [0, 3, -2], shinL: [10, 0, 0], footL: [2, -3, 0],
      thighR: [-4, -3, 2], shinR: [16, 0, 0], footR: [-6, 3, 0],
      upperArmR: [-22, -6, 7], forearmR: [-52, 0, -8],
      upperArmL: [-16, 6, -4], forearmL: [-58, 0, 6],
      hips: [0, 0, 0], hipsY: -0.024, hipsX: 0, ease: 'inOut',
    }),
    G(0.52, { // R heel strike / L toe-off
      spine: [3, 4, 0], chest: [2, -5, 0], head: [1, 2, 0],
      thighL: [16, 3, -2], shinL: [26, 0, 0], footL: [10, -3, 0],
      thighR: [-24, -3, 2], shinR: [6, 0, 0], footR: [-8, 3, 0],
      upperArmR: [-34, -6, 6], forearmR: [-58, 0, -8],
      upperArmL: [-12, 6, -4], forearmL: [-54, 0, 6],
      hips: [0, 5, 0], hipsY: 0.012, hipsX: 0.018, ease: 'inOut',
    }),
    G(0.78, { // R mid-stance
      spine: [3, 0, 0], chest: [2, 0, 0], head: [1, 0, 0],
      thighL: [-4, 3, -2], shinL: [16, 0, 0], footL: [-6, -3, 0],
      thighR: [0, -3, 2], shinR: [10, 0, 0], footR: [2, 3, 0],
      upperArmR: [-22, -6, 7], forearmR: [-52, 0, -8],
      upperArmL: [-16, 6, -4], forearmL: [-58, 0, 6],
      hips: [0, 0, 0], hipsY: -0.024, hipsX: 0, ease: 'inOut',
    }),
    G(1.05, {
      spine: [3, -4, 0], chest: [2, 5, 0], head: [1, -2, 0],
      thighL: [-24, 3, -2], shinL: [6, 0, 0], footL: [-8, -3, 0],
      thighR: [16, -3, 2], shinR: [26, 0, 0], footR: [10, 3, 0],
      upperArmR: [-8, -6, 8], forearmR: [-48, 0, -8],
      upperArmL: [-14, 6, -4], forearmL: [-56, 0, 6],
      hips: [0, -5, 0], hipsY: 0.012, hipsX: -0.018, ease: 'inOut',
    }),
  ],
};

// ---------------------------------------------------------------- run
// 1.0 s stride: forward lean, shield braced tight against the ribs, sword arm pumps.
export const CLIP_RUN = {
  loop: true,
  frames: [
    G(0.00, { // L flight / reach
      spine: [10, -5, 0], chest: [8, 4, 0], head: [-8, 0, 0],
      thighL: [-45, 3, -2], shinL: [18, 0, 0], footL: [4, -3, 0],
      thighR: [28, -3, 2], shinR: [46, 0, 0], footR: [12, 3, 0],
      upperArmR: [-58, -6, 10], forearmR: [-85, 0, -10],
      upperArmL: [-30, 6, -6], forearmL: [-62, 0, 6],
      hips: [0, -6, 0], hipsY: 0.026, hipsX: -0.02,
    }),
    G(0.16, { // L stance absorb
      spine: [8, 0, 0], chest: [8, 0, 0], head: [-8, 0, 0],
      thighL: [-10, 3, -2], shinL: [26, 0, 0], footL: [0, -3, 0],
      thighR: [-6, -3, 2], shinR: [24, 0, 0], footR: [-4, 3, 0],
      upperArmR: [-14, -6, 8], forearmR: [-70, 0, -10],
      upperArmL: [-16, 6, -5], forearmL: [-58, 0, 6],
      hips: [0, 0, 0], hipsY: -0.045, hipsX: 0, ease: 'inQ',
    }),
    G(0.34, { // R flight / reach
      spine: [10, 5, 0], chest: [8, -4, 0], head: [-8, 0, 0],
      thighL: [28, 3, -2], shinL: [46, 0, 0], footL: [12, -3, 0],
      thighR: [-45, -3, 2], shinR: [18, 0, 0], footR: [4, 3, 0],
      upperArmR: [10, -6, 6], forearmR: [-62, 0, -8],
      upperArmL: [-44, 6, -8], forearmL: [-68, 0, 6],
      hips: [0, 6, 0], hipsY: 0.026, hipsX: 0.02, ease: 'inOut',
    }),
    G(0.50, { // R stance absorb
      spine: [8, 0, 0], chest: [8, 0, 0], head: [-8, 0, 0],
      thighL: [-6, 3, -2], shinL: [24, 0, 0], footL: [-4, -3, 0],
      thighR: [-10, -3, 2], shinR: [26, 0, 0], footR: [0, 3, 0],
      upperArmR: [-16, -6, 8], forearmR: [-70, 0, -10],
      upperArmL: [-18, 6, -5], forearmL: [-58, 0, 6],
      hips: [0, 0, 0], hipsY: -0.045, hipsX: 0, ease: 'inQ',
    }),
    G(0.66, {
      spine: [10, -5, 0], chest: [8, 4, 0], head: [-8, 0, 0],
      thighL: [-45, 3, -2], shinL: [18, 0, 0], footL: [4, -3, 0],
      thighR: [28, -3, 2], shinR: [46, 0, 0], footR: [12, 3, 0],
      upperArmR: [-58, -6, 10], forearmR: [-85, 0, -10],
      upperArmL: [-30, 6, -6], forearmL: [-62, 0, 6],
      hips: [0, -6, 0], hipsY: 0.026, hipsX: -0.02, ease: 'inOut',
    }),
    G(0.82, {
      spine: [8, 0, 0], chest: [8, 0, 0], head: [-8, 0, 0],
      thighL: [-6, 3, -2], shinL: [24, 0, 0], footL: [-4, -3, 0],
      thighR: [-10, -3, 2], shinR: [26, 0, 0], footR: [0, 3, 0],
      upperArmR: [-16, -6, 8], forearmR: [-70, 0, -10],
      upperArmL: [-18, 6, -5], forearmL: [-58, 0, 6],
      hips: [0, 0, 0], hipsY: -0.045, hipsX: 0, ease: 'inQ',
    }),
    G(1.00, {
      spine: [10, -5, 0], chest: [8, 4, 0], head: [-8, 0, 0],
      thighL: [-45, 3, -2], shinL: [18, 0, 0], footL: [4, -3, 0],
      thighR: [28, -3, 2], shinR: [46, 0, 0], footR: [12, 3, 0],
      upperArmR: [-58, -6, 10], forearmR: [-85, 0, -10],
      upperArmL: [-30, 6, -6], forearmL: [-62, 0, 6],
      hips: [0, -6, 0], hipsY: 0.026, hipsX: -0.02, ease: 'inOut',
    }),
  ],
};

// ------------------------------------------------- attack 1: diagonal slash (R->L)
// dur 0.80 — strike window 0.28-0.44 (impact 0.34). Shield counter-drives.
export const CLIP_ATTACK1 = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.10, { // COIL: sword drifts back-up-right, shield checks forward
      chest: [4, 14, 0], hips: [0, 9, 0], head: [0, -9, 0],
      upperArmR: [5, -8, 22], forearmR: [-35, 0, -12],
      upperArmL: [-40, 8, -8], forearmL: [-46, 0, 8],
      hipsY: -0.05, hipsFwd: 0.0, ease: 'outQ',
    }),
    G(0.24, { // APEX: sword high right, body coiled
      chest: [0, 26, 0], hips: [0, 14, 0], head: [0, -15, 0],
      upperArmR: [-40, -6, 92], forearmR: [-22, 0, -6],
      upperArmL: [0, 10, 0], forearmL: [-40, 0, 4],
      thighL: [-8, 4, -2], thighR: [6, -5, 2],
      hipsY: -0.03, ease: 'inOut',
    }),
    G(0.34, { // IMPACT: explosive sweep down-across, hips uncoil first
      chest: [6, -28, 0], hips: [0, -16, 0], head: [0, 18, 0],
      upperArmR: [-72, -4, 8], forearmR: [-16, 0, -6],
      upperArmL: [-6, 8, -10], forearmL: [-34, 0, 8],
      thighL: [-14, 4, -2], thighR: [8, -5, 2],
      hipsY: -0.06, hipsFwd: 0.12, ease: 'inC',
    }),
    G(0.44, { // FOLLOW-THROUGH: blade overshoots across to the left
      chest: [8, -34, 0], hips: [0, -20, 0], head: [0, 20, 0],
      upperArmR: [-96, -4, -12], forearmR: [-22, 0, -10],
      upperArmL: [-4, 8, -12], forearmL: [-30, 0, 8],
      hipsY: -0.07, hipsFwd: 0.16, ease: 'outQ',
    }),
    G(0.62, { // SETTLE: rebound with weight
      chest: [5, -17, 0], hips: [0, -7, 0], head: [0, 10, 0],
      upperArmR: [-44, -6, 4], forearmR: [-40, 0, -8],
      upperArmL: [-12, 7, -6], forearmL: [-50, 0, 6],
      hipsY: -0.04, hipsFwd: 0.07, ease: 'outBack',
    }),
    G(0.80, { ease: 'inOut' }),
  ],
};

// ------------------------------------------------- attack 2: rising cut (L->R)
// dur 0.80 — strike window 0.24-0.40 (impact 0.30).
export const CLIP_ATTACK2 = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.10, { // COIL: sword sinks low-left, body compresses
      chest: [10, -22, 0], hips: [0, -12, 0], head: [0, 16, 0],
      upperArmR: [-28, -4, -14], forearmR: [-70, 0, -16],
      upperArmL: [-10, 10, 0], forearmL: [-40, 0, 4],
      hipsY: -0.07, hipsFwd: 0.04, ease: 'outQ',
    }),
    G(0.24, { // APEX low: crouched, blade behind-left under the shield
      chest: [12, -28, 0], hips: [0, -15, 0], head: [0, 18, 0],
      upperArmR: [-46, -4, -20], forearmR: [-76, 0, -18],
      upperArmL: [-8, 10, -2], forearmL: [-38, 0, 4],
      hipsY: -0.09, hipsFwd: 0.08, ease: 'inOut',
    }),
    G(0.30, { // IMPACT: rising cut, whole body extends upward
      chest: [-4, 24, 0], hips: [0, 12, 0], head: [0, -16, 0],
      upperArmR: [-118, -6, 30], forearmR: [-12, 0, -6],
      upperArmL: [-26, 12, -10], forearmL: [-50, 0, 8],
      thighL: [-16, 4, -2], thighR: [6, -5, 2],
      hipsY: 0.01, hipsFwd: 0.16, ease: 'inC',
    }),
    G(0.40, { // FOLLOW-THROUGH: blade high right
      chest: [-6, 30, 0], hips: [0, 15, 0], head: [0, -18, 0],
      upperArmR: [-142, -6, 44], forearmR: [-14, 0, -6],
      upperArmL: [-30, 12, -12], forearmL: [-52, 0, 8],
      hipsY: 0.02, hipsFwd: 0.18, ease: 'outQ',
    }),
    G(0.58, { // SETTLE
      chest: [-2, 18, 0], hips: [0, 8, 0], head: [0, -10, 0],
      upperArmR: [-60, -6, 22], forearmR: [-30, 0, -8],
      upperArmL: [-22, 10, -8], forearmL: [-52, 0, 7],
      hipsY: 0.0, hipsFwd: 0.08, ease: 'outBack',
    }),
    G(0.80, { ease: 'inOut' }),
  ],
};

// ------------------------------------------------- attack 3: SHIELD BASH
// dur 0.72 — strike window 0.30-0.42 (impact 0.32). Hips drive the punch.
export const CLIP_ATTACK3 = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.10, { // COIL: shield pulls back past the ribs, torso twists left
      chest: [4, -14, 0], hips: [0, -8, 0], head: [0, 8, 0],
      upperArmL: [12, 10, 14], forearmL: [-85, 0, 14],
      upperArmR: [-30, -10, 4], forearmR: [-45, 0, -12],
      hipsY: -0.05, hipsFwd: -0.02, ease: 'outQ',
    }),
    G(0.22, { // APEX: fully wound, weight on the back foot
      chest: [6, -18, 0], hips: [0, -10, 0], head: [0, 10, 0],
      upperArmL: [18, 12, 18], forearmL: [-95, 0, 16],
      upperArmR: [-34, -10, 2], forearmR: [-50, 0, -12],
      thighR: [10, -5, 2],
      hipsY: -0.06, hipsFwd: -0.04, ease: 'inOut',
    }),
    G(0.32, { // BASH: explosive hip drive, shield spears forward
      chest: [8, 16, 0], hips: [0, 10, 0], head: [-6, -8, 0],
      upperArmL: [-80, 8, -10], forearmL: [-12, 0, 2],
      upperArmR: [-20, -10, 10], forearmR: [-42, 0, -10],
      thighL: [-18, 4, -2], thighR: [4, -5, 2],
      hipsY: -0.05, hipsFwd: 0.18, ease: 'inC',
    }),
    G(0.42, { // OVERSHOOT: arm fully extended, shoulder rolls in
      chest: [9, 20, 0], hips: [0, 12, 0], head: [-8, -8, 0],
      upperArmL: [-94, 8, -14], forearmL: [-6, 0, 2],
      upperArmR: [-16, -10, 12], forearmR: [-38, 0, -10],
      hipsY: -0.05, hipsFwd: 0.22, ease: 'outQ',
    }),
    G(0.56, { // SETTLE
      chest: [5, 10, 0], hips: [0, 5, 0], head: [-4, -6, 0],
      upperArmL: [-38, 8, -6], forearmL: [-40, 0, 6],
      upperArmR: [-24, -8, 8], forearmR: [-48, 0, -8],
      hipsY: -0.03, hipsFwd: 0.09, ease: 'outBack',
    }),
    G(0.72, { ease: 'inOut' }),
  ],
};

// ------------------------------------------------- attack 4: overhead slam
// dur 0.98 — strike window 0.36-0.52 (impact 0.40).
export const CLIP_ATTACK4 = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.12, { // COIL: dip back, shoulders load
      chest: [-4, 4, 0], spine: [-2, 0, 0], head: [-2, 0, 0],
      upperArmR: [10, -6, 20], forearmR: [-45, 0, -10],
      upperArmL: [8, 8, -18], forearmL: [-45, 0, 10],
      hipsY: -0.05, ease: 'outQ',
    }),
    G(0.30, { // APEX: sword + shield overhead, leaning back
      chest: [-14, 4, 0], spine: [-8, 0, 0], head: [-12, 0, 0],
      upperArmR: [-148, -4, 34], forearmR: [-10, 0, -6],
      upperArmL: [-138, 6, -32], forearmL: [-12, 0, 6],
      thighL: [-6, 4, -2], thighR: [-6, -5, 2],
      hipsY: -0.04, ease: 'inOut',
    }),
    G(0.40, { // SLAM: full-body crash, knees buckle
      chest: [18, 0, 0], spine: [10, 0, 0], head: [10, 0, 0],
      upperArmR: [-52, -4, 8], forearmR: [-10, 0, -6],
      upperArmL: [-48, 6, -8], forearmL: [-10, 0, 6],
      thighL: [-22, 4, -2], thighR: [-22, -5, 2],
      shinL: [30, 0, 0], shinR: [30, 0, 0],
      hipsY: -0.16, hipsFwd: 0.22, ease: 'inC',
    }),
    G(0.50, { // FOLLOW-THROUGH: deepest point
      chest: [20, 0, 0], spine: [12, 0, 0], head: [12, 0, 0],
      upperArmR: [-44, -4, 4], forearmR: [-8, 0, -6],
      upperArmL: [-42, 6, -6], forearmL: [-8, 0, 6],
      thighL: [-24, 4, -2], thighR: [-24, -5, 2],
      shinL: [34, 0, 0], shinR: [34, 0, 0],
      hipsY: -0.18, hipsFwd: 0.24, ease: 'outQ',
    }),
    G(0.68, { // SETTLE: rebound up
      chest: [10, 0, 0], spine: [6, 0, 0], head: [6, 0, 0],
      upperArmR: [-24, -6, 8], forearmR: [-28, 0, -8],
      upperArmL: [-22, 8, -8], forearmL: [-30, 0, 8],
      shinL: [16, 0, 0], shinR: [16, 0, 0],
      hipsY: -0.10, hipsFwd: 0.10, ease: 'outBack',
    }),
    G(0.98, { spine: [2, 0, 0], shinL: [8, 0, 0], shinR: [6, 0, 0], ease: 'inOut' }),
  ],
};

// ---------------------------------------------------------------- block (shield up front)
export const CLIP_BLOCK = {
  loop: true,
  frames: [
    G(0.0, { // shield front-center, crouched braced; sword arm stays low
      chest: [8, 4, 0], spine: [5, 0, 0], head: [4, -5, 0],
      upperArmL: [-62, 4, -10], forearmL: [-85, 0, 8],
      upperArmR: [-8, -6, 12], forearmR: [-18, 0, -14],
      thighL: [-16, 4, -2], thighR: [-16, -5, 2],
      shinL: [24, 0, 0], shinR: [24, 0, 0],
      hipsY: -0.10,
    }),
    G(1.3, { // breathing while braced
      chest: [9, 5, 0], spine: [6, 0, 0], head: [5, -5, 0],
      upperArmL: [-66, 4, -11], forearmL: [-89, 0, 8],
      upperArmR: [-10, -6, 13], forearmR: [-21, 0, -14],
      thighL: [-16, 4, -2], thighR: [-16, -5, 2],
      shinL: [24, 0, 0], shinR: [24, 0, 0],
      hipsY: -0.11, hipsX: -0.005, ease: 'inOut',
    }),
    G(2.6, {
      chest: [8, 4, 0], spine: [5, 0, 0], head: [4, -5, 0],
      upperArmL: [-62, 4, -10], forearmL: [-85, 0, 8],
      upperArmR: [-8, -6, 12], forearmR: [-18, 0, -14],
      thighL: [-16, 4, -2], thighR: [-16, -5, 2],
      shinL: [24, 0, 0], shinR: [24, 0, 0],
      hipsY: -0.10, ease: 'inOut',
    }),
  ],
};

// ---------------------------------------------------------------- shield-hit recoil
export const CLIP_BLOCKHIT = {
  loop: false,
  frames: [
    G(0.0, { // impact — shield slammed back into the body
      chest: [2, 6, 0], spine: [0, 0, 0],
      upperArmL: [-28, 8, 4], forearmL: [-100, 0, 14],
      upperArmR: [-10, -10, 10], forearmR: [-52, 0, -12],
      hipsY: -0.15, hipsFwd: -0.06,
    }),
    G(0.10, { // compress a little more
      chest: [0, 6, 0], spine: [-2, 0, 0],
      upperArmL: [-22, 10, 8], forearmL: [-106, 0, 16],
      hipsY: -0.17, hipsFwd: -0.09, ease: 'inQ',
    }),
    G(0.30, { // hold braced
      chest: [2, 6, 0], spine: [0, 0, 0],
      upperArmL: [-28, 8, 4], forearmL: [-100, 0, 14],
      hipsY: -0.15, hipsFwd: -0.06, ease: 'outQ',
    }),
    G(0.52, { // re-brace
      chest: [8, 4, 0], spine: [5, 0, 0],
      upperArmL: [-62, 4, -10], forearmL: [-85, 0, 8],
      hipsY: -0.10, hipsFwd: 0, ease: 'outBack',
    }),
  ],
};

// ---------------------------------------------------------------- dodge roll
export const CLIP_DODGE = {
  loop: false,
  frames: [
    G(0.0, { // crouch prep
      chest: [16, 0, 0], spine: [10, 0, 0], head: [-10, 0, 0],
      upperArmL: [-40, 8, -6], forearmL: [-80, 0, 10],
      upperArmR: [-36, -8, 8], forearmR: [-78, 0, -10],
      thighL: [-46, 3, -2], thighR: [-46, -3, 2],
      shinL: [60, 0, 0], shinR: [60, 0, 0],
      hipsY: -0.22, ease: 'outQ',
    }),
    G(0.18, { // tucked tight, shield hugged to the body
      chest: [28, 0, 0], spine: [16, 0, 0], head: [-16, 0, 0],
      upperArmL: [-30, 12, 12], forearmL: [-95, 0, 16],
      upperArmR: [-26, -12, -12], forearmR: [-92, 0, -16],
      thighL: [-80, 3, -2], thighR: [-80, -3, 2],
      shinL: [96, 0, 0], shinR: [96, 0, 0],
      hipsY: -0.30, ease: 'inQ',
    }),
    G(0.42, { // tucked (hold through the roll)
      chest: [28, 0, 0], spine: [16, 0, 0], head: [-16, 0, 0],
      upperArmL: [-30, 12, 12], forearmL: [-95, 0, 16],
      upperArmR: [-26, -12, -12], forearmR: [-92, 0, -16],
      thighL: [-80, 3, -2], thighR: [-80, -3, 2],
      shinL: [96, 0, 0], shinR: [96, 0, 0],
      hipsY: -0.30, ease: 'lin',
    }),
    G(0.62, { // stand up, land with weight
      chest: [10, 0, 0], spine: [6, 0, 0], head: [-4, 0, 0],
      upperArmR: [-30, -8, 8], forearmR: [-52, 0, -8],
      upperArmL: [-28, 8, -6], forearmL: [-55, 0, 8],
      thighL: [-20, 3, -2], thighR: [-20, -3, 2],
      shinL: [30, 0, 0], shinR: [30, 0, 0],
      hipsY: -0.10, ease: 'outBack',
    }),
    G(0.8, { ease: 'inOut' }),
  ],
};

// ---------------------------------------------------------------- hurt flinch
export const CLIP_HIT = {
  loop: false,
  frames: [
    G(0.0, { // impact — knocked back, arms fly up
      chest: [-14, -4, 0], spine: [-8, -2, 0], head: [-16, 4, 0],
      upperArmR: [4, -10, 18], forearmR: [-30, 0, -14],
      upperArmL: [2, 10, -16], forearmL: [-30, 0, 14],
      thighL: [-4, 3, -2], thighR: [4, -3, 2],
      hipsY: -0.06, hipsFwd: -0.08,
    }),
    G(0.12, { // compress deeper
      chest: [-18, -6, 0], spine: [-10, -2, 0], head: [-20, 4, 0],
      upperArmR: [8, -10, 20], forearmR: [-34, 0, -14],
      upperArmL: [6, 10, -18], forearmL: [-34, 0, 14],
      hipsY: -0.09, hipsFwd: -0.12, ease: 'inQ',
    }),
    G(0.28, { // recover most of the way
      chest: [-6, -2, 0], spine: [-3, -1, 0], head: [-8, 2, 0],
      upperArmR: [-16, -8, 10], forearmR: [-44, 0, -10],
      upperArmL: [-14, 8, -8], forearmL: [-48, 0, 8],
      hipsY: -0.03, hipsFwd: -0.03, ease: 'outQ',
    }),
    G(0.45, { ease: 'outBack' }),
  ],
};

// ---------------------------------------------------------------- death (limp)
export const CLIP_DEATH = {
  loop: false,
  frames: [
    G(0.0, { // hit — arms fly slightly out, shield drops
      chest: [-8, 0, 0], spine: [-4, 0, 0], head: [-14, 0, 0],
      upperArmR: [2, -6, 16], forearmR: [-18, 0, -10],
      upperArmL: [2, 6, -14], forearmL: [-18, 0, 10],
      thighL: [-6, 2, 0], thighR: [-6, -2, 0],
      shinL: [10, 0, 0], shinR: [14, 0, 0],
      hipsY: -0.05,
    }),
    G(0.5, { // sagging, accelerating collapse
      chest: [-4, 0, 0], spine: [-2, 0, 0], head: [-24, 6, 0],
      upperArmR: [4, -4, 8], forearmR: [-10, 0, -6],
      upperArmL: [4, 4, -6], forearmL: [-10, 0, 6],
      thighL: [-10, 2, 0], thighR: [-4, -2, 0],
      shinL: [16, 0, 0], shinR: [22, 0, 0],
      hipsY: -0.08, ease: 'inC',
    }),
    G(1.6, { // limp rest
      chest: [-4, 0, 0], spine: [-2, 0, 0], head: [-24, 6, 0],
      upperArmR: [4, -4, 8], forearmR: [-10, 0, -6],
      upperArmL: [4, 4, -6], forearmL: [-10, 0, 6],
      thighL: [-10, 2, 0], thighR: [-4, -2, 0],
      shinL: [16, 0, 0], shinR: [22, 0, 0],
      hipsY: -0.08, ease: 'outQ',
    }),
  ],
};

// =================================================================
// CINEMATIC CLIPS — the mindscape (chained, unconscious, awakening)
// =================================================================

// lying on the back, faint breathing (loop). Body rotation handled by director.
export const CLIP_LIE = {
  loop: true,
  frames: [
    F(0.0, { // limp, arms slightly out (chains pull them), head turned
      spine: [0, 0, 0], chest: [0, 0, 0], head: [4, 12, 0],
      upperArmR: [4, -8, 14], forearmR: [-12, 0, -6],
      upperArmL: [4, 8, -14], forearmL: [-12, 0, 6],
      thighL: [3, 4, 0], thighR: [3, -4, 0],
      shinL: [5, 0, 0], shinR: [8, 0, 0],
      footL: [14, -3, 0], footR: [14, 3, 0],
      hipsY: 0,
    }),
    F(1.4, { // breath in — chest rises
      spine: [2, 0, 0], chest: [3, 0, 0], head: [5, 12, 0],
      upperArmR: [5, -8, 15], forearmR: [-13, 0, -6],
      upperArmL: [5, 8, -15], forearmL: [-13, 0, 6],
      thighL: [3, 4, 0], thighR: [3, -4, 0],
      shinL: [5, 0, 0], shinR: [8, 0, 0],
      footL: [14, -3, 0], footR: [14, 3, 0],
      hipsY: 0.004, ease: 'inOut',
    }),
    F(2.8, { // breath out — settle
      spine: [0, 0, 0], chest: [0, 0, 0], head: [4, 12, 0],
      upperArmR: [4, -8, 14], forearmR: [-12, 0, -6],
      upperArmL: [4, 8, -14], forearmL: [-12, 0, 6],
      thighL: [3, 4, 0], thighR: [3, -4, 0],
      shinL: [5, 0, 0], shinR: [8, 0, 0],
      footL: [14, -3, 0], footR: [14, 3, 0],
      hipsY: 0, ease: 'inOut',
    }),
  ],
};

// strain: pulling against the chains (non-loop; director replays faster)
export const CLIP_STRAIN = {
  loop: false,
  frames: [
    F(0.0, { // gather breath, body stills
      head: [4, 10, 0], chest: [0, 0, 0],
      upperArmL: [4, 8, -14], forearmL: [-12, 0, 6],
      upperArmR: [4, -8, 14], forearmR: [-12, 0, -6],
      hipsY: 0,
    }),
    F(0.30, { // PULL: arms yank inward toward the chest, back arches
      head: [-10, 6, 0], chest: [-12, 0, 0], spine: [-7, 0, 0],
      upperArmL: [-50, 14, 18], forearmL: [-72, 0, 12],
      upperArmR: [-46, -14, -16], forearmR: [-68, 0, -12],
      thighL: [-22, 6, 0], thighR: [-18, -6, 0],
      shinL: [34, 0, 0], shinR: [30, 0, 0],
      footL: [8, -3, 0], footR: [8, 3, 0],
      hipsY: -0.015, ease: 'inC',
    }),
    F(0.62, { // hold — trembling against the iron
      head: [-9, 7, 0], chest: [-11.5, 1, 0], spine: [-6.5, 0, 0],
      upperArmL: [-48, 15, 17], forearmL: [-74, 0, 13],
      upperArmR: [-44, -15, -15], forearmR: [-70, 0, -13],
      thighL: [-21, 6, 0], thighR: [-17, -6, 0],
      shinL: [33, 0, 0], shinR: [31, 0, 0],
      hipsY: -0.013, ease: 'lin',
    }),
    F(0.95, { // exhale — sag back down
      head: [4, 10, 0], chest: [-2, 0, 0], spine: [-1, 0, 0],
      upperArmL: [-6, 8, -10], forearmL: [-20, 0, 8],
      upperArmR: [-6, -8, 10], forearmR: [-20, 0, -8],
      thighL: [-4, 4, 0], thighR: [-4, -4, 0],
      shinL: [12, 0, 0], shinR: [14, 0, 0],
      hipsY: -0.004, ease: 'outQ',
    }),
    F(1.3, { hipsY: 0, ease: 'inOut' }),
  ],
};

// chain break: one explosive snap (non-loop, 0.55s)
export const CLIP_BREAK = {
  loop: false,
  frames: [
    F(0.0, { // deepest coil — everything wound tight
      head: [-14, 4, 0], chest: [-16, 0, 0], spine: [-10, 0, 0],
      upperArmL: [-58, 12, 16], forearmL: [-80, 0, 14],
      upperArmR: [-54, -12, -14], forearmR: [-76, 0, -14],
      thighL: [-30, 6, 0], thighR: [-26, -6, 0],
      shinL: [44, 0, 0], shinR: [40, 0, 0],
      hipsY: -0.02, ease: 'outQ',
    }),
    F(0.18, { // SNAP: arms whip outward-down, chest crashes flat, legs kick
      head: [10, -4, 0], chest: [10, 0, 0], spine: [6, 0, 0],
      upperArmL: [-12, 10, -34], forearmL: [-6, 0, 4],
      upperArmR: [-10, -10, 32], forearmR: [-6, 0, -4],
      thighL: [6, 2, 0], thighR: [4, -2, 0],
      shinL: [6, 0, 0], shinR: [8, 0, 0],
      footL: [22, -3, 0], footR: [22, 3, 0],
      hipsY: 0.02, ease: 'inC',
    }),
    F(0.34, { // land, shudder
      head: [6, 2, 0], chest: [4, 0, 0], spine: [2, 0, 0],
      upperArmL: [0, 8, -20], forearmL: [-10, 0, 6],
      upperArmR: [0, -8, 18], forearmR: [-10, 0, -6],
      thighL: [2, 3, 0], thighR: [2, -3, 0],
      shinL: [8, 0, 0], shinR: [10, 0, 0],
      hipsY: 0, ease: 'outQ',
    }),
    F(0.55, { ease: 'inOut' }),
  ],
};

// wake-up: from flat on the back to a fighting stance (~5.4 s).
// Body rotation (lying -> upright) is driven by the story director in sync.
export const CLIP_WAKEUP = {
  loop: false,
  frames: [
    F(0.0, { // coming to — head turns, hand drifts toward the chest
      head: [4, 12, 0], chest: [0, 0, 0],
      upperArmR: [-30, -10, 8], forearmR: [-55, 0, -8],
      upperArmL: [4, 8, -14], forearmL: [-12, 0, 6],
      thighL: [3, 4, 0], thighR: [3, -4, 0],
      shinL: [5, 0, 0], shinR: [8, 0, 0],
      hipsY: 0,
    }),
    F(0.9, { // head lifts, chest arches — consciousness flooding back
      head: [-20, 8, 0], chest: [-8, 2, 0], spine: [-5, 0, 0],
      upperArmR: [-48, -12, 10], forearmR: [-70, 0, -10],
      upperArmL: [0, 8, -12], forearmL: [-16, 0, 6],
      thighL: [2, 4, 0], thighR: [2, -4, 0],
      hipsY: -0.004, ease: 'inC',
    }),
    F(1.7, { // roll prep: legs tuck, arm reaches across the body
      head: [-8, 14, 0], chest: [10, 6, 0], spine: [8, 2, 0],
      upperArmL: [-55, 16, -22], forearmL: [-60, 0, 10],
      upperArmR: [-38, -18, 18], forearmR: [-55, 0, -10],
      thighL: [-52, 8, -6], thighR: [-30, -8, 8],
      shinL: [72, 0, 0], shinR: [50, 0, 0],
      hipsY: -0.08, ease: 'inOut',
    }),
    F(2.4, { // hands planted, pushing off the ground (director rotates upright)
      head: [-6, 4, 0], chest: [20, 0, 0], spine: [16, 0, 0],
      upperArmL: [-18, 10, -14], forearmL: [-24, 0, 8],
      upperArmR: [-20, -10, 14], forearmR: [-26, 0, -8],
      thighL: [-82, 6, -6], thighR: [-72, -6, 8],
      shinL: [98, 0, 0], shinR: [88, 0, 0],
      hipsY: -0.46, ease: 'inOut',
    }),
    F(3.3, { // rising: legs unfold under the body
      head: [-4, -2, 0], chest: [10, 0, 0], spine: [6, 0, 0],
      upperArmL: [-14, 6, -8], forearmL: [-30, 0, 6],
      upperArmR: [-16, -6, 8], forearmR: [-32, 0, -6],
      thighL: [-34, 5, -3], thighR: [-26, -6, 3],
      shinL: [44, 0, 0], shinR: [38, 0, 0],
      hipsY: -0.20, ease: 'outQ',
    }),
    F(4.0, { // standing — a wobble of re-learning balance
      head: [-8, 4, 0], chest: [-6, 6, 0], spine: [-3, 0, 0],
      upperArmR: [-22, -6, 8], forearmR: [-46, 0, -8],
      upperArmL: [-16, 6, -6], forearmL: [-50, 0, 8],
      thighL: [-4, 5, -2], thighR: [8, -6, 2],
      shinL: [12, 0, 0], shinR: [10, 0, 0],
      hipsY: -0.01, ease: 'inOut',
    }),
    F(4.7, { // roll the shoulders, settle into the guard
      ease: 'outBack',
    }),
    F(5.4, { ease: 'inOut' }),
  ],
};

// =================================================================
// BROTHER clips — the strong enemy (telegraphs must be readable)
// =================================================================

// overhead chop (dur 1.1, strike lands 0.55 — hard requirement)
export const CLIP_EATTACK = {
  loop: false,
  frames: [
    F(0.0, { // raise begins
      chest: [-8, 4, 0], spine: [-4, 0, 0], head: [-10, -4, 0],
      upperArmR: [-95, -6, 62], forearmR: [-22, 0, -6],
      upperArmL: [-92, 6, -60], forearmL: [-24, 0, 6],
      thighL: [-8, 3, -2], thighR: [-8, -3, 2],
      hipsY: -0.02,
    }),
    F(0.18, { // rising fast
      chest: [-12, 5, 0], spine: [-6, 0, 0], head: [-12, -4, 0],
      upperArmR: [-112, -6, 70], forearmR: [-24, 0, -6],
      upperArmL: [-108, 6, -68], forearmL: [-26, 0, 6],
      hipsY: -0.03, ease: 'outC',
    }),
    F(0.30, { // hold at top — telegraph window opens
      chest: [-15, 7, 0], spine: [-9, 0, 0], head: [-15, -5, 0],
      upperArmR: [-122, -6, 74], forearmR: [-26, 0, -6],
      upperArmL: [-118, 6, -72], forearmL: [-28, 0, 6],
      hipsY: -0.035, ease: 'inOut',
    }),
    F(0.36, { // tremble
      chest: [-14, 5.5, 0], spine: [-8.5, 0, 0], head: [-14, -4, 0],
      upperArmR: [-119, -6, 72], forearmR: [-25, 0, -6],
      upperArmL: [-115, 6, -70], forearmL: [-27, 0, 6],
      hipsY: -0.033, ease: 'lin',
    }),
    F(0.42, { // hold peak
      chest: [-16, 7, 0], spine: [-10, 0, 0], head: [-16, -5, 0],
      upperArmR: [-124, -6, 76], forearmR: [-27, 0, -6],
      upperArmL: [-120, 6, -74], forearmL: [-29, 0, 6],
      hipsY: -0.04, ease: 'inOut',
    }),
    F(0.50, { // MICRO-COIL: tiny rise right before the chop
      chest: [-17.5, 6, 0], spine: [-11, 0, 0], head: [-17, -4, 0],
      upperArmR: [-127, -6, 78], forearmR: [-28, 0, -6],
      upperArmL: [-123, 6, -76], forearmL: [-30, 0, 6],
      hipsY: -0.045, ease: 'outQ',
    }),
    F(0.55, { // CHOP!
      chest: [20, 0, 0], spine: [12, 0, 0], head: [8, 4, 0],
      upperArmR: [-55, -4, 10], forearmR: [-10, 0, -6],
      upperArmL: [-50, 4, -8], forearmL: [-10, 0, 6],
      thighL: [-24, 3, -2], thighR: [-24, -3, 2],
      shinL: [32, 0, 0], shinR: [32, 0, 0],
      hipsY: -0.16, hipsFwd: 0.20, ease: 'inC',
    }),
    F(0.64, { // overshoot
      chest: [22, 0, 0], spine: [14, 0, 0], head: [10, 4, 0],
      upperArmR: [-46, -4, 4], forearmR: [-8, 0, -6],
      upperArmL: [-44, 4, -4], forearmL: [-8, 0, 6],
      hipsY: -0.18, hipsFwd: 0.24, ease: 'outQ',
    }),
    F(0.85, { // settle
      chest: [10, 2, 0], spine: [6, 0, 0], head: [4, 2, 0],
      upperArmR: [-26, -6, 10], forearmR: [-38, 0, -8],
      upperArmL: [-24, 6, -8], forearmL: [-40, 0, 8],
      hipsY: -0.06, hipsFwd: 0.06, ease: 'outBack',
    }),
    F(1.1, { ease: 'inOut' }),
  ],
};

// wide horizontal sweep (dur 1.25, strike lands 0.62, wide arc)
export const CLIP_EATTACK2 = {
  loop: false,
  frames: [
    F(0.0, { // pull the blade back-right, torso winds up
      chest: [0, 18, 0], hips: [0, 10, 0], head: [0, -10, 0],
      upperArmR: [-30, -8, 42], forearmR: [-58, 0, -14],
      upperArmL: [-20, 8, -14], forearmL: [-45, 0, 8],
      hipsY: -0.02,
    }),
    F(0.22, { // deep wind, weight shifting back-right
      chest: [2, 26, 0], hips: [0, 16, 0], head: [0, -16, 0],
      upperArmR: [-38, -8, 52], forearmR: [-66, 0, -16],
      upperArmL: [-24, 8, -18], forearmL: [-50, 0, 8],
      thighR: [8, -3, 2],
      hipsY: -0.04, ease: 'outC',
    }),
    F(0.42, { // HOLD — long readable telegraph, blade trembling
      chest: [3, 28, 0], hips: [0, 17, 0], head: [0, -17, 0],
      upperArmR: [-40, -8, 54], forearmR: [-68, 0, -16],
      upperArmL: [-25, 8, -19], forearmL: [-51, 0, 8],
      hipsY: -0.045, ease: 'inOut',
    }),
    F(0.50, { // tremble + micro-sink (last warning)
      chest: [4, 27, 0], hips: [0, 16.5, 0], head: [0, -16, 0],
      upperArmR: [-38.5, -8, 53], forearmR: [-66, 0, -15],
      upperArmL: [-24, 8, -18], forearmL: [-50, 0, 8],
      hipsY: -0.05, ease: 'lin',
    }),
    F(0.62, { // SWEEP: torso whips left, arm rakes across at chest height
      chest: [8, -34, 0], hips: [0, -20, 0], head: [0, 22, 0],
      upperArmR: [-75, -6, -18], forearmR: [-18, 0, -8],
      upperArmL: [-14, 8, -8], forearmL: [-36, 0, 8],
      thighL: [-12, 3, -2], thighR: [10, -3, 2],
      hipsY: -0.06, hipsFwd: 0.18, ease: 'inC',
    }),
    F(0.74, { // overshoot across the body
      chest: [8, -42, 0], hips: [0, -24, 0], head: [0, 26, 0],
      upperArmR: [-92, -4, -30], forearmR: [-20, 0, -10],
      upperArmL: [-12, 8, -6], forearmL: [-32, 0, 8],
      hipsY: -0.07, hipsFwd: 0.20, ease: 'outQ',
    }),
    F(0.95, { // settle
      chest: [5, -18, 0], hips: [0, -9, 0], head: [0, 12, 0],
      upperArmR: [-30, -6, 14], forearmR: [-44, 0, -8],
      upperArmL: [-18, 8, -10], forearmL: [-42, 0, 8],
      hipsY: -0.03, hipsFwd: 0.06, ease: 'outBack',
    }),
    F(1.25, { ease: 'inOut' }),
  ],
};

// boss kneel (phase transition)
export const CLIP_BOSS_KNEEL = {
  loop: false,
  frames: [
    F(0.0, { // stagger hit
      chest: [-16, -6, 0], spine: [-10, -2, 0], head: [-18, -6, 0],
      upperArmR: [6, -8, 16], forearmR: [-30, 0, -12],
      upperArmL: [6, 8, -14], forearmL: [-30, 0, 12],
      hipsY: -0.12, hipsFwd: -0.08,
    }),
    F(0.45, { // collapse to the knees, sword arm propping
      chest: [16, 0, 0], spine: [10, 0, 0], head: [26, 0, 0],
      upperArmR: [-34, -10, 16], forearmR: [-28, 0, -10],
      upperArmL: [-30, 10, -14], forearmL: [-26, 0, 10],
      thighL: [-84, 3, -6], thighR: [-70, -4, 6],
      shinL: [100, 0, 0], shinR: [88, 0, 0],
      hipsY: -0.52, hipsFwd: 0.06, ease: 'inC',
    }),
    F(1.3, { // kneeling, breathing hard
      chest: [14, 2, 0], spine: [9, 0, 0], head: [24, 2, 0],
      upperArmR: [-30, -10, 14], forearmR: [-26, 0, -10],
      upperArmL: [-26, 10, -12], forearmL: [-24, 0, 10],
      thighL: [-84, 3, -6], thighR: [-70, -4, 6],
      shinL: [100, 0, 0], shinR: [88, 0, 0],
      hipsY: -0.52, ease: 'inOut',
    }),
    F(2.4, { hipsY: -0.52, ease: 'inOut' }),
  ],
};

// boss roar/rise (arms spread, chest bursts open)
export const CLIP_BOSS_ROAR = {
  loop: false,
  frames: [
    F(0.0, { // from kneel
      chest: [14, 0, 0], spine: [9, 0, 0], head: [24, 0, 0],
      upperArmR: [-30, -10, 14], forearmR: [-26, 0, -10],
      upperArmL: [-26, 10, -12], forearmL: [-24, 0, 10],
      thighL: [-84, 3, -6], thighR: [-70, -4, 6],
      shinL: [100, 0, 0], shinR: [88, 0, 0],
      hipsY: -0.52,
    }),
    F(0.5, { // BURST upward: back arches, arms fling out wide, head thrown back
      chest: [-16, 0, 0], spine: [-10, 0, 0], head: [-24, 0, 0],
      upperArmR: [-105, -8, 88], forearmR: [-14, 0, -6],
      upperArmL: [-100, 8, -86], forearmL: [-14, 0, 6],
      thighL: [-14, 3, -2], thighR: [-14, -3, 2],
      shinL: [22, 0, 0], shinR: [22, 0, 0],
      hipsY: -0.06, ease: 'inC',
    }),
    F(0.85, { // peak hold — screaming
      chest: [-18, 2, 0], spine: [-12, 0, 0], head: [-26, 2, 0],
      upperArmR: [-112, -8, 92], forearmR: [-16, 0, -6],
      upperArmL: [-106, 8, -90], forearmL: [-16, 0, 6],
      hipsY: -0.05, ease: 'lin',
    }),
    F(1.25, { // crash back down into guard
      chest: [6, 0, 0], spine: [3, 0, 0], head: [4, 0, 0],
      upperArmR: [-30, -8, 12], forearmR: [-46, 0, -8],
      upperArmL: [-26, 8, -10], forearmL: [-46, 0, 8],
      thighL: [-10, 3, -2], thighR: [-10, -3, 2],
      shinL: [18, 0, 0], shinR: [18, 0, 0],
      hipsY: -0.08, ease: 'outQ',
    }),
    F(1.6, { ease: 'inOut' }),
  ],
};

export const CLIP_STAGGER = {
  loop: false,
  frames: [
    F(0.0, { // knocked off balance, arms windmill out
      chest: [-16, -10, 0], spine: [-8, -4, 0], head: [-18, -10, 0],
      upperArmR: [8, -8, 24], forearmR: [-34, 0, -14],
      upperArmL: [6, 8, -22], forearmL: [-34, 0, 14],
      thighL: [6, 3, -2], thighR: [6, -3, 2],
      hipsY: -0.12, hipsFwd: -0.10,
    }),
    F(0.35, { // wobble to the other side
      chest: [-12, 8, 0], spine: [-6, 4, 0], head: [-14, 8, 0],
      upperArmR: [12, -8, 18], forearmR: [-30, 0, -12],
      upperArmL: [10, 8, -16], forearmL: [-30, 0, 12],
      hipsY: -0.10, hipsFwd: -0.06, ease: 'inOut',
    }),
    F(0.7, { // wobble back
      chest: [-16, -10, 0], spine: [-8, -4, 0], head: [-18, -10, 0],
      upperArmR: [8, -8, 24], forearmR: [-34, 0, -14],
      upperArmL: [6, 8, -22], forearmL: [-34, 0, 14],
      hipsY: -0.12, hipsFwd: -0.10, ease: 'inOut',
    }),
    F(1.05, { ease: 'outBack' }),
  ],
};

// =================================================================
// RIFLE EXECUTION CLIPS — the «خسته شو حاجی» moment
// =================================================================

// pulling the rifle around (dur 0.6): sword arm dips, gun appears at the hip
export const CLIP_DRAWGUN = {
  loop: false,
  frames: [
    F(0.0, {}),
    F(0.22, { // reach across to the back scabbard
      chest: [6, -16, 0], spine: [3, -8, 0], head: [0, 10, 0],
      upperArmR: [10, -14, -10], forearmR: [-96, 0, -18],
      upperArmL: [-24, 10, -6], forearmL: [-55, 0, 8],
      hipsY: -0.05, ease: 'outQ',
    }),
    F(0.45, { // rifle comes up to the chest
      chest: [2, -6, 0], spine: [1, -3, 0], head: [0, 4, 0],
      upperArmR: [-30, -10, 16], forearmR: [-84, 0, -16],
      upperArmL: [-40, 12, -12], forearmL: [-70, 0, 10],
      hipsY: -0.04, ease: 'outC',
    }),
    F(0.6, { ease: 'inOut' }),
  ],
};

// aiming hold (loop): rifle shouldered, head down the sights, slight sway
export const CLIP_AIM = {
  loop: true,
  frames: [
    F(0.0, { // shouldered aim — muzzle level with the target's head
      chest: [2, 8, 0], spine: [1, 4, 0], head: [-3, -6, 0],
      upperArmR: [-88, -8, 38], forearmR: [-38, 0, -14],
      upperArmL: [-72, 14, -30], forearmL: [-52, 0, 16],
      thighL: [-10, 4, -2], thighR: [10, -5, 2],
      hipsY: -0.05,
    }),
    F(0.9, { // breathing sway while tracked on target
      chest: [2.6, 9, 0], spine: [1.5, 4.4, 0], head: [-3.6, -6.6, 0],
      upperArmR: [-90, -8, 39], forearmR: [-40, 0, -14],
      upperArmL: [-74, 14, -31], forearmL: [-54, 0, 16],
      thighL: [-10, 4, -2], thighR: [10, -5, 2],
      hipsY: -0.056, ease: 'inOut',
    }),
    F(1.8, {
      chest: [2, 8, 0], spine: [1, 4, 0], head: [-3, -6, 0],
      upperArmR: [-88, -8, 38], forearmR: [-38, 0, -14],
      upperArmL: [-72, 14, -30], forearmL: [-52, 0, 16],
      thighL: [-10, 4, -2], thighR: [10, -5, 2],
      hipsY: -0.05, ease: 'inOut',
    }),
  ],
};

// the shot (dur 0.5): whole-body recoil kick
export const CLIP_SHOOT = {
  loop: false,
  frames: [
    F(0.0, { // settled aim (start from AIM pose)
      chest: [2, 8, 0], spine: [1, 4, 0], head: [-3, -6, 0],
      upperArmR: [-88, -8, 38], forearmR: [-38, 0, -14],
      upperArmL: [-72, 14, -30], forearmL: [-52, 0, 16],
      hipsY: -0.05,
    }),
    F(0.1, { // BANG — recoil punches through the shoulder
      chest: [-8, 6, 0], spine: [-5, 3, 0], head: [-10, -6, 0],
      upperArmR: [-74, -8, 46], forearmR: [-52, 0, -18],
      upperArmL: [-62, 14, -38], forearmL: [-64, 0, 18],
      hipsY: -0.08, hipsFwd: -0.06, ease: 'inC',
    }),
    F(0.28, { // settle back on target
      chest: [1, 8, 0], spine: [0.5, 4, 0], head: [-2, -6, 0],
      upperArmR: [-84, -8, 39], forearmR: [-40, 0, -15],
      upperArmL: [-70, 14, -31], forearmL: [-54, 0, 16],
      hipsY: -0.05, ease: 'outC',
    }),
    F(0.5, { ease: 'inOut' }),
  ],
};

// executed — headshot death (dur 0.9): snap back, crumple
export const CLIP_EXEC = {
  loop: false,
  frames: [
    F(0.0, { // impact: head snaps back, chest caves
      chest: [-16, 0, 0], spine: [-10, 0, 0], head: [-34, 0, 0],
      upperArmR: [8, -10, 26], forearmR: [-16, 0, -14],
      upperArmL: [6, 10, -24], forearmL: [-16, 0, 14],
      thighL: [-8, 3, -2], thighR: [4, -3, 2],
      shinL: [16, 0, 0], shinR: [22, 0, 0],
      hipsY: -0.06, hipsFwd: -0.08,
    }),
    F(0.3, { // knees buckle, weight drops
      chest: [-10, 0, 0], spine: [-6, 0, 0], head: [-30, 4, 0],
      upperArmR: [12, -8, 18], forearmR: [-8, 0, -10],
      upperArmL: [10, 8, -16], forearmL: [-8, 0, 10],
      thighL: [-20, 3, -2], thighR: [-8, -3, 2],
      shinL: [40, 0, 0], shinR: [34, 0, 0],
      hipsY: -0.22, hipsFwd: -0.12, ease: 'inC',
    }),
    F(0.9, { // limp on the ground
      chest: [-4, 0, 0], spine: [-2, 0, 0], head: [-24, 6, 0],
      upperArmR: [4, -4, 10], forearmR: [-6, 0, -6],
      upperArmL: [4, 4, -8], forearmL: [-6, 0, 6],
      thighL: [-6, 2, 0], thighR: [-2, -2, 0],
      shinL: [14, 0, 0], shinR: [20, 0, 0],
      hipsY: -0.30, ease: 'outQ',
    }),
  ],
};

// sit up in bed (dur 1.9): from lying flat to hunched sitting — director
// rotates the body upright in sync.
export const CLIP_SITUP = {
  loop: false,
  frames: [
    F(0.0, { // still — then the jolt
      head: [4, 10, 0], chest: [0, 0, 0], spine: [0, 0, 0],
      upperArmR: [4, -8, 12], forearmR: [-14, 0, -8],
      upperArmL: [4, 8, -12], forearmL: [-14, 0, 8],
      thighL: [2, 4, 0], thighR: [2, -4, 0],
      hipsY: 0,
    }),
    F(0.35, { // GASP — chest arches up hard, head snaps forward
      head: [-22, 6, 0], chest: [-18, 0, 0], spine: [-10, 0, 0],
      upperArmR: [-40, -12, 14], forearmR: [-60, 0, -10],
      upperArmL: [-36, 12, -12], forearmL: [-56, 0, 10],
      thighL: [-6, 4, 0], thighR: [-4, -4, 0],
      hipsY: 0.01, ease: 'inC',
    }),
    F(0.8, { // hunched, hands on the mattress, breathing hard
      head: [-6, 4, 0], chest: [22, 0, 0], spine: [14, 0, 0],
      upperArmR: [-46, -8, 22], forearmR: [-30, 0, -10],
      upperArmL: [-42, 8, -20], forearmL: [-28, 0, 10],
      thighL: [-30, 4, -4], thighR: [-26, -4, 4],
      shinL: [50, 0, 0], shinR: [46, 0, 0],
      hipsY: -0.10, ease: 'outC',
    }),
    F(1.4, { // trembling sit, head hangs
      head: [8, 6, 0], chest: [18, 0, 0], spine: [12, 0, 0],
      upperArmR: [-40, -8, 18], forearmR: [-26, 0, -8],
      upperArmL: [-36, 8, -16], forearmL: [-24, 0, 8],
      thighL: [-26, 4, -4], thighR: [-22, -4, 4],
      shinL: [44, 0, 0], shinR: [40, 0, 0],
      hipsY: -0.08, ease: 'inOut',
    }),
    F(1.9, { ease: 'inOut' }),
  ],
};

// ---------------------------------------------------------------- spear thrust
// dur 0.72 — a committed forward thrust: the hips load, then the whole body
// drives the spear through the target. Used by the wave-mode spear.
export const CLIP_THRUST = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.12, { // load: spear arm cocks back, torso coils right, weight back
      chest: [4, 20, 0], hips: [0, 10, 0], head: [0, -14, 0],
      upperArmR: [16, -8, 18], forearmR: [-96, 0, -12],
      upperArmL: [-38, 8, -8], forearmL: [-52, 0, 8],
      thighL: [-10, 4, -2], thighR: [4, -5, 2],
      hipsY: -0.05, hipsFwd: -0.05, ease: 'outQ',
    }),
    G(0.24, { // apex: fully wound, shoulder pulled behind the shield
      chest: [2, 31, 0], hips: [0, 16, 0], head: [0, -20, 0],
      upperArmR: [24, -8, 25], forearmR: [-112, 0, -14],
      upperArmL: [-30, 9, -10], forearmL: [-46, 0, 6],
      hipsY: -0.07, hipsFwd: -0.08, ease: 'inOut',
    }),
    G(0.34, { // IMPACT: arm spears forward, hips snap through
      chest: [4, -20, 0], hips: [0, -11, 0], head: [0, 12, 0],
      upperArmR: [-86, -4, 5], forearmR: [-8, 0, -4], handR: [0, 10, 0],
      upperArmL: [-14, 8, -12], forearmL: [-42, 0, 8],
      thighL: [-18, 4, -2], thighR: [8, -5, 2], shinL: [10, 0, 0],
      hipsY: -0.045, hipsFwd: 0.20, ease: 'inC',
    }),
    G(0.44, { // OVERSHOOT: shoulder rolls in, rear foot drags
      chest: [6, -26, 0], hips: [0, -15, 0], head: [0, 15, 0],
      upperArmR: [-94, -4, 1], forearmR: [-4, 0, -2],
      upperArmL: [-10, 8, -14], forearmL: [-38, 0, 8],
      thighL: [-20, 4, -2], thighR: [10, -5, 2],
      hipsY: -0.03, hipsFwd: 0.26, ease: 'outQ',
    }),
    G(0.58, { // settle back toward guard
      chest: [4, -12, 0], hips: [0, -6, 0],
      upperArmR: [-58, -6, 6], forearmR: [-30, 0, -6],
      upperArmL: [-18, 7, -8], forearmL: [-52, 0, 7],
      hipsY: -0.03, hipsFwd: 0.12, ease: 'outBack',
    }),
    G(0.72, { ease: 'inOut' }),
  ],
};

// ---------------------------------------------------------------- heavy cleave
// dur 1.08 — two-handed-feeling axe/mace arc: long overhead windup, brutal
// diagonal crash, heavy settle. Used by axe and mace finishers.
export const CLIP_CLEAVE = {
  loop: false,
  frames: [
    G(0.00, {}),
    G(0.14, { // load high-right, back foot planted
      chest: [-4, 24, 0], hips: [0, 12, 0], head: [-4, -16, 0],
      upperArmR: [-26, -6, 68], forearmR: [-44, 0, -10],
      upperArmL: [-44, 8, -8], forearmL: [-48, 0, 8],
      hipsY: -0.04, hipsFwd: -0.03, ease: 'outQ',
    }),
    G(0.34, { // apex: weapon high overhead, shoulders open
      chest: [-14, 33, 0], spine: [-7, 10, 0], head: [-10, -20, 0],
      upperArmR: [-150, -4, 48], forearmR: [-8, 0, -6],
      upperArmL: [-58, 10, -12], forearmL: [-28, 0, 8],
      thighL: [-6, 4, -2], thighR: [-8, -5, 2],
      hipsY: -0.02, hipsFwd: 0.02, ease: 'inOut',
    }),
    G(0.46, { // CRASH: diagonal cut down through the target
      chest: [20, -30, 0], spine: [10, -10, 0], head: [12, 18, 0],
      upperArmR: [-54, -4, -24], forearmR: [-8, 0, -4],
      upperArmL: [-8, 8, -12], forearmL: [-34, 0, 8],
      thighL: [-24, 4, -2], thighR: [-18, -5, 2],
      shinL: [30, 0, 0], shinR: [28, 0, 0],
      hipsY: -0.16, hipsFwd: 0.24, ease: 'inC',
    }),
    G(0.58, { // deepest follow-through, weapon low-left
      chest: [24, -38, 0], spine: [13, -12, 0], head: [14, 22, 0],
      upperArmR: [-34, -4, -40], forearmR: [-6, 0, -2],
      upperArmL: [-4, 8, -14], forearmL: [-30, 0, 8],
      thighL: [-26, 4, -2], thighR: [-20, -5, 2],
      shinL: [34, 0, 0], shinR: [32, 0, 0],
      hipsY: -0.18, hipsFwd: 0.28, ease: 'outQ',
    }),
    G(0.82, { // heavy settle, drag the weapon back up
      chest: [10, -16, 0], spine: [5, -5, 0],
      upperArmR: [-42, -6, -12], forearmR: [-30, 0, -8],
      upperArmL: [-16, 8, -8], forearmL: [-46, 0, 8],
      shinL: [16, 0, 0], shinR: [14, 0, 0],
      hipsY: -0.10, hipsFwd: 0.12, ease: 'outBack',
    }),
    G(1.08, { ease: 'inOut' }),
  ],
};

export const CLIPS = {
  idle: CLIP_IDLE,
  walk: CLIP_WALK,
  run: CLIP_RUN,
  attack1: CLIP_ATTACK1,
  attack2: CLIP_ATTACK2,
  attack3: CLIP_ATTACK3, // shield bash
  attack4: CLIP_ATTACK4,
  thrust: CLIP_THRUST,
  cleave: CLIP_CLEAVE,
  block: CLIP_BLOCK,
  blockHit: CLIP_BLOCKHIT,
  dodge: CLIP_DODGE,
  hit: CLIP_HIT,
  death: CLIP_DEATH,
  eAttack: CLIP_EATTACK,
  eAttack2: CLIP_EATTACK2,
  bossKneel: CLIP_BOSS_KNEEL,
  bossRoar: CLIP_BOSS_ROAR,
  lie: CLIP_LIE,
  strain: CLIP_STRAIN,
  breakFree: CLIP_BREAK,
  wakeup: CLIP_WAKEUP,
  stagger: CLIP_STAGGER,
  drawGun: CLIP_DRAWGUN,
  aim: CLIP_AIM,
  shoot: CLIP_SHOOT,
  exec: CLIP_EXEC,
  situp: CLIP_SITUP,
};

export function clipDuration(clip) {
  return clip.frames[clip.frames.length - 1].t;
}
