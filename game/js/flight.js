// flight.js — the Candra C-2's flight model: damped, weighty controls, a
// throttle that spools as a held-key ramp, ash that chokes the engine,
// crater thermals, water and strip landings with named verdicts.
// Pure state and maths; main.js owns the missions, hud.js only reads.

function createFlight() {
  let prevThr = 0;
  const F = {
    pos: new THREE.Vector3(0, 300, 2400),
    hdg: Math.PI, pitch: 0, bank: 0,
    speed: 0, vy: 0,
    throttleTarget: 0, throttle: 0, engineFade: 1,
    fuel: 100, hull: 100, weight: 1,
    airborne: true, onWater: false, stopped: true,
    inAsh: false, thermal: 0, stalled: false,
    lastVerdict: null,
  };

  F.reset = function (pos, hdg, speed) {
    F.pos.copy(pos); F.hdg = hdg; F.pitch = 0; F.bank = 0;
    F.speed = speed; F.vy = 0;
    F.throttleTarget = speed > 5 ? 0.62 : 0; F.throttle = F.throttleTarget;
    F.engineFade = 1; F.airborne = speed > 5; F.onWater = false;
    F.stopped = speed <= 0.1; F.inAsh = false; F.thermal = 0; F.stalled = false;
    F.lastVerdict = null;
    prevThr = F.throttle;
  };

  F.groundAt = function () { return terrainHeight(F.pos.x, F.pos.z); };
  F.floatBottom = function () { return F.pos.y - FLOAT_DROP; };
  F.surfaceAt = function () { return Math.max(0, F.groundAt()); }; // water = 0

  // input: { pitch: -1..1 (W/S), bank: -1..1 (A/D), thr: -1..1 (Ctrl/Shift) }
  F.step = function (dt, input, time) {
    const ev = {};
    const wasAirborne = F.airborne;

    // throttle: held-key ramp on the target, spool lag on the lever itself
    F.throttleTarget = Math.min(1, Math.max(0, F.throttleTarget + input.thr * dt * 0.55));
    F.throttle += (F.throttleTarget - F.throttle) * Math.min(1, dt * 1.5);

    // ash: distance to the tilted column axis through the vent
    const tAx = Math.min(1, Math.max(0, (F.pos.y - 606) / 1150));
    const ax = 620 * tAx, ay = 606 + 1150 * tAx;
    const dAsh = Math.hypot(F.pos.x - ax, F.pos.z, (F.pos.y - ay) * 0.55);
    F.inAsh = F.pos.y > 540 && dAsh < 250 + 150 * tAx;
    F.engineFade += ((F.inAsh ? 0.42 : 1) - F.engineFade) * Math.min(1, dt * (F.inAsh ? 0.8 : 0.25));
    if (F.inAsh && F.airborne) F.hull = Math.max(0, F.hull - dt * 1.05);

    const power = F.throttle * F.engineFade;

    // controls approach their targets — the weight of the aeroplane.
    // Power carries a pitch couple with it: spool up and her nose rises,
    // chop the throttle and she settles. She is pushed, not floated.
    const bankTgt = input.bank * 0.92;
    F.bank += (bankTgt - F.bank) * Math.min(1, dt * 2.4);
    let pitchTgt = input.pitch * 0.40;
    if (F.airborne || F.speed > 10) pitchTgt += (power - 0.38) * 0.055;
    if (F.stalled) pitchTgt = Math.min(pitchTgt, -0.12);
    F.pitch += (pitchTgt - F.pitch) * Math.min(1, dt * 2.0);
    F.pitch += (F.throttle - prevThr) * 0.08;
    prevThr = F.throttle;

    // turn: banked, coordinated, slower when heavy or slow
    if (F.airborne || F.speed > 8) {
      const turn = Math.tan(F.bank) * 9.81 / Math.max(20, F.speed) * 0.85;
      F.hdg += turn * dt * (F.onWater ? 0.25 : 1);
    }

    // thrust, drag, gravity along the path
    const thrust = power * 13.5 / F.weight;
    const drag = 0.0038 * F.speed * F.speed
      + Math.abs(F.bank) * 0.55 * (F.speed / 40)
      + (F.onWater ? F.speed * 0.22 : 0)
      + (!F.airborne && !F.onWater ? F.speed * 0.1 : 0);
    const grav = F.airborne ? 9.81 * Math.sin(F.pitch) * 0.9 : 0;
    F.speed = Math.max(0, F.speed + (thrust - drag - grav) * dt);

    // lift, stall, thermals
    const lift = Math.min(1.12, F.speed / 27);
    F.stalled = F.airborne && F.speed < 23;
    let climb = F.speed * Math.sin(F.pitch) * lift;
    // ground effect: in the last metres the wing rides the cushion of
    // its own downwash — she floats a little before she settles.
    if (F.airborne) {
      const hSurf = F.pos.y - FLOAT_DROP - F.surfaceAt();
      if (hSurf < 11 && F.speed > 18) climb += (1 - Math.max(0, hSurf) / 11) * 1.5;
    }
    if (F.airborne && F.speed < 27) climb -= (27 - F.speed) * 0.16;
    const dVent = Math.hypot(F.pos.x, F.pos.z);
    F.thermal = (F.airborne && dVent < 540 && F.pos.y < 1050)
      ? 3.4 + 2.3 * Math.sin(time * 0.7 + F.pos.x * 0.008) : 0;
    climb += F.thermal;
    F.vy = F.airborne ? climb : 0;

    // integrate
    const cp = Math.cos(F.pitch);
    F.pos.x += Math.sin(F.hdg) * cp * F.speed * dt;
    F.pos.z += Math.cos(F.hdg) * cp * F.speed * dt;
    if (F.airborne) F.pos.y += F.vy * dt;
    F.fuel = Math.max(0, F.fuel - (0.16 + 0.5 * F.throttle) * dt * 0.72);

    // --- contact with the surface
    const surf = F.surfaceAt();
    const fb = F.floatBottom();
    if (fb <= surf + 0.05) {
      const onWaterNow = F.groundAt() < 0;
      if (F.airborne) { // touchdown this step
        const sink = -F.vy;
        const slope = Math.abs(terrainHeight(F.pos.x + 14, F.pos.z) - F.groundAt());
        let verdict;
        if (sink > 5.2 || F.speed > 64 || Math.abs(F.bank) > 0.5 || (!onWaterNow && slope > 9)) {
          verdict = 'CRASH';
          F.hull = Math.max(0, F.hull - 46);
          F.speed = Math.min(F.speed, 6);
        } else if (sink > 3.4) { verdict = 'HARD'; F.hull = Math.max(0, F.hull - 13); }
        else if (sink > 1.9) verdict = 'FIRM';
        else verdict = 'SMOOTH';
        F.lastVerdict = { verdict, sink, speed: F.speed, water: onWaterNow };
        ev.touchedDown = F.lastVerdict;
        if (verdict === 'CRASH') ev.crashed = true;
      }
      F.airborne = false; F.onWater = onWaterNow;
      F.pos.y = surf + FLOAT_DROP;
      F.vy = 0;
      F.pitch += (0 - F.pitch) * Math.min(1, dt * 3);
      if (F.speed < 0.4 && F.throttle < 0.05) { F.speed = 0; F.stopped = true; }
      else F.stopped = false;
      // lift off again: fast enough, nose up, wing lifting
      if (F.speed > 31 && F.pitch > 0.06 && power > 0.3) {
        F.airborne = true; F.onWater = false; F.stopped = false;
        ev.tookOff = true;
      }
    } else if (!F.airborne && fb > surf + 2.5) {
      F.airborne = true; F.onWater = false; // rolled off a shelf / fell off the strip edge
    }
    if (wasAirborne && !F.airborne && F.onWater) ev.splash = true;
    return ev;
  };

  F.headingDeg = function () {
    return ((THREE.MathUtils.radToDeg(F.hdg) % 360) + 360) % 360;
  };
  F.speedKmh = function () { return F.speed * 3.6; };
  return F;
}
