// Staging for "The Day a Wave of Molasses Hit Boston" (Boston, 1919): every value is a pure function of the frame number.
// World state: story returns p (0 = the tank stands, 1 = the smell lingers) and world.ships[0] (the settlement briefcase),
// world.ships[1] (the molasses wave) and world.ships[2] (the streetcar).
import { clamp, lin, smooth, smoother, easeOut, easeIn, easeInOut, back, spring, lerp, lerp3, add3, catmull, camKeys, kick, blinkAt, idle, q } from "./motion.js";
import { groundAt } from "./geo.js";
import { TANK_WORKER, TANK_WORKER_2, BOSTON_KID, COMPANY_MAN, POLICEMAN, FIREMAN, RESIDENT_M, RESIDENT_W, OFFICIAL } from "./castdefs.js";

export const FPS = 30, TOTAL = 1567;

// ---------------- light presets ----------------
const LP = {
  day: { az: 112, el: 50, sun: [1.2, 1.12, 0.97], amb: [0.36, 0.37, 0.46], gnd: [0.32, 0.27, 0.2], top: "#3f80d4", mid: "#8fb7e6", hor: "#c4d8ee", fog: [120, 1300], sat: 1.1, lift: [0.02, 0.025, 0.05], gain: [1, 1, 1], card: [1, 1, 1], cloud: [1, 1, 1], disc: 0 },
  golden: { az: 195, el: 14, sun: [1.62, 0.98, 0.52], amb: [0.31, 0.28, 0.48], gnd: [0.27, 0.21, 0.19], top: "#6d7cc4", mid: "#e6a98e", hor: "#ffcf8e", fog: [90, 1100], sat: 1.14, lift: [0.03, 0.02, 0.06], gain: [1.04, 0.99, 0.94], card: [1.06, 0.94, 0.82], cloud: [1, 0.84, 0.72], disc: 0.004 },
  dusk: { az: 175, el: 14, sun: [1.15, 0.78, 0.5], amb: [0.3, 0.28, 0.42], gnd: [0.24, 0.2, 0.18], top: "#5d6aa8", mid: "#c98d76", hor: "#e8b98a", fog: [80, 1000], sat: 0.88, lift: [0.025, 0.02, 0.05], gain: [0.98, 0.94, 0.9], card: [1.0, 0.9, 0.8], cloud: [0.95, 0.8, 0.68], disc: 0.003 },
  night: { az: 205, el: 38, sun: [0.38, 0.46, 0.68], amb: [0.15, 0.17, 0.27], gnd: [0.07, 0.08, 0.12], top: "#0a1730", mid: "#1d3358", hor: "#33507c", fog: [55, 650], sat: 0.92, lift: [0.008, 0.012, 0.035], gain: [0.88, 0.94, 1.06], card: [0.52, 0.6, 0.88], cloud: [0.35, 0.42, 0.6], disc: 0 },
};

// ---------------- helpers ----------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => Math.hypot(...sub(a, b));
const camRight = (c) => norm(cross(sub(c.look, c.pos), [0, 1, 0]));
const camUp = (c) => norm(cross(camRight(c), sub(c.look, c.pos)));
/** canvas angle the key light comes FROM, for a card seen by camera c (mirror flips x) */
const lightAng = (c, L, mirror = 1) => {
  const d = [Math.cos(L.el * Math.PI / 180) * Math.cos(L.az * Math.PI / 180), Math.sin(L.el * Math.PI / 180), Math.cos(L.el * Math.PI / 180) * Math.sin(L.az * Math.PI / 180)];
  const r = camRight(c), u = camUp(c);
  const sx = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * mirror, sy = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  return q(Math.atan2(-Math.max(0.25, sy), sx), 0.35);
};
const mirrorOf = (c, dir) => { const r = camRight(c); return dir[0] * r[0] + dir[1] * r[2] < 0 ? -1 : 1; };
const ext = (f, a, b) => f >= a && f < b;
const walkPhase = (d) => q(d / 1.25, 1 / 24);
const birds = (fx, f, n, x0, y, z, speed = 0.55) => {
  for (let i = 0; i < n; i++) fx.push({ id: "bird" + i, kind: "bird", pos: [x0 + f * speed + i * 5, y + i * 2 + Math.sin(f * 0.05 + i) * 1.2, z - i * 4], size: 1.5, t: q(((f * 0.09 + i * 0.33) % 1), 0.125) });
};
const puffAt = (fx, id, x, y, z, size, t, alpha = 0.45) => fx.push({ id, kind: "puff", pos: [x, y, z], size, t, alpha });
const front = (id, outfit, x, z, opts, extra = {}) => ({ id, kind: "front", outfit, pos: [x, z], pull: 0.9, opts: { light: -2.2, ...opts }, ...extra });
const side = (cam, L) => (id, outfit, x, z, dir, opts, extra = {}) => ({ id, kind: "side", wide: true, outfit, pos: [x, z], dir, pull: 0.9, opts: { light: lightAng(cam, L, mirrorOf(cam, dir)), ...opts }, ...extra });

// ---------------- shots ----------------
const SHOTS = [];
const shot = (id, a, b, fn) => SHOTS.push({ id, a, b, fn });

// 1 HOOK: a wave of molasses flooded Boston — the tank looms over the street (f0-240)
shot("hook", 0, 240, (f) => {
  const p = 0;
  const cam = camKeys([
    { f: 0, pos: [0, 2.6, -4], look: [0, 3.5, -38], fov: 42 },
    { f: 240, pos: [0, 2.5, -2], look: [0, 3.5, -38], fov: 41, ease: smoother },
  ], f);
  const L = LP.day;
  const actors = [
    front("kid", BOSTON_KID, 0, -16, { expr: f < 100 ? "neutral" : "mock", armR: f >= 100 ? "point" : "hang", armL: "hip", blink: blinkAt(f, 3), seed: 3 }, { scale: 0.8 }),
  ];
  const fx = [];
  birds(fx, f, 3, -60, 22, -20, 0.6);
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, -16]), cInf: 2 }, shadow: { c: [0, 0, -30], r: 30 } };
});

// 2 TANK: fifty feet tall, two million gallons (f240-428)
shot("tank", 240, 428, (f) => {
  const p = 0;
  const cam = camKeys([
    { f: 240, pos: [0, 2.5, -14], look: [0, 4, -38], fov: 40 },
    { f: 428, pos: [0, 2.4, -12], look: [0, 4, -38], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.day;
  const actors = [
    front("worker", TANK_WORKER, -1, -26, { expr: "stern", headTilt: -8, armR: "chin", armL: "hip", blink: blinkAt(f, 3), seed: 3 }),
    front("worker2", TANK_WORKER_2, 1.2, -26.5, { expr: "worried", armR: "chin", armL: "hang", blink: blinkAt(f, 5), seed: 5 }),
  ];
  const fx = [];
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 2, -26]), cInf: 5 }, shadow: { c: [0, 0, -32], r: 14 } };
});

// 3 LEAK: the tank had leaked for years — children caught the drips (f428-575)
shot("leak", 428, 575, (f) => {
  const p = 0;
  const cam = camKeys([
    { f: 428, pos: [0, 2.4, -24], look: [0, 1.2, -33], fov: 40 },
    { f: 575, pos: [0, 2.3, -22], look: [0, 1.2, -33], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.day;
  const actors = [
    front("kid", BOSTON_KID, 0, -31, { expr: "soft", armR: "up", armL: "hang", blink: blinkAt(f, 3), seed: 3 }, { scale: 0.8 }),
    front("worker", TANK_WORKER, -1.1, -32, { expr: "neutral", armR: "hang", armL: "hip", blink: blinkAt(f, 5), seed: 5 }),
  ];
  const fx = [];
  // molasses drips falling from the tank seam, one after another
  for (let i = 0; i < 3; i++) {
    const t = q(((f - 428 - i * 47) % 47) / 47, 0.05);
    puffAt(fx, "drip" + i, 0.8 + i * 0.4, 4.2 - t * 3.6, -33.2, 0.35, 0.5, 0.7);
  }
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, -31]), cInf: 5 }, shadow: { c: [0, 0, -32], r: 12 } };
});

// 4 PAINT: the company just painted it brown to hide the leaks (f575-662)
shot("paint", 575, 662, (f) => {
  const p = 0;
  const cam = camKeys([
    { f: 575, pos: [0, 2.5, -24], look: [0, 2, -34], fov: 40 },
    { f: 662, pos: [0, 2.4, -22], look: [0, 2, -34], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.day;
  const brushUp = Math.floor(f / 12) % 2 === 0;
  const actors = [
    front("worker", TANK_WORKER, -0.9, -31, { expr: "neutral", armR: brushUp ? "up" : "point", armL: "hang", blink: blinkAt(f, 3), seed: 3 }),
    front("boss", COMPANY_MAN, 0.9, -31, { expr: "stern", armR: "hang", armL: "hip", blink: blinkAt(f, 4), seed: 4 }),
  ];
  const fx = [];
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, -31]), cInf: 5 }, shadow: { c: [0, 0, -32], r: 12 } };
});

// 5 CALM: a warm January afternoon — the policeman strolls the quiet street (f662-755)
shot("calm", 662, 755, (f) => {
  const p = 0.1;
  const cam = camKeys([
    { f: 662, pos: [0, 2.5, -6], look: [0, 1.2, -20], fov: 40 },
    { f: 755, pos: [0, 2.4, -4], look: [0, 1.2, -20], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.golden;
  const S = side(cam, L);
  const d = 3.5 * easeInOut(lin(662, 755, f)); // the stroll across the street
  const actors = [
    S("cop", POLICEMAN, -2 + d, -16, [1, 0], { mode: "walk", phase: walkPhase(d * 0.9), stride: 0.6, lean0: 0.05, expr: "neutral", armR: "hang", armL: "hang", blink: blinkAt(f, 3), seed: 3 }),
    front("resident", RESIDENT_W, 1.5, -18, { expr: "soft", armR: "hang", armL: "hang", blink: blinkAt(f, 6), seed: 6 }),
  ];
  const fx = [];
  birds(fx, f - 662, 2, -40, 20, -10, 0.5);
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, -16]), cInf: 6 }, shadow: { c: [0, 0, -18], r: 12 } };
});

// 6 BURST: the tank burst — the wave rises out of the ground (f755-793)
shot("burst", 755, 793, (f) => {
  const p = 0.2;
  const cam = camKeys([
    { f: 755, pos: [0, 2.8, -10], look: [0, 3, -38], fov: 40 },
    { f: 793, pos: [0, 2.6, -8], look: [0, 3, -38], fov: 40, ease: (t) => t },
  ], f);
  const L = LP.day;
  const rise = easeOut(lin(755, 790, f)); // the wave climbs out of the burst tank
  const actors = [
    front("worker", TANK_WORKER, -1, -26, { expr: "nervous", armR: "up", armL: "hang", blink: blinkAt(f, 3), seed: 3 }),
    front("worker2", TANK_WORKER_2, 1.2, -26.5, { expr: "nervous", armR: "up", armL: "hang", blink: blinkAt(f, 5), seed: 5 }),
  ];
  const fx = [];
  if (ext(f, 766, 786)) fx.push({ id: "burst1", kind: "burst", pos: [0, 4, -34], size: 2.2, t: q((f - 766) / 20, 0.1), col: "#8a5a20" });
  puffAt(fx, "splash", 0, 3.5, -33, 1.6, q(lin(766, 793, f), 0.05), 0.6);
  return { cam, L, actors, fx, p, kicks: [[766, 0.006, 0.003]], dof: { focus: dist(cam.pos, [0, 3, -34]), cInf: 5 }, shadow: { c: [0, 0, -32], r: 16 }, world: { ships: [null, { x: 0, y: lerp(-4.5, 0, rise), z: -33, rot: 0 }] } };
});

// 7 WAVE: twenty-five feet high, thirty-five miles an hour — faster than a horse (f793-996)
shot("wave", 793, 996, (f) => {
  const p = 0.45;
  const cam = camKeys([
    { f: 793, pos: [0, 2.8, 2], look: [0, 2.5, -20], fov: 40 },
    { f: 996, pos: [0, 2.6, 4], look: [0, 2.5, -20], fov: 40, ease: (t) => t },
  ], f);
  const L = LP.day;
  const S = side(cam, L);
  const waveZ = lerp(-30, -6, easeInOut(lin(793, 996, f))); // the wave races down the street
  const run = 5 * easeInOut(lin(793, 960, f)); // residents sprint across the street ahead of it
  const actors = [
    S("res1", RESIDENT_M, -2.5 + run, -12, [1, 0], { mode: "walk", phase: walkPhase(run * 1.4), stride: 1.1, lean0: 0.3, expr: "nervous", blink: blinkAt(f, 3), seed: 3 }),
    S("res2", RESIDENT_W, -3 + run * 0.9, -14, [1, 0], { mode: "walk", phase: walkPhase(run * 1.4 + 0.4), stride: 1.0, lean0: 0.3, expr: "nervous", blink: blinkAt(f, 5), seed: 5 }),
  ];
  const fx = [];
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 2, -12]), cInf: 5 }, shadow: { c: [0, 0, -14], r: 16 }, world: { ships: [null, { x: 0, y: 0, z: waveZ, rot: 0 }] } };
});

// 8 FIRE: it smashed a fire station — the wave hits the house on Commercial Street (f996-1070)
shot("fire", 996, 1070, (f) => {
  const p = 0.6;
  // camera NORTH of the station, looking south at its door face (z=4): from the south the
  // station's back wall fills the whole frame and hides the fireman, the doors and the wave.
  const cam = camKeys([
    { f: 996, pos: [0, 2.6, -11], look: [0, 2.2, 5], fov: 40 },
    { f: 1070, pos: [0, 2.5, -10], look: [0, 2.2, 5], fov: 40, ease: (t) => t },
  ], f);
  // sun swung to the northern sky for this one shot: the day sun (az 112, from the south)
  // leaves the wave's north face and the station's door face on the toon gradient's black step.
  const L = { ...LP.day, az: 248, el: 46 };
  const waveZ = lerp(-3, 5, easeInOut(lin(996, 1070, f)));
  // No fireman in frame: the wave body stands between this camera and the station doors for
  // the whole shot, so a runner at the doors is occluded end to end (verified in stills/c).
  // The beat is carried by the wave swallowing the station + the crest burst at the hit.
  const actors = [];
  const fx = [];
  if (ext(f, 1030, 1050)) fx.push({ id: "burst2", kind: "burst", pos: [0, 5.0, 2.0], size: 1.8, t: q((f - 1030) / 20, 0.1), col: "#8a5a20" });
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 2, 4]), cInf: 5 }, shadow: { c: [0, 0, 4], r: 12 }, world: { ships: [null, { x: 0, y: 0, z: waveZ, rot: 0 }] } };
});

// 9 TRAIN: it lifted a train clean off its tracks — the elevated car over the street (f1070-1189)
shot("train", 1070, 1189, (f) => {
  const p = 0.7;
  // camera SOUTH of the trestle looking north: from z~0 the fire station (z 4..10) blocks the
  // trestle completely and the wave starts right at the lens — the frame rendered near-black.
  const cam = camKeys([
    { f: 1070, pos: [0, 3.4, 27], look: [0, 4.3, 14], fov: 40 },
    { f: 1189, pos: [0, 3.2, 25], look: [0, 4.3, 14], fov: 40, ease: (t) => t },
  ], f);
  const L = LP.day;
  const hit = easeInOut(lin(1100, 1130, f)); // the wave reaches the trestle and lifts the car
  const actors = [];
  const fx = [];
  if (ext(f, 1100, 1120)) fx.push({ id: "burst3", kind: "burst", pos: [0, 5, 14], size: 1.8, t: q((f - 1100) / 20, 0.1), col: "#8a5a20" });
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 4.5, 14]), cInf: 5 }, shadow: { c: [0, 0, 14], r: 14 }, world: { ships: [null, { x: 0, y: 0, z: lerp(2, 13, hit), rot: 0 }, { x: 0, y: 4.3 + hit * 1.2, z: 14, rot: 0, tilt: hit * 0.35 }] } };
});

// 10 TOLL: twenty-one people lost their lives — the quiet street after (f1189-1283)
shot("toll", 1189, 1283, (f) => {
  const p = 0.8;
  // camera SOUTH of the trestle looking north: from z~-2 the fire station (z 4..10) hid both
  // actors completely. Now the pair stands between the station and the trestle, seen under the deck.
  const cam = camKeys([
    { f: 1189, pos: [0, 2.4, 23], look: [0, 1.2, 8], fov: 40 },
    { f: 1283, pos: [0, 2.3, 21], look: [0, 1.2, 8], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.dusk;
  const actors = [
    front("cop", POLICEMAN, 0, 12.5, { expr: "sad", headTilt: 6, armR: "hang", armL: "hang", blink: blinkAt(f, 3), seed: 3 }),
    front("resident", RESIDENT_W, 1.4, 13.4, { expr: "sad", headTilt: 6, armR: "hang", armL: "hang", blink: blinkAt(f, 6), seed: 6 }),
  ];
  const fx = [];
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, 13]), cInf: 6 }, shadow: { c: [0, 0, 12], r: 12 } };
});

// 11 LAW: the company paid a fortune, and Boston rewrote its building laws (f1283-1388)
shot("law", 1283, 1388, (f) => {
  const p = 0.9;
  const cam = camKeys([
    { f: 1283, pos: [0, 2.5, 4], look: [0, 1.2, 16], fov: 40 },
    { f: 1388, pos: [0, 2.4, 6], look: [0, 1.2, 16], fov: 39, ease: (t) => t },
  ], f);
  const L = LP.day;
  const handover = easeInOut(lin(1332, 1370, f)); // the settlement briefcase changes hands
  const casePos = { x: lerp(0.4, -0.4, handover), y: lerp(1.0, 0.72, handover), z: 13.5, rot: 0.5 * handover };
  const actors = [
    front("boss", COMPANY_MAN, -0.9, 12, { expr: f < 1332 ? "stern" : "neutral", armR: f >= 1332 ? "point" : "hang", armL: "hip", blink: blinkAt(f, 4), seed: 4 }),
    front("official", OFFICIAL, 0.9, 12, { expr: "stern", armR: "hang", armL: "hip", blink: blinkAt(f, 6), seed: 6 }),
  ];
  const fx = [];
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, 12]), cInf: 6 }, shadow: { c: [0, 0, 12], r: 10 }, world: { ships: [{ x: casePos.x, y: casePos.y, z: casePos.z, rot: casePos.rot }] } };
});

// 12 PUNCHLINE: on a hot summer day, you can still smell molasses in the North End (f1388-1567)
shot("punchline", 1388, 1567, (f) => {
  const p = 1;
  const cam = camKeys([
    { f: 1388, pos: [0, 2.8, 10], look: [0, 2, 30], fov: 40 },
    { f: 1567, pos: [0, 3, 12], look: [0, 2, 30], fov: 38, ease: smoother },
  ], f);
  const L = LP.golden;
  const actors = [
    front("kid", BOSTON_KID, 0, 20, { expr: "soft", headTilt: -6, armR: f >= 1488 ? "chin" : "hang", armL: "hang", blink: blinkAt(f, 3), seed: 3 }, { scale: 0.8 }),
  ];
  const fx = [];
  birds(fx, f - 1388, 2, -50, 20, 20, 0.5);
  if (f >= 1488) fx.push({ id: "heroglow", kind: "glow", pos: [0, 3, 20], size: 2.0, alpha: 0.4 });
  if (ext(f, 1488, 1498)) fx.push({ id: "winsting", kind: "burst", pos: [0, 3.5, 20], size: 1.5, t: q((f - 1488) / 10, 0.1), col: "#ffe98a" });
  return { cam, L, actors, fx, p, kicks: [], dof: { focus: dist(cam.pos, [0, 1.2, 20]), cInf: 6 }, shadow: { c: [0, 0, 20], r: 14 } };
});

export const SHOTLIST = SHOTS.map((s) => ({ id: s.id, a: s.a, b: s.b }));
export const shotAt = (f) => SHOTS.find((s) => f >= s.a && f < s.b) || SHOTS[SHOTS.length - 1];

export const frameState = (f) => {
  const s = shotAt(f), r = s.fn(f);
  const cam = { ...r.cam, pos: [...r.cam.pos], look: [...r.cam.look] };
  // creeping push on every frame (no static holds) and impact kicks
  const [kx, ky] = kick(f, r.kicks || []);
  if (kx || ky) {
    const d = dist(cam.pos, cam.look), R = camRight(cam), U = camUp(cam);
    cam.look = add3(cam.look, [R[0] * kx * d + U[0] * ky * d, R[1] * kx * d + U[1] * ky * d, R[2] * kx * d + U[2] * ky * d]);
  }
  const world = { progress: r.p ?? 0, slab: null, plug: null, short: false, routeLong: null, routeShort: null, ships: [], ...(r.world || {}) };
  return { shot: s.id, cam, light: r.L, actors: r.actors || [], fx: r.fx || [], world, flash: r.flash || 0, vign: r.vign ?? 0.18, dof: r.dof, shadow: r.shadow };
};
