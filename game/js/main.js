// main.js — Mata Api, Penjaga Krakatau: the day of watching, flown in three
// sorties. Owns the renderer, the camera, the input, the mission state
// machine, the eruption clock and the dev hooks the screenshots are staged
// through. world.js builds the place, aircraft.js the aeroplane, flight.js
// the physics, hud.js the instruments, audio.js the sounds.

const canvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hctx = hudCanvas.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // filmic roll-off, like a camera
renderer.toneMappingExposure = 1.07;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, 1, 0.5, 30000);
const world = buildWorld(scene);
const plane = buildAircraft();
scene.add(plane.group);
const F = createFlight();

const SORTIES = [
  { name: 'VENT SURVEY', short: 'THE VENT', eruption0: 26, rate: 0.16 },
  { name: 'SENSOR DROP', short: 'THE LAKE', eruption0: 47, rate: 0.21 },
  { name: 'EVACUATION', short: 'THE CREW', eruption0: 64, rate: 0.27 },
];

const G = {
  mode: 'menu',           // menu | fly | debrief
  campaign: false,
  sortie: 0, phase: '', phaseT: 0,
  eruption: 0, scores: [null, null, null],
  banner: null, hint: '', guidance: true,
  camMode: 0,             // 0 chase · 1 survey pod · 2 far
  paused: false, time: 0,
  hold: 0, photoDone: false,
  pkg: null, crew: false, boardT: 0,
  verdict: null, alarmT: 0, sprayT: 0, wakeT: 0, fuelWarned: false,
};

const keys = {};
let audioArmed = false;
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ControlLeft'].includes(e.code)) e.preventDefault();
  if (!audioArmed) { AudioSys.ensure(); audioArmed = true; }
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Enter') onEnter();
  if (e.code === 'Digit1') startSortie(0, false);
  if (e.code === 'Digit2') startSortie(1, false);
  if (e.code === 'Digit3') startSortie(2, false);
  if (e.code === 'KeyM') toMenu();
  if (e.code === 'KeyP' && G.mode === 'fly') G.paused = !G.paused;
  if (e.code === 'KeyR' && G.mode !== 'menu') startSortie(G.sortie, G.campaign);
  if (e.code === 'KeyC') G.camMode = (G.camMode + 1) % 3;
  if (e.code === 'KeyG') G.guidance = !G.guidance;
  if (e.code === 'Space' && G.mode === 'fly' && G.sortie === 1) releasePackage();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('pointerdown', () => { if (!audioArmed) { AudioSys.ensure(); audioArmed = true; } });

// --- touch controls (phones and tablets): hold-to-fly buttons that feed the
// same input the keyboard does; a plain tap starts the day / moves on.
const touch = { pitch: 0, bank: 0, thr: 0 };
const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
if (isTouch) document.getElementById('touch').classList.add('on');
function bindHold(id, set) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (e) => { e.preventDefault(); set(1); };
  const off = (e) => { e.preventDefault(); set(0); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}
bindHold('tBankL', (v) => { touch.bank = v ? -1 : (touch.bank < 0 ? 0 : touch.bank); });
bindHold('tBankR', (v) => { touch.bank = v ? 1 : (touch.bank > 0 ? 0 : touch.bank); });
bindHold('tPitchU', (v) => { touch.pitch = v ? 1 : (touch.pitch > 0 ? 0 : touch.pitch); });
bindHold('tPitchD', (v) => { touch.pitch = v ? -1 : (touch.pitch < 0 ? 0 : touch.pitch); });
bindHold('tThrU', (v) => { touch.thr = v ? 1 : (touch.thr > 0 ? 0 : touch.thr); });
bindHold('tThrD', (v) => { touch.thr = v ? -1 : (touch.thr < 0 ? 0 : touch.thr); });
document.getElementById('tDrop')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (G.mode === 'fly' && G.sortie === 1) releasePackage();
});
document.getElementById('tCam')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); G.camMode = (G.camMode + 1) % 3;
});
document.getElementById('tPause')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); if (G.mode === 'fly') G.paused = !G.paused;
});
hudCanvas.addEventListener('pointerdown', () => {
  if (G.mode === 'menu') startSortie(0, true);
  else if (G.mode === 'debrief') onEnter();
});

function banner(text, sub, secs) {
  G.banner = { text, sub: sub || '', until: G.time + (secs || 3.4) };
}
function inputNow() {
  const cl = (v) => Math.max(-1, Math.min(1, v));
  return {
    pitch: cl((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + touch.pitch),
    bank: cl((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touch.bank),
    thr: cl((keys.ShiftLeft || keys.ShiftRight ? 1 : 0) - (keys.ControlLeft || keys.ControlRight ? 1 : 0) + touch.thr),
  };
}
function headingTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }

function startSortie(i, campaign) {
  G.sortie = i; G.campaign = campaign; G.mode = 'fly'; G.paused = false;
  G.verdict = null; G.hold = 0; G.photoDone = false; G.pkg = null;
  G.crew = false; G.boardT = 0; G.fuelWarned = false; G.phaseT = 0;
  world.setCrewVisible(true);
  const prev = campaign && i > 0 ? G.eruption : 0;
  G.eruption = Math.max(SORTIES[i].eruption0, prev);
  F.hull = campaign && i > 0 ? F.hull : 100;
  F.fuel = campaign && i > 0 ? Math.min(100, F.fuel + 20) : 100;
  F.weight = 1;
  if (i === 0) {
    const p = new THREE.Vector3(1500, 700, 2650);
    F.reset(p, headingTo(p, WORLD.vent), 47);
    G.phase = 'Frame the vent in the survey frame';
    banner('SORTIE 1 — VENT SURVEY', 'CENTRE THE VENT · 520–1,280 M · WINGS LEVEL · HOLD 1.5 S');
  } else if (i === 1) {
    const p = new THREE.Vector3(1750, 520, -1650);
    F.reset(p, headingTo(p, WORLD.lake), 45);
    G.phase = 'Run at the crater lake, low and slow';
    banner('SORTIE 2 — SENSOR DROP', 'SPACE DROPS THE PACKAGE · THE LAKE RING IS THE TARGET');
  } else {
    F.reset(new THREE.Vector3(WORLD.homeDock.x + 60, FLOAT_DROP, WORLD.homeDock.z + 40), 2.4, 0);
    F.airborne = false; F.onWater = true; F.stopped = true;
    G.phase = 'Fly to the shore post, land inside the ring';
    banner('SORTIE 3 — EVACUATION', 'THE CREW IS WAITING AT THE SHORE POST');
  }
  snapCamera();
}
function toMenu() { G.mode = 'menu'; G.verdict = null; }
function onEnter() {
  if (G.mode === 'menu') startSortie(0, true);
  else if (G.mode === 'debrief') {
    if (G.campaign && G.sortie < 2) startSortie(G.sortie + 1, true);
    else toMenu();
  }
}

function endSortie(title, lines, score) {
  G.scores[G.sortie] = score;
  G.mode = 'debrief';
  const foot = G.campaign && G.sortie < 2 ? 'ENTER — NEXT SORTIE · R — FLY IT AGAIN'
    : 'ENTER — BACK TO THE WATCH · R — FLY IT AGAIN';
  G.verdict = { title, lines, foot };
  if (score >= 55) AudioSys.good(); else AudioSys.bad();
}
function failSortie(why) {
  endSortie('THE MOUNTAIN WINS', [why, `Eruption reached ${Math.round(G.eruption)}% · hull ${Math.round(F.hull)}%`], 0);
}

// --- sortie 2 package
const pkgMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1),
  new THREE.MeshLambertMaterial({ color: 0xffc44d }));
pkgMesh.visible = false;
scene.add(pkgMesh);
function releasePackage() {
  if (G.pkg) return;
  const vel = new THREE.Vector3(
    Math.sin(F.hdg) * Math.cos(F.pitch), Math.sin(F.pitch), Math.cos(F.hdg) * Math.cos(F.pitch)
  ).multiplyScalar(F.speed);
  G.pkg = { pos: F.pos.clone().add(new THREE.Vector3(0, -2.5, 0)), vel,
            relAlt: F.pos.y - WORLD.lake.y, relSpd: F.speed, done: false };
  pkgMesh.visible = true;
  AudioSys.drop();
  banner('PACKAGE AWAY', `RELEASED AT ${Math.round(G.pkg.relAlt)} M · ${Math.round(F.speedKmh())} KM/H`);
}
function stepPackage(dt) {
  const p = G.pkg;
  if (!p || p.done) return;
  p.vel.y -= 9.2 * dt;
  // the ash column shoves falling things east, the way it drifts itself
  const tAx = Math.min(1, Math.max(0, (p.pos.y - 606) / 1150));
  const ax = 620 * tAx, ay = 606 + 1150 * tAx;
  const dAsh = Math.hypot(p.pos.x - ax, p.pos.z, (p.pos.y - ay) * 0.55);
  if (p.pos.y > 540 && dAsh < 300 + 150 * tAx) p.vel.x += 7 * dt;
  p.pos.addScaledVector(p.vel, dt);
  pkgMesh.position.copy(p.pos);
  pkgMesh.rotation.x += dt * 2; pkgMesh.rotation.z += dt * 1.3;
  const ground = Math.max(0, terrainHeight(p.pos.x, p.pos.z));
  if (p.pos.y <= ground + 0.4) {
    p.done = true;
    const dLake = Math.hypot(p.pos.x - WORLD.lake.x, p.pos.z - WORLD.lake.z);
    setTimeout(() => {
      if (G.mode !== 'fly') return;
      if (dLake < 130) {
        let score = Math.round(100 - dLake / 130 * 48);
        if (p.relAlt < 300 && p.relSpd < 45) score = Math.min(100, score + 8);
        endSortie('SENSOR IN THE LAKE', [
          `Package down ${Math.round(dLake)} m from the lake centre.`,
          `Released at ${Math.round(p.relAlt)} m and ${Math.round(p.relSpd * 3.6)} km/h — the ring wanted low and slow.`,
          `Sortie score ${score} · eruption ${Math.round(G.eruption)}% · hull ${Math.round(F.hull)}%`], score);
      } else if (terrainHeight(p.pos.x, p.pos.z) > 60) {
        endSortie('ON THE SLOPE', [
          'The package slid down the cone — the scientists get a hike, not a reading.',
          `It came to rest ${Math.round(dLake)} m from the lake.`,
          `Sortie score 25 · eruption ${Math.round(G.eruption)}%`], 25);
      } else {
        endSortie('INTO THE SEA', [
          'The package is feeding fish. The lake stays unmeasured.',
          `Sortie score 0 · eruption ${Math.round(G.eruption)}%`], 0);
      }
    }, 900);
  }
}

// --- per-sortie mission logic, run after each physics step batch
function mission(dt) {
  G.phaseT += dt;
  G.eruption = Math.min(100, G.eruption + SORTIES[G.sortie].rate * dt);
  if (G.eruption >= 100) {
    if (G.sortie === 2) failSortie('She blew before the crew got home.');
    else failSortie('The eruption peaked — the watch is over for today.');
    return;
  }
  if (F.hull <= 0) { failSortie('The Candra came apart in the ash and the heat.'); return; }
  if (F.fuel <= 0 && !G.fuelWarned) { G.fuelWarned = true; banner('FUEL EMPTY', 'GLIDE HER DOWN — WATER IS SOFT, SLOPES ARE NOT', 4); }
  if (F.fuel <= 0) F.throttleTarget = 0;

  if (G.sortie === 0) {
    const fr = frameState();
    if (fr.holding) {
      G.hold += dt;
      if (G.hold >= 1.5 && !G.photoDone) {
        G.photoDone = true;
        AudioSys.shutter();
        const centre = 1 - Math.min(1, fr.offset / 130);
        let q = 100 - Math.abs(fr.dist - 880) / 480 * 34 - Math.abs(F.bank) * 60 - (1 - centre) * 26;
        q = Math.max(30, Math.round(q));
        banner(`VENT SURVEYED — QUALITY ${q}`, 'THE SCIENTISTS GET THEIR PICTURE');
        setTimeout(() => {
          if (G.mode !== 'fly') return;
          endSortie('THE VENT, FRAMED', [
            `Photographed at ${Math.round(fr.dist)} m, bank ${Math.round(Math.abs(THREE.MathUtils.radToDeg(F.bank)))}°.`,
            `Quality ${q} of 100 · eruption ${Math.round(G.eruption)}% · hull ${Math.round(F.hull)}%`,
            `Sortie score ${q}`], q);
        }, 1500);
      }
    } else {
      G.hold = Math.max(0, G.hold - dt * 2.2);
    }
  } else if (G.sortie === 1) {
    stepPackage(dt);
  } else {
    // evacuation phases
    const dPost = Math.hypot(F.pos.x - WORLD.shorePost.x, F.pos.z - WORLD.shorePost.z);
    const dHome = Math.hypot(F.pos.x - WORLD.homeDock.x, F.pos.z - WORLD.homeDock.z);
    if (!G.crew && G.phase.startsWith('Fly to')) {
      if (!F.airborne && F.onWater && F.stopped && dPost < 230) {
        G.phase = 'Crew boarding';
        banner('AT THE SHORE POST', 'HOLD HER STEADY — THE CREW IS COMING ABOARD', 3.6);
      }
    } else if (!G.crew && G.phase === 'Crew boarding') {
      if (F.speed > 2 || F.airborne) { G.phase = 'Fly to the shore post, land inside the ring'; G.boardT = 0; }
      else {
        G.boardT += dt;
        if (G.boardT >= 4) {
          G.crew = true; F.weight = 1.13;
          world.setCrewVisible(false);
          G.phase = 'Bring them home — land in the home ring';
          banner('CREW ABOARD — FOUR SOULS', 'HEAVIER NOW: SHE CLIMBS WORSE · MIND THE ASH', 4);
          AudioSys.good();
        }
      }
    } else if (G.crew) {
      if (!F.airborne && F.onWater && F.stopped && dHome < 260) {
        const margin = 100 - G.eruption;
        const score = Math.max(35, Math.round(58 + margin * 0.5 + F.hull * 0.14));
        endSortie('CREW HOME SAFE', [
          `Four souls off the mountain with ${Math.round(margin)}% of the mountain's patience to spare.`,
          `Hull ${Math.round(F.hull)}% · fuel ${Math.round(F.fuel)} · eruption ${Math.round(G.eruption)}%`,
          `Sortie score ${score}`], score);
      }
    }
  }
}

function project(v3) {
  const v = v3.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * hudCanvas.width,
           y: (-v.y * 0.5 + 0.5) * hudCanvas.height,
           behind: v.z > 1 };
}
const HUDV = { w: 1280, h: 800, k: 1 }; // virtual HUD size: small screens draw the same layout, scaled
function frameState() {
  const s = project(WORLD.vent);
  s.x /= HUDV.k; s.y /= HUDV.k;
  const W = HUDV.w, H = HUDV.h;
  const fw = 320 * (W / 1280), fh = 224 * (W / 1280);
  const fx = W / 2 - fw / 2, fy = H / 2 - fh / 2 - 18 * (W / 1280);
  const dist = F.pos.distanceTo(WORLD.vent);
  const inFrame = !s.behind && s.x > fx && s.x < fx + fw && s.y > fy && s.y < fy + fh;
  const inRange = dist >= 520 && dist <= 1280;
  const bankOk = Math.abs(F.bank) < 0.21;
  const offset = Math.hypot(s.x - W / 2, s.y - (H / 2 - 18 * (W / 1280)));
  return { ventScreen: s, inFrame, inRange, bankOk, dist, offset,
           holding: inFrame && inRange && bankOk && F.airborne,
           note: !F.airborne ? 'GET AIRBORNE' : !inFrame ? 'VENT NOT IN FRAME'
             : !inRange ? (dist < 520 ? 'TOO CLOSE — BACK OFF' : 'TOO FAR — CLOSE IN')
             : !bankOk ? 'LEVEL THE WINGS' : 'HOLD HER STEADY…' };
}

function targetFor() {
  if (G.sortie === 0) return { p: WORLD.vent, name: 'VENT', colour: '#ffc44d' };
  if (G.sortie === 1) return { p: WORLD.lake, name: 'CRATER LAKE', colour: '#ffc44d' };
  if (!G.crew) return { p: WORLD.shorePost, name: 'SHORE POST', colour: '#57d0c2' };
  return { p: WORLD.homeDock, name: 'HOME DOCK', colour: '#57d0c2' };
}
function hintFor() {
  if (!G.guidance) return '';
  if (G.sortie === 0) {
    // live coaching, not a static line: name what is wrong right now
    if (Math.abs(F.bank) > 0.35) return 'Level her wings — a banked frame scores poorly';
    if (F.speed > 55) return 'Ease off — slower holds the frame steadier';
    return 'W/S pitch · A/D bank · SHIFT/CTRL throttle — centre the vent, wings level, hold';
  }
  if (G.sortie === 1) {
    if (G.pkg) return 'Watch her fall — the ash pushes her east…';
    const alt = F.pos.y - WORLD.lake.y;
    if (alt > 320) return `Too high for a clean drop — ${Math.round(alt)} m over the lake; the ring wants under 300 m`;
    if (F.speed > 45) return `Too fast — ${Math.round(F.speedKmh())} km/h; the ring wants under 45 m/s`;
    return 'SPACE over the lake ring — below 300 m and 45 m/s scores best · the ash chokes the engine';
  }
  if (!G.crew && G.phase === 'Crew boarding') return `Boarding… ${Math.max(0, 4 - G.boardT).toFixed(0)} s — keep her stopped`;
  if (!G.crew) return 'Land on the water inside the orange ring at the shore post, and stop';
  return 'Home ring by the islet — land on water, stop, and the day is won';
}

// --- camera: chase with bank roll and an FOV kick, survey pod, far chase.
// The chase heading trails the aeroplane's own, so the camera swings
// wide in a turn instead of locking to her tail; the aim point leads
// into the bank; and a stalled or ash-choked airframe shakes the lens.
const camPos = new THREE.Vector3(1780, 470, 2030); // start at the menu post
let camHdg = Math.PI;
function snapCamera(dist, height) {
  const d = dist || 38, h = height || 6.2;
  const fwd = new THREE.Vector3(Math.sin(F.hdg), 0, Math.cos(F.hdg));
  camHdg = F.hdg;
  camPos.copy(F.pos).add(new THREE.Vector3(-fwd.x * d, h, -fwd.z * d));
  camera.position.copy(camPos);
}
function updateCamera(dt) {
  const fwd = new THREE.Vector3(Math.sin(F.hdg), 0, Math.cos(F.hdg));
  let dist = 38, height = 6.2, look = 52;
  if (G.camMode === 2) { dist = 62; height = 17; look = 70; }
  let target;
  if (G.camMode === 1) { // survey pod: slung under the belly, looking down-forward
    target = F.pos.clone().add(new THREE.Vector3(fwd.x * 4, -3.4, fwd.z * 4));
    camera.position.lerp(target, Math.min(1, dt * 14));
    const aim = F.pos.clone().add(new THREE.Vector3(fwd.x * 160, -120, fwd.z * 160));
    camera.lookAt(aim);
    camera.fov += (58 - camera.fov) * Math.min(1, dt * 5);
  } else {
    let dh = F.hdg - camHdg;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    camHdg += dh * Math.min(1, dt * 2.6);
    const cfwd = new THREE.Vector3(Math.sin(camHdg), 0, Math.cos(camHdg));
    target = F.pos.clone().add(new THREE.Vector3(-cfwd.x * dist, height, -cfwd.z * dist));
    target.y = Math.max(target.y, F.surfaceAt() + 2.5);
    camPos.lerp(target, Math.min(1, dt * (G.mode === 'menu' ? 1.2 : 5)));
    camera.position.copy(camPos);
    if (F.stalled || F.inAsh) {
      const sh = F.stalled ? 0.45 : 0.28, now = performance.now();
      camera.position.x += Math.sin(now * 0.037) * sh;
      camera.position.y += Math.sin(now * 0.043 + 1.7) * sh * 0.7;
    }
    const aim = F.pos.clone().add(new THREE.Vector3(fwd.x * look, 0.4, fwd.z * look));
    aim.x += Math.cos(F.hdg) * F.bank * 13;   // look into the turn
    aim.z += -Math.sin(F.hdg) * F.bank * 13;
    camera.lookAt(aim);
    camera.rotateZ(F.bank * 0.5);
    const targetFov = 62 + Math.min(10, F.speed / 6);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  }
  camera.updateProjectionMatrix();
}

// aircraft dressing that follows the engine: prop blur disc + beacon blink
function updateAircraftFX() {
  const thr = G.mode === 'menu' ? 0.75 : F.throttle;
  if (plane.disc) {
    plane.disc.material.opacity = thr > 0.1 ? 0.04 + thr * 0.10 : 0;
  }
  if (plane.beacon) plane.beacon.visible = (performance.now() / 1000 % 1.15) < 0.14;
}

// --- main loop
let last = performance.now(), acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const W = hudCanvas.width, H = hudCanvas.height;

  if (G.mode === 'menu') {
    // the Candra holds her watch pattern inside the menu frame: a gentle
    // banked sway on the island's shoulder, prop turning, beacon blinking
    const t = now / 1000;
    F.pos.set(1600 + Math.sin(t * 0.11) * 45, 415 + Math.sin(t * 0.23) * 10,
              1850 + Math.cos(t * 0.09) * 30);
    F.hdg = -0.72 + Math.sin(t * 0.11) * 0.05;
    F.speed = 40; F.bank = 0.18; F.pitch = 0;
    plane.group.position.copy(F.pos);
    plane.group.rotation.set(0, F.hdg, F.bank, 'YXZ');
    plane.prop.rotation.z += dt * 30;
    updateAircraftFX();
    world.update(dt);
    // menu camera: a fixed scenic post — the volcano, the ash, the sea;
    // the Candra crosses the frame as she orbits her watch.
    camPos.lerp(new THREE.Vector3(1780, 470, 2030), Math.min(1, dt * 1.5));
    camera.position.copy(camPos);
    camera.lookAt(0, 400, 0);
    camera.fov += (58 - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  } else if (!G.paused) {
    G.time += dt;
    acc += dt;
    const input = inputNow();
    let ev = {};
    while (acc > 1 / 60) {
      ev = F.step(1 / 60, input, G.time) || ev;
      acc -= 1 / 60;
    }
    if (G.mode === 'fly') mission(dt);
    if (ev.touchedDown) {
      AudioSys.splash();
      if (ev.touchedDown.verdict === 'CRASH' && G.mode === 'fly') {
        failSortie(`Came down too hard — sink ${ev.touchedDown.sink.toFixed(1)} m/s at ${Math.round(ev.touchedDown.speed * 3.6)} km/h.`);
      } else if (G.mode === 'fly') {
        banner(`TOUCHDOWN — ${ev.touchedDown.verdict}`,
          `SINK ${ev.touchedDown.sink.toFixed(1)} M/S · ${Math.round(ev.touchedDown.speed * 3.6)} KM/H`);
      }
    }
    if (ev.splash) for (let i = 0; i < 6; i++) world.spawnSpray(F.pos.clone().add(new THREE.Vector3(0, -FLOAT_DROP + 1, 0)), true);
    if (F.onWater && F.speed > 6) {
      G.sprayT -= dt;
      if (G.sprayT <= 0) { G.sprayT = 0.06; world.spawnSpray(F.pos.clone().add(new THREE.Vector3(0, -FLOAT_DROP + 1, 0)), false); }
      G.wakeT -= dt;
      if (G.wakeT <= 0 && F.speed > 9) {
        G.wakeT = 0.11;
        const fx = Math.sin(F.hdg), fz = Math.cos(F.hdg);
        for (const s of [-1, 1]) {
          world.spawnWake(new THREE.Vector3(
            F.pos.x - fx * 4.6 + fz * 1.85 * s, 0,
            F.pos.z - fz * 4.6 - fx * 1.85 * s));
        }
      }
    }
    if (F.inAsh) {
      G.alarmT -= dt;
      if (G.alarmT <= 0) { G.alarmT = 0.95; AudioSys.alarm(); }
    }
    AudioSys.setEngine(F.throttle * F.engineFade, F.speedKmh(), true);
    AudioSys.setWater(F.onWater && F.speed > 6);
    plane.group.position.copy(F.pos);
    plane.group.rotation.set(-F.pitch, F.hdg, F.bank, 'YXZ');
    plane.prop.rotation.z += dt * (6 + F.throttle * 46);
    updateAircraftFX();
    if (G.pkg && !G.pkg.done) pkgMesh.position.copy(G.pkg.pos);
    world.update(dt);
    updateCamera(dt);
  }

  const S = {
    mode: G.mode === 'debrief' ? 'fly' : G.mode, F, time: G.time, k: HUDV.k,
    sortie: { n: G.sortie + 1, name: SORTIES[G.sortie].name },
    phase: G.mode === 'debrief' ? 'Debrief' : G.phase,
    dayLine: `DAY WATCH · ERUPTION RISING ${SORTIES[G.sortie].rate.toFixed(2)}/S · CAM ${['CHASE', 'SURVEY POD', 'FAR'][G.camMode]}`,
    eruption: G.eruption, banner: G.banner, paused: G.paused,
    hint: G.mode === 'fly' ? hintFor() : '',
    mapCaption: `SECTOR — ${SORTIES[G.sortie].short}`,
    scores: G.scores, verdict: G.mode === 'debrief' ? G.verdict : null,
    touch: isTouch,
  };
  if (G.mode === 'fly' && G.guidance) {
    const t = targetFor();
    const s = project(t.p);
    s.x /= HUDV.k; s.y /= HUDV.k;
    S.marker = { ...s, dist: F.pos.distanceTo(t.p), name: t.name, colour: t.colour };
    if (G.sortie === 0) {
      const fr = frameState();
      S.frame = { ...fr, hold01: Math.min(1, G.hold / 1.5) };
    }
  }
  drawHUD(hctx, S, HUDV.w, HUDV.h);
  renderer.render(scene, camera);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  hudCanvas.width = w; hudCanvas.height = h;
  HUDV.k = Math.max(0.55, Math.min(1, Math.min(w / 1150, h / 700)));
  HUDV.w = w / HUDV.k; HUDV.h = h / HUDV.k;
}
addEventListener('resize', resize);
resize();
F.reset(new THREE.Vector3(0, 520, 2600), Math.PI, 40);
requestAnimationFrame(loop);

// --- dev hooks: staged screenshots and scripted checks (?shot=menu|survey|drop|evac|debrief)
window.__mata = {
  state() {
    return JSON.stringify({ mode: G.mode, sortie: G.sortie + 1, phase: G.phase,
      pos: F.pos.toArray().map(v => Math.round(v)), spd: Math.round(F.speedKmh()),
      alt: Math.round(F.pos.y - F.surfaceAt()), hdg: Math.round(F.headingDeg()),
      eruption: Math.round(G.eruption), fuel: Math.round(F.fuel), hull: Math.round(F.hull),
      hold: +G.hold.toFixed(2), scores: G.scores });
  },
  stage(name) {
    if (name === 'menu') { toMenu(); return 'menu'; }
    if (name === 'survey') {
      startSortie(0, false);
      const p = new THREE.Vector3(560, 745, 940);
      F.reset(p, headingTo(p, WORLD.vent), 44);
      G.hold = 1.05;
      snapCamera();
      return 'survey';
    }
    if (name === 'drop') {
      startSortie(1, false);
      const p = new THREE.Vector3(150, 760, 430);
      F.reset(p, headingTo(p, WORLD.lake), 37);
      snapCamera();
      return 'drop';
    }
    if (name === 'evac') {
      startSortie(2, false);
      G.crew = true; F.weight = 1.13;
      world.setCrewVisible(false);
      G.phase = 'Bring them home — land in the home ring';
      const p = new THREE.Vector3(-1250, 330, -620);
      F.reset(p, headingTo(p, WORLD.homeDock), 42);
      snapCamera();
      return 'evac';
    }
    if (name === 'debrief') {
      startSortie(0, false);
      endSortie('THE VENT, FRAMED', ['Photographed at 864 m, bank 4°.',
        'Quality 88 of 100 · eruption 41% · hull 100%', 'Sortie score 88'], 88);
      return 'debrief';
    }
    return 'unknown';
  },
  frame() { const f = frameState(); return JSON.stringify({ ...f, ventScreen: f.ventScreen, cam: camera.position.toArray().map(v => Math.round(v)), fov: camera.fov }); },
  advanceTime(sec) {
    const input = { pitch: 0, bank: 0, thr: 0 };
    for (let t = 0; t < sec; t += 1 / 30) F.step(1 / 30, input, G.time += 1 / 30);
    return this.state();
  },
};
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) setTimeout(() => window.__mata.stage(shotParam), 350);
