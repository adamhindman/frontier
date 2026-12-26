// How people move: the angle of each joint, by what they're doing and for how
// long. No Three.js. The skeleton is in peopleShapes.ts, and peopleModels.ts
// eases from one pose to the next.

// Left is +x, as they face +z.
export const JOINTS = ['hips', 'spine', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR', 'cape'] as const;
export type Joint = typeof JOINTS[number];
export const JOINT = Object.fromEntries(JOINTS.map((j, i) => [j, i])) as Record<Joint, number>;

export const THIGH = 0.44, SHIN = 0.46; // metres, hip to knee and knee to sole
export const STRIDE_SECONDS = 1.15;

export const ACTS = ['stand', 'walk', 'talk', 'sit', 'work'] as const;
// And two that need a horse, on its back and holding its rein from the ground,
// and one that needs a boat, pushing it along with a pole; and one for someone
// you've shot, down on the ground. The last three are the Commodore's, as he
// takes a medal from his table, pins it on you and salutes (pinning.ts).
export type Act = typeof ACTS[number] | 'ride' | 'lead' | 'pole' | 'hurt' | 'reach' | 'pin' | 'salute';
export const POLING = 1.25; // radians a forearm is raised, on average, while poling

// Radians about x, y and z for each joint, in the order of JOINTS. About x, a
// limb swings back for +, and the body leans forward. About z, + is out for a left arm.
export type Pose = Float32Array;
export const newPose = (): Pose => new Float32Array(JOINTS.length * 3);

export function poseOf(act: Act, t: number, out: Pose = newPose()): Pose {
  out.fill(0);
  const set = (j: Joint, x: number, y = 0, z = 0) => out.set([x, y, z], JOINT[j] * 3);
  const wave = (seconds: number, at = 0) => Math.sin((t / seconds + at) * Math.PI * 2);
  const breath = wave(3.8) * 0.012;

  // Standing: at ease, weight shifting slowly from one foot to the other.
  const shift = wave(9) * 0.025;
  set('hips', 0, 0, shift);
  set('spine', breath, 0, -shift * 1.4);
  set('head', -breath, wave(11, 0.2) * 0.18 + wave(5.3) * 0.05);
  set('thighL', 0, 0, 0.05 - shift); set('thighR', 0, 0, -0.05 - shift);
  set('armL', 0.04 + breath, 0, 0.13); set('foreL', -0.22);
  set('armR', 0.04 + breath, 0, -0.13); set('foreR', -0.22);
  set('cape', 0.03 + breath);

  if (act === 'walk') {
    const p = t / STRIDE_SECONDS * Math.PI * 2;
    const leg = (side: 'L' | 'R', at: number) => {
      set(`thigh${side}`, -Math.sin(at) * 0.42 - 0.06);
      set(`shin${side}`, 0.08 + 0.85 * Math.max(0, Math.cos(at)) ** 1.5); // bent while it comes forward
      set(`arm${side}`, Math.sin(at) * 0.42, 0, side === 'L' ? 0.1 : -0.1);
      set(`fore${side}`, -0.35 + Math.min(0, Math.sin(at)) * 0.25);
    };
    leg('L', p); leg('R', p + Math.PI);
    set('hips', 0, Math.sin(p) * 0.07, Math.cos(p) * 0.025);
    set('spine', 0.05, -Math.sin(p) * 0.13, -Math.cos(p) * 0.025);
    set('head', -0.03, Math.sin(p) * 0.06);
    set('cape', 0.16 + Math.abs(Math.sin(p)) * 0.07);
  } else if (act === 'talk') {
    // Making a point with one hand, then both.
    const both = Math.max(0, wave(7)) ** 0.5;
    set('armR', -0.55 + wave(1.7) * 0.14, 0, -0.2); set('foreR', -1.15 + wave(1.1) * 0.28, 0.2);
    set('armL', -0.5 * both + wave(1.9, 0.3) * 0.1 * both, 0, 0.16); set('foreL', -0.25 - 0.95 * both + wave(1.3) * 0.2 * both, -0.2);
    set('spine', 0.03 + breath, wave(6) * 0.08);
    set('head', wave(1.4) * 0.05 + 0.02, wave(4.1) * 0.12, wave(5.7) * 0.05);
  } else if (act === 'sit') {
    set('hips', -0.04);
    set('spine', 0.1 + breath);
    set('head', -0.04, wave(10) * 0.25);
    for (const [side, s] of [['L', 1], ['R', -1]] as const) {
      set(`thigh${side}`, -1.45, 0, s * 0.12);
      set(`shin${side}`, 1.49);
      set(`arm${side}`, -0.42, 0, s * 0.12);
      set(`fore${side}`, -0.75, -s * 0.15);
    }
  } else if (act === 'hurt') {
    // Sitting on the ground, legs out, leaning back on one hand and holding their side with the other.
    set('hips', -0.25);
    set('spine', -0.1 + breath * 3, 0.15, 0.05);
    set('head', 0.35, -0.2);
    set('thighL', -1.35, 0, 0.18); set('shinL', 0.35);
    set('thighR', -1.4, 0, -0.1); set('shinR', 0.1);
    set('armL', 0.7, 0, 0.35); set('foreL', -0.1);
    set('armR', -0.35, 0, -0.1); set('foreR', -1.7, 0.6);
    set('cape', 0);
  } else if (act === 'work') {
    // Bent over something at waist height, one hand holding and the other going.
    set('spine', 0.3 + wave(1.2) * 0.03);
    set('head', 0.28, wave(8) * 0.05);
    set('armL', -0.75, 0, 0.1); set('foreL', -0.95, -0.35);
    set('armR', -0.75 + wave(1.2) * 0.22, 0, -0.12); set('foreR', -1.0 + wave(1.2, 0.2) * 0.35, 0.3);
    set('cape', 0.02);
  } else if (act === 'reach') {
    set('spine', 0.32 + breath);
    set('head', 0.3);
    set('armR', -0.8, 0, -0.05); set('foreR', -0.3);
  } else if (act === 'pin') {
    // Both hands up before them, busy with a clasp.
    set('spine', 0.06 + breath);
    set('head', 0.22, wave(2.3) * 0.04);
    set('armL', -0.68, -0.4, -0.3); set('foreL', -1.4 + wave(0.9) * 0.05);
    set('armR', -0.7 + wave(0.7) * 0.03, 0.4, 0.3); set('foreR', -1.45 + wave(0.8, 0.3) * 0.05);
  } else if (act === 'salute') {
    set('spine', -0.05 + breath);
    set('head', -0.04);
    set('armR', -0.25, 0, -1.3); set('foreR', 0, 0, -2.6);
    set('armL', 0, 0, 0.06); set('foreL', -0.05);
  } else if (act === 'ride') {
    set('hips', 0);
    set('spine', 0.05 + breath);
    set('head', -0.02, wave(9) * 0.2);
    for (const [side, s] of [['L', 1], ['R', -1]] as const) {
      set(`thigh${side}`, -0.85, 0, s * 0.5);
      set(`shin${side}`, 0.9, 0, -s * 0.35);
      set(`arm${side}`, -0.5, 0, s * 0.1);
      set(`fore${side}`, -0.95, -s * 0.3);
    }
    set('cape', 0.25 + wave(1.1) * 0.05);
  } else if (act === 'lead') {
    set('spine', -0.04 + breath);
    set('armR', -1.15 + wave(2.3) * 0.05, 0, -0.05); set('foreR', -0.35);
    set('armL', -0.45, 0, 0.2); set('foreL', -1.0, -0.4);
  } else if (act === 'pole') {
    // Reaching forward to plant it, then leaning back along it. The forearm's
    // whole angle changes little, so the pole it holds stays near upright.
    const push = wave(3.4), lean = 0.1 + push * 0.07, arm = -0.85 + push * 0.4;
    set('spine', lean, -0.12);
    set('head', -0.08, wave(10) * 0.15);
    set('armR', arm, 0, -0.3); set('foreR', -POLING + push * 0.2 - lean - arm);
    set('armL', arm - 0.15, 0, -0.05); set('foreL', -0.55 + push * 0.15, -0.9);
    set('thighL', -0.16, 0, 0.08); set('shinL', 0.1); set('thighR', 0.12, 0, -0.08); set('shinR', 0.08);
    set('cape', 0.08);
  }
  return out;
}

// How far the hips sink, in metres, for the lower foot to rest on the ground.
// It also brings them down onto a seat, when sitting.
export function sink(pose: Pose): number {
  const reach = (thigh: Joint, shin: Joint) => {
    const a = pose[JOINT[thigh] * 3], b = a + pose[JOINT[shin] * 3];
    return THIGH * Math.cos(a) + SHIN * Math.cos(b);
  };
  return THIGH + SHIN - Math.max(reach('thighL', 'shinL'), reach('thighR', 'shinR'));
}
