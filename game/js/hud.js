// hud.js — everything drawn over the 3D view: status card, eruption / fuel /
// hull / engine bars, big light instruments, the sector map, the survey
// frame and its hold arc, waypoint markers, banners, context hints, the
// debrief card and the editorial menu. Micro-typography per the animation
// study: letter-spaced small caps labels, light-weight numerals, hairlines.

function drawHUD(ctx, S, W, H) {
  ctx.setTransform(S.k || 1, 0, 0, S.k || 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // filmic washes under everything: vignette + veils at the top and bottom
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(6,10,14,0)'); vg.addColorStop(1, 'rgba(6,10,14,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  const bg2 = ctx.createLinearGradient(0, H * 0.58, 0, H);
  bg2.addColorStop(0, 'rgba(7,18,22,0)'); bg2.addColorStop(1, 'rgba(7,18,22,0.42)');
  ctx.fillStyle = bg2; ctx.fillRect(0, H * 0.58, W, H * 0.42);
  const tg = ctx.createLinearGradient(0, 0, 0, H * 0.18);
  tg.addColorStop(0, 'rgba(10,16,20,0.20)'); tg.addColorStop(1, 'rgba(10,16,20,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, W, H * 0.18);
  const F = S.F;

  if (S.mode === 'menu') { drawMenu(ctx, S, W, H); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }

  const panel = 'rgba(10,18,28,0.50)';
  const hair = 'rgba(220,232,240,0.16)';
  const ink = '#e9f1f5', dim = '#9fb4c0', amber = '#ffc44d', red = '#ff7a5c',
        teal = '#57d0c2', green = '#7dd87d';

  function label(x, y, t, size, colour, align) {
    ctx.font = `600 ${size || 10}px system-ui, sans-serif`;
    try { ctx.letterSpacing = '2px'; } catch (e) {}
    ctx.fillStyle = colour || dim; ctx.textAlign = align || 'left';
    ctx.fillText(t, x, y);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
  }
  function num(x, y, t, size, colour, align) {
    ctx.font = `300 ${size || 28}px system-ui, sans-serif`;
    ctx.fillStyle = colour || ink; ctx.textAlign = align || 'left';
    ctx.fillText(t, x, y);
  }
  function card(x, y, w, h) {
    ctx.fillStyle = panel;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
    ctx.strokeStyle = hair; ctx.lineWidth = 1; ctx.stroke();
  }
  function bar(x, y, w, name, v01, colour, right) {
    label(x, y + 3, name, 9.5, dim);
    const lw = ctx.measureText(name).width + 14;
    const bx = x + lw, bw = w - lw;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(bx, y - 4, bw, 7, 3.5); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(bx, y - 4, Math.max(2, bw * Math.min(1, Math.max(0, v01))), 7, 3.5); ctx.fill();
    if (right) num(bx + bw + 8, y + 5, right, 12.5, ink);
  }

  // --- status block, top-left — open text, with a soft local veil behind it
  const lv = ctx.createLinearGradient(0, 0, 0, 110);
  lv.addColorStop(0, 'rgba(8,14,18,0.30)'); lv.addColorStop(1, 'rgba(8,14,18,0)');
  ctx.fillStyle = lv; ctx.fillRect(0, 0, 380, 110);
  ctx.shadowColor = 'rgba(8,14,18,0.5)'; ctx.shadowBlur = 5;
  label(28, 38, `SORTIE ${S.sortie.n} — ${S.sortie.name}`, 10.5, amber);
  ctx.font = '400 12.5px system-ui, sans-serif'; ctx.fillStyle = ink; ctx.textAlign = 'left';
  ctx.fillText(S.phase, 28, 58);
  label(28, 74, S.dayLine, 9, dim);
  ctx.shadowBlur = 0;

  // --- bars, top-right — open text on a soft local veil, like the
  // status block opposite: the last box in the HUD is gone.
  const rv = ctx.createLinearGradient(0, 0, 0, 110);
  rv.addColorStop(0, 'rgba(8,14,18,0.30)'); rv.addColorStop(1, 'rgba(8,14,18,0)');
  ctx.fillStyle = rv; ctx.fillRect(W - 380, 0, 380, 110);
  bar(W - 280, 36, 218, 'ERUPTION', S.eruption / 100, S.eruption > 78 ? red : amber,
      `${Math.round(S.eruption)}%`);
  bar(W - 280, 58, 218, 'FUEL', F.fuel / 100, F.fuel < 25 ? red : amber, `${Math.round(F.fuel)}`);
  bar(W - 280, 80, 218, 'HULL', F.hull / 100, F.hull < 40 ? red : teal, `${Math.round(F.hull)}`);
  if (F.engineFade < 0.97) {
    label(W - 280, 97, `ENGINE CHOKED BY ASH — ${(F.engineFade * 100) | 0}% POWER`, 9, red);
  }

  // --- instruments, bottom-left — open numerals on the bottom veil, no box
  label(28, H - 84, 'ALT · M', 9.5); label(118, H - 84, 'SPD · KM/H', 9.5); label(226, H - 84, 'HDG', 9.5);
  num(28, H - 46, `${Math.max(0, Math.round(F.pos.y - F.surfaceAt()))}`, 30);
  num(118, H - 46, `${Math.round(F.speedKmh())}`, 30, F.stalled ? red : ink);
  num(226, H - 46, `${String(Math.round(F.headingDeg())).padStart(3, '0')}°`, 30);
  label(28, H - 28, `VS ${F.vy >= 0 ? '+' : ''}${F.vy.toFixed(1)} M/S · THR ${(F.throttle * 100) | 0}%${F.stalled ? ' · STALL' : ''}${F.inAsh ? ' · IN ASH' : ''}`,
      9.5, F.stalled || F.inAsh ? red : dim);

  // --- sector map, bottom-right
  const mw = 168, mx = W - mw - 16, my = H - mw - 16;
  card(mx, my, mw, mw);
  const cx = mx + mw / 2, cy = my + mw / 2 - 6, sc = mw / 8200;
  ctx.fillStyle = 'rgba(38,84,110,0.5)';
  ctx.beginPath(); ctx.roundRect(mx + 8, my + 8, mw - 16, mw - 34, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(220,232,240,0.16)';
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(mx + 8 + i * (mw - 16) / 4, my + 8);
    ctx.lineTo(mx + 8 + i * (mw - 16) / 4, my + mw - 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx + 8, my + 8 + i * (mw - 34) / 4);
    ctx.lineTo(mx + mw - 8, my + 8 + i * (mw - 34) / 4); ctx.stroke();
  }
  const px = (wx) => cx + wx * sc, pz = (wz) => cy + wz * sc;
  // range rings around the sector centre, so distance reads at a glance
  ctx.strokeStyle = 'rgba(220,232,240,0.10)';
  for (const rr of [0.5, 0.95]) {
    ctx.beginPath(); ctx.arc(cx, cy, (mw - 34) / 2 * rr, 0, 7); ctx.stroke();
  }
  ctx.fillStyle = '#7a9a52';
  ctx.beginPath(); ctx.arc(px(0), pz(0), 1500 * sc, 0, 7); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.arc(px(0), pz(0), 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#c9b189';
  ctx.beginPath(); ctx.arc(px(WORLD.home.x), pz(WORLD.home.z), 430 * sc, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(150,150,150,0.5)';
  ctx.beginPath(); ctx.ellipse(px(330), pz(0), 700 * sc, 130 * sc, 0, 0, 7); ctx.fill();
  label(px(0) + 9, pz(0) + 3, 'VENT', 7.5, dim);
  label(px(WORLD.home.x) - 4, pz(WORLD.home.z) + 3, 'HOME', 7.5, dim, 'right');
  // a slow sweep ray off the aeroplane's own mark
  const swA = (S.time || 0) * 0.9;
  ctx.strokeStyle = 'rgba(233,241,245,0.35)';
  ctx.beginPath();
  ctx.moveTo(px(F.pos.x), pz(F.pos.z));
  ctx.lineTo(px(F.pos.x) + Math.cos(swA) * 24, pz(F.pos.z) + Math.sin(swA) * 24);
  ctx.stroke();
  ctx.save();
  ctx.translate(px(F.pos.x), pz(F.pos.z));
  ctx.rotate(F.hdg);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4.6, 6); ctx.lineTo(0, 3); ctx.lineTo(-4.6, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  label(cx, my + mw - 8, S.mapCaption, 8.5, dim, 'center');

  // --- target marker (projected by main)
  if (S.marker && !S.marker.behind) {
    const m = S.marker;
    const dx = Math.max(64, Math.min(W - 64, m.x)), dy = Math.max(90, Math.min(H - 200, m.y));
    ctx.strokeStyle = m.colour; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(dx, dy - 11); ctx.lineTo(dx + 8, dy); ctx.lineTo(dx, dy + 11); ctx.lineTo(dx - 8, dy);
    ctx.closePath(); ctx.stroke();
    label(dx, dy + 26, `${m.name} · ${Math.round(m.dist)} M`, 9.5, m.colour, 'center');
  }

  // --- survey frame (sortie 1)
  if (S.frame) {
    const fw = 320, fh = 224, fx = W / 2 - fw / 2, fy = H / 2 - fh / 2 - 18;
    const fr = S.frame;
    ctx.strokeStyle = fr.holding ? green : (fr.inFrame ? amber : 'rgba(233,241,245,0.55)');
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, 10); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W / 2 - 12, H / 2 - 18); ctx.lineTo(W / 2 + 12, H / 2 - 18);
    ctx.moveTo(W / 2, H / 2 - 30); ctx.lineTo(W / 2, H / 2 - 6);
    ctx.stroke();
    label(W / 2, fy - 10, 'SURVEY FRAME — VENT', 9.5,
        fr.holding ? green : dim, 'center');
    if (fr.ventScreen && !fr.ventScreen.behind) {
      const vx = fr.ventScreen.x, vy2 = fr.ventScreen.y;
      ctx.strokeStyle = fr.holding ? green : amber; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(vx, vy2, 13, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(vx, vy2, 2.5, 0, 7); ctx.fillStyle = amber; ctx.fill();
      if (fr.hold01 > 0) {
        ctx.strokeStyle = green; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(vx, vy2, 19, -Math.PI / 2, -Math.PI / 2 + fr.hold01 * Math.PI * 2); ctx.stroke();
      }
    }
    label(W / 2, fy + fh + 20,
      `${Math.round(fr.dist)} M · BANK ${Math.round(Math.abs(THREE.MathUtils.radToDeg(F.bank)))}° · ${fr.note}`,
      10, fr.holding ? green : ink, 'center');
  }

  // --- banner (announcements, top-centre)
  if (S.banner && S.time < S.banner.until) {
    ctx.font = '600 15px system-ui, sans-serif';
    const tw = ctx.measureText(S.banner.text).width + S.banner.text.length * 1.5;
    ctx.font = '600 9.5px system-ui, sans-serif';
    const sw = S.banner.sub ? ctx.measureText(S.banner.sub).width + S.banner.sub.length * 2 : 0;
    const bw = Math.min(W - 620, Math.max(300, tw, sw) + 48);
    const by = (S.k || 1) < 0.99 ? 108 : 16; // small screens: below the corner cards
    card(W / 2 - bw / 2, by, bw, 52);
    ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = amber; ctx.textAlign = 'center';
    try { ctx.letterSpacing = '1.5px'; } catch (e) {}
    ctx.fillText(S.banner.text, W / 2, by + 24);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    if (S.banner.sub) label(W / 2, by + 43, S.banner.sub, 9.5, dim, 'center');
  }

  // --- context hint, bottom-centre
  if (S.hint) {
    ctx.font = '400 12px system-ui, sans-serif';
    const hw = ctx.measureText(S.hint).width + 30;
    card(W / 2 - hw / 2, H - 44, hw, 28);
    ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.fillText(S.hint, W / 2, H - 26);
  }

  // --- debrief / verdict card
  if (S.verdict) {
    const vw = 470, vh = 218, vx = W / 2 - vw / 2, vy = H / 2 - vh / 2;
    ctx.fillStyle = 'rgba(6,10,16,0.55)'; ctx.fillRect(0, 0, W, H);
    card(vx, vy, vw, vh);
    ctx.font = 'italic 600 30px Georgia, serif'; ctx.fillStyle = amber; ctx.textAlign = 'center';
    ctx.fillText(S.verdict.title, W / 2, vy + 52);
    ctx.font = '400 13.5px system-ui, sans-serif'; ctx.fillStyle = ink;
    S.verdict.lines.forEach((ln, i) => ctx.fillText(ln, W / 2, vy + 88 + i * 22));
    label(W / 2, vy + vh - 18, S.verdict.foot, 9.5, dim, 'center');
  }

  if (S.paused) {
    ctx.fillStyle = 'rgba(6,10,16,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.font = 'italic 600 34px Georgia, serif'; ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
    label(W / 2, H / 2 + 28, 'P — RESUME · R — RESTART SORTIE', 10, dim, 'center');
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawMenu(ctx, S, W, H) {
  const ink = '#eef4f6', dim = '#a9bfca', amber = '#ffc44d';
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(8,15,24,0.44)');
  gr.addColorStop(0.55, 'rgba(8,15,24,0.16)');
  gr.addColorStop(1, 'rgba(8,15,24,0.50)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.font = 'italic 400 21px Georgia, serif'; ctx.fillStyle = amber;
  ctx.fillText('P E N J A G A   K R A K A T A U', W / 2, H * 0.20);
  ctx.font = '600 74px Georgia, serif'; ctx.fillStyle = ink;
  ctx.fillText('MATA API', W / 2, H * 0.20 + 66);
  ctx.font = 'italic 400 16.5px Georgia, serif'; ctx.fillStyle = dim;
  ctx.fillText('One floatplane, one restless volcano, one long day of watching.', W / 2, H * 0.20 + 96);

  ctx.strokeStyle = 'rgba(220,232,240,0.4)';
  ctx.beginPath(); ctx.moveTo(W / 2 - 210, H * 0.20 + 116); ctx.lineTo(W / 2 + 210, H * 0.20 + 116); ctx.stroke();

  const rows = [
    ['1', 'VENT SURVEY', 'Photograph the crater vent, framed and steady', S.scores[0]],
    ['2', 'SENSOR DROP', 'Put a sensor package into the crater lake', S.scores[1]],
    ['3', 'EVACUATION', 'Bring the shore-post crew home before she blows', S.scores[2]],
  ];
  rows.forEach((r, i) => {
    const y = H * 0.20 + 152 + i * 40;
    ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = amber; ctx.textAlign = 'right';
    ctx.fillText(r[0], W / 2 - 196, y);
    ctx.fillStyle = ink; ctx.textAlign = 'left';
    ctx.fillText(r[1], W / 2 - 178, y);
    ctx.font = '400 13px system-ui, sans-serif'; ctx.fillStyle = dim;
    ctx.fillText(r[2], W / 2 - 38, y);
    if (r[3] != null) {
      ctx.font = '300 15px system-ui, sans-serif'; ctx.fillStyle = '#7dd87d'; ctx.textAlign = 'right';
      ctx.fillText(`${r[3]}`, W / 2 + 210, y);
    }
  });

  ctx.font = '400 13px system-ui, sans-serif'; ctx.fillStyle = dim; ctx.textAlign = 'center';
  if (S.touch) {
    ctx.fillText('Hold ◀ ▶ to bank · ▲ ▼ to pitch · THR + / − throttle · DROP over the lake', W / 2, H - 74);
    ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = amber;
    ctx.fillText('TAP — fly the whole day', W / 2, H - 48);
  } else {
    ctx.fillText('W / S pitch · A / D bank · SHIFT / CTRL throttle · SPACE drop sensor · C camera · G guidance · P pause · R retry', W / 2, H - 74);
    ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = amber;
    ctx.fillText('ENTER — fly the whole day      ·      1 · 2 · 3 — a single sortie', W / 2, H - 48);
  }
}
