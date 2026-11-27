// world.js — the watch area: one volcanic island with a breathing crater, the
// home islet with its strip, two neighbour islets, open sea, ash and cloud.
// Everything is built from Three.js primitives and one canvas texture; the
// terrain height function here is the single source of truth the flight
// model collides with.

const WORLD = {
  vent: null,        // aim point over the crater, set below
  lake: null,        // crater lake centre (the sensor-drop target)
  home: null,        // home islet centre
  homeStrip: null,   // home strip centre and heading
  homeDock: null,    // water landing zone by the home islet
  shorePost: null,   // water landing zone by the volcano shore post
  ashAxis: null,     // a point on the ash column axis, for the ash check
};

function n2(x, z) { // cheap deterministic noise, -1..1
  return Math.sin(x * 1.7 + Math.sin(z * 1.3) * 2.1) * 0.55
       + Math.sin(z * 2.3 + Math.sin(x * 0.7) * 1.7) * 0.45;
}
function sstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function gauss(x, c, w) { const d = (x - c) / w; return Math.exp(-d * d); }

const ISLE = { x: 2650, z: -1850, r: 430, h: 24 };
const N1 = { x: -2500, z: 1550, r: 520, h: 96 };
const N2 = { x: 1950, z: 2450, r: 400, h: 66 };

function volcanoHeight(x, z) {
  const d = Math.hypot(x, z);
  if (d > 2100) return -16;
  let h = 618 * Math.pow(Math.max(0, 1 - d / 1560), 1.12);
  h += 105 * gauss(d, 218, 60);                       // crater rim raise
  h += 26 * gauss(d, 1150, 150);                      // a shoulder bench on the flank
  // radial gullies carved down the mid-slopes — rain and ash run downhill
  const ang = Math.atan2(z, x);
  const gully = Math.pow(0.5 + 0.5 * Math.sin(ang * 13 + n2(x * 0.004, z * 0.004) * 4.2), 1.6);
  h -= gully * 17 * sstep(240, 720, d) * (1 - sstep(1380, 1560, d));
  const rough = n2(x * 0.012, z * 0.012) * 15 + n2(x * 0.055, z * 0.055) * 2.4;
  // the roughness dies away at sea level: a jagged noise shore renders
  // as contour steps at grazing angles, a smooth one as a beach.
  h += rough * sstep(30, 320, d) * (1 - sstep(500, 640, h)) * (0.25 + 0.75 * sstep(-6, 34, h));
  if (d < 235) {                                      // crater bowl + lake bed
    const floor = 576 + n2(x * 0.05, z * 0.05) * 1.6;
    h = floor + (h - floor) * sstep(120, 235, d);
    h += Math.floor(Math.max(0, 235 - d) / 42) * 1.7 * sstep(80, 160, d); // terraces on the bowl walls only — the inner floor stays a smooth lake bed
  }
  if (d > 1560) h = h + (-16 - h) * sstep(1560, 1980, d);
  return h;
}
function isletHeight(cx, cz, r, hh, x, z) {
  const d = Math.hypot(x - cx, z - cz);
  if (d > r + 260) return -16;
  let h = hh * sstep(r, r * 0.42, d);
  if (d > r) h = h + (-16 - h) * sstep(r, r + 260, d);
  return h;
}
function terrainHeight(x, z) {
  let h = volcanoHeight(x, z);
  h = Math.max(h, isletHeight(ISLE.x, ISLE.z, ISLE.r, ISLE.h, x, z));
  // flatten the home strip: a level shelf along local x on the islet top
  const lx = x - ISLE.x, lz = z - ISLE.z;
  if (Math.abs(lx) < 250 && Math.abs(lz) < 60) {
    const w = sstep(250, 190, Math.abs(lx)) * sstep(60, 30, Math.abs(lz));
    h = h + (ISLE.h - h) * w;
  }
  h = Math.max(h, isletHeight(N1.x, N1.z, N1.r, N1.h, x, z));
  h = Math.max(h, isletHeight(N2.x, N2.z, N2.r, N2.h, x, z));
  return h;
}

WORLD.vent = new THREE.Vector3(0, 606, 0);
WORLD.lake = new THREE.Vector3(0, 578, 0);
WORLD.home = new THREE.Vector3(ISLE.x, ISLE.h, ISLE.z);
WORLD.homeStrip = new THREE.Vector3(ISLE.x, ISLE.h + 1, ISLE.z);
WORLD.homeDock = new THREE.Vector3(ISLE.x - 400, 0, ISLE.z + 285);
WORLD.shorePost = new THREE.Vector3(-1470, 0, -690);
WORLD.ashAxis = new THREE.Vector3(190, 900, 0);

function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#8a7a5c'; g.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) { // broad tonal blotches
    g.fillStyle = `rgba(${90 + rnd() * 60 | 0},${76 + rnd() * 44 | 0},${48 + rnd() * 30 | 0},0.20)`;
    g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, 22 + rnd() * 70, 14 + rnd() * 44, rnd() * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 15000; i++) {
    const s = rnd();
    g.fillStyle = s < 0.5 ? 'rgba(60,52,38,0.09)' : 'rgba(216,200,164,0.07)';
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  for (let i = 0; i < 700; i++) { // fine strokes, gully feel
    g.strokeStyle = 'rgba(52,44,32,0.11)';
    const x = rnd() * 512, y = rnd() * 512;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 7, y + 5 + rnd() * 11); g.stroke();
  }
  for (let i = 0; i < 260; i++) { // pale ash dusting flecks
    g.fillStyle = 'rgba(226,220,208,0.20)';
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
  return t;
}

function foamTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  let seed = 31;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 480; i++) {
    const y = rnd() * 64;
    const edge = Math.sin(y / 64 * Math.PI); // denser mid-band
    if (rnd() > edge) continue;
    g.fillStyle = `rgba(240,250,250,${0.12 + rnd() * 0.4})`;
    g.beginPath(); g.ellipse(rnd() * 256, y, 2 + rnd() * 9, 1 + rnd() * 3, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(10, 1);
  return t;
}

function puffTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function buildWorld(scene) {
  scene.fog = new THREE.Fog(0xd9dfd6, 2600, 9800);

  const skyGeo = new THREE.SphereGeometry(16500, 24, 12);
  const cols = [];
  const pos = skyGeo.attributes.position;
  const top = new THREE.Color(0x7ba3bd), low = new THREE.Color(0xe4e8db);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 9000 + 0.12));
    const c = low.clone().lerp(top, Math.pow(t, 0.7));
    cols.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

  scene.add(new THREE.HemisphereLight(0xd6ecff, 0x39584a, 0.95));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.15);
  sun.position.set(4200, 2800, 1900);
  scene.add(sun);
  const glow = new THREE.PointLight(0xff6a26, 1.6, 900);
  glow.position.copy(WORLD.lake).y += 40;
  scene.add(glow);

  // --- volcanic island + islets: one displaced plane, vertex-coloured
  const SEG = 280, SIZE = 7600;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const colours = [];
  const cSand = new THREE.Color(0xd8c491), cGreen = new THREE.Color(0x4d7d3c),
        cGreen2 = new THREE.Color(0x6f9a44), cScrub = new THREE.Color(0x77803f),
        cRock = new THREE.Color(0x7b7268), cBasalt = new THREE.Color(0x4e463f),
        cAsh = new THREE.Color(0x9a938c), cFloor = new THREE.Color(0x4c423a),
        cSeaBed = new THREE.Color(0x27586a);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const h = terrainHeight(x, z);
    p.setY(i, h);
    const hx = terrainHeight(x + 26, z) - h, hz = terrainHeight(x, z + 26) - h;
    const slope = Math.hypot(hx, hz) / 26;
    // bands blended smoothly into each other — no hard contour stripes
    const greenMix = cGreen.clone().lerp(cGreen2, 0.5 + 0.5 * n2(x * 0.008, z * 0.008));
    let c = cSeaBed.clone();
    c.lerp(cSand, sstep(-2.5, 7, h));
    c.lerp(greenMix, sstep(6, 16, h) * (1 - sstep(170, 235, h)) * (1 - sstep(0.55, 0.85, slope)));
    c.lerp(cScrub, sstep(180, 265, h) * (1 - sstep(375, 455, h)) * (1 - sstep(0.8, 1.05, slope)));
    const rockW = Math.max(sstep(300, 430, h), sstep(0.78, 1.05, slope) * sstep(8, 30, h));
    c.lerp(cRock, rockW * (1 - sstep(520, 568, h)));
    c.lerp(cBasalt, sstep(455, 525, h) * (1 - sstep(548, 578, h)));
    c.lerp(cAsh, sstep(548, 582, h));
    c.lerp(cFloor, 1 - sstep(185, 235, Math.hypot(x, z)));
    const v = 0.92 + 0.13 * (n2(x * 0.03, z * 0.03) * 0.5 + 0.5);
    colours.push(c.r * v, c.g * v, c.b * v);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
    vertexColors: true, map: groundTexture() }));
  scene.add(ground);

  // --- sea: a far gradient sheet, and a near sheet that actually moves
  const seaCanvas = document.createElement('canvas');
  seaCanvas.width = seaCanvas.height = 256;
  const sg = seaCanvas.getContext('2d');
  const sgrad = sg.createRadialGradient(128, 128, 20, 128, 128, 128);
  sgrad.addColorStop(0, '#5498ab'); sgrad.addColorStop(0.55, '#38788e'); sgrad.addColorStop(1, '#27596e');
  sg.fillStyle = sgrad; sg.fillRect(0, 0, 256, 256);
  const seaTex = new THREE.CanvasTexture(seaCanvas);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(34000, 34000),
    new THREE.MeshPhongMaterial({ map: seaTex, shininess: 70, specular: 0x88b8c4 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.7;
  scene.add(sea);

  const seaGeo = new THREE.PlaneGeometry(6600, 6600, 42, 42);
  seaGeo.rotateX(-Math.PI / 2);
  const seaBase = seaGeo.attributes.position.array.slice();
  const nearSea = new THREE.Mesh(seaGeo, new THREE.MeshPhongMaterial({
    color: 0x4d8b99, shininess: 150, specular: 0xcfeef4,
    transparent: true, opacity: 0.93 }));
  nearSea.position.y = 0;
  scene.add(nearSea);

  // sun glitter: a soft sheen stretched across the water toward the
  // sun, so the sea is not two flat tones meeting at a hard horizon.
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 256;
  {
    const g = glintCanvas.getContext('2d');
    g.save(); g.translate(128, 128); g.scale(1, 0.42);
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,240,205,0.85)');
    gr.addColorStop(0.4, 'rgba(255,240,205,0.35)');
    gr.addColorStop(1, 'rgba(255,240,205,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, 128, 0, 7); g.fill();
    g.restore();
  }
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(15000, 5200),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glintCanvas),
      transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending,
      depthWrite: false }));
  glint.rotation.x = -Math.PI / 2;
  glint.rotation.z = -0.42;
  glint.position.set(1500, 0.5, 700);
  scene.add(glint);

  // surf: foam rings where the swell meets the shores
  const foamTex = foamTexture();
  const foams = [];
  function foamRing(cx, cz, rIn, rOut) {
    const m = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 64),
      new THREE.MeshBasicMaterial({ map: foamTex, transparent: true,
        opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, 0.55, cz);
    scene.add(m); foams.push(m);
  }
  foamRing(0, 0, 1470, 1690);
  foamRing(ISLE.x, ISLE.z, ISLE.r - 10, ISLE.r + 120);
  foamRing(N1.x, N1.z, N1.r - 10, N1.r + 100);
  foamRing(N2.x, N2.z, N2.r - 10, N2.r + 90);

  // --- lava lake, drawn the way a real lava lake looks: a dark crust
  // of polygonal plates, and the fire in the cracks BETWEEN them. (The
  // first version — a smooth gradient disc with dark ellipses on top —
  // read as a pepperoni pizza; this inverts it: crust first, glow in
  // the gaps, one off-centre molten pool where the crust breaks up.)
  const lavaCanvas = document.createElement('canvas');
  lavaCanvas.width = lavaCanvas.height = 512;
  {
    const g = lavaCanvas.getContext('2d');
    const R = Math.random;
    // molten base: the bright pool sits off-centre, cooling outward
    const grad = g.createRadialGradient(238, 262, 10, 256, 256, 258);
    grad.addColorStop(0, '#ffd76a');
    grad.addColorStop(0.22, '#ff9a26');
    grad.addColorStop(0.5, '#f2620d');
    grad.addColorStop(0.78, '#a82c06');
    grad.addColorStop(1, '#571a06');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    // convection streaks: broad darker and brighter sweeps in the melt
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI * 2, rr = 30 + R() * 190;
      g.fillStyle = R() < 0.5 ? 'rgba(120,30,4,0.13)' : 'rgba(255,190,80,0.10)';
      g.beginPath();
      g.ellipse(256 + Math.cos(a) * rr, 256 + Math.sin(a) * rr,
        16 + R() * 42, 4 + R() * 8, a + 1.2, 0, 6.3);
      g.fill();
    }
    // crust plates: a jittered grid, each cell inset toward its own
    // centroid — the gaps between plates form the glowing crack net.
    const N = 9, cell = 512 / N, pts = [];
    for (let j = 0; j <= N; j++) {
      pts.push([]);
      for (let i = 0; i <= N; i++) {
        const edge = i === 0 || j === 0 || i === N || j === N;
        pts[j].push([i * cell + (edge ? 0 : (R() - 0.5) * cell * 0.95),
                     j * cell + (edge ? 0 : (R() - 0.5) * cell * 0.95)]);
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cs = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
      const cx = (cs[0][0] + cs[2][0]) / 2, cy = (cs[0][1] + cs[2][1]) / 2;
      const dPool = Math.hypot(cx - 238, cy - 262) / 300;   // 0 at the pool
      if (dPool < 0.45 && R() < 0.38) continue;             // open melt windows
      const inset = 0.05 + R() * 0.07 + Math.max(0, 0.5 - dPool) * 0.16;
      const hot = R() < 0.13;                               // thin hot crust
      g.fillStyle = hot
        ? `hsl(${10 + R() * 10}, 58%, ${13 + R() * 8}%)`
        : `hsl(${16 + R() * 14}, ${26 + R() * 16}%, ${5 + R() * 7}%)`;
      g.beginPath();
      cs.forEach(([x, y], k) => {
        const px = x + (cx - x) * inset, py = y + (cy - y) * inset;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      });
      g.closePath(); g.fill();
    }
    // the hottest cracks get a bright core along the grid seams —
    // drawn as broken dashes, never one ruled line end to end.
    g.lineCap = 'round';
    function seam(x0, y0, x1, y1) {
      if (R() >= 0.42) return;
      g.strokeStyle = `rgba(255,${170 + R() * 60 | 0},60,${0.35 + R() * 0.4})`;
      g.lineWidth = 1.6 + R() * 2.2;
      let t = R() * 0.2;
      while (t < 0.92) {
        const t2 = Math.min(0.98, t + 0.18 + R() * 0.3);
        g.beginPath();
        g.moveTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        g.lineTo(x0 + (x1 - x0) * t2, y0 + (y1 - y0) * t2);
        g.stroke();
        t = t2 + 0.08 + R() * 0.22;
      }
    }
    for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) {
      const [x0, y0] = pts[j][i];
      if (i < N) seam(x0, y0, pts[j][i + 1][0], pts[j][i + 1][1]);
      if (j < N) seam(x0, y0, pts[j + 1][i][0], pts[j + 1][i][1]);
    }
    // skylights: small intense upwellings punched through the crust
    for (let i = 0; i < 3; i++) {
      const sx = 150 + R() * 210, sy = 150 + R() * 210, sr = 13 + R() * 15;
      const sg = g.createRadialGradient(sx, sy, 1, sx, sy, sr);
      sg.addColorStop(0, 'rgba(255,246,200,0.95)');
      sg.addColorStop(0.4, 'rgba(255,190,70,0.75)');
      sg.addColorStop(1, 'rgba(255,140,30,0)');
      g.fillStyle = sg;
      g.beginPath(); g.arc(sx, sy, sr, 0, 6.3); g.fill();
    }
    // a ragged dark rim, so the shoreline is crust, not a ruled circle
    for (let i = 0; i < 90; i++) {
      const a = R() * Math.PI * 2, rr = 240 + R() * 16;
      g.fillStyle = `hsl(${14 + R() * 12}, 30%, ${4 + R() * 6}%)`;
      g.beginPath();
      g.ellipse(256 + Math.cos(a) * rr, 256 + Math.sin(a) * rr,
        7 + R() * 15, 5 + R() * 9, a, 0, 6.3);
      g.fill();
    }
  }
  const lavaGeo = new THREE.CircleGeometry(150, 48);
  { // break the perfect circle: jitter the rim vertices radially
    const pos = lavaGeo.attributes.position;
    for (let i = 1; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y);
      if (r > 1) {
        const f = 1 + (Math.random() - 0.5) * 0.10;
        pos.setXY(i, x * f, y * f);
      }
    }
  }
  const lava = new THREE.Mesh(lavaGeo,
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lavaCanvas), fog: false }));
  lava.rotation.x = -Math.PI / 2; lava.position.copy(WORLD.lake).y += 2;
  scene.add(lava);
  const crackMat = new THREE.MeshBasicMaterial({ color: 0xff7d1e, fog: false });
  function crackRibbon(az0, rStart, rEnd, w0) {
    // a glowing crack that wanders and thins as it climbs — a random
    // walk out of the lake, not a line ruled from the centre.
    const pts = [];
    let az = az0, r = rStart;
    while (r < rEnd) {
      const x = Math.cos(az) * r, z = Math.sin(az) * r;
      pts.push([x, terrainHeight(x, z) + 1.4, z]);
      r += 13 + Math.random() * 9;
      az += (Math.random() - 0.5) * 0.38;
    }
    const verts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, z0] = pts[i], [x1, y1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
      const w = w0 * (1 - i / pts.length * 0.65);
      const px = -dz / len * w, pz = dx / len * w;
      verts.push(x0 - px, y0, z0 - pz, x0 + px, y0, z0 + pz, x1 - px, y1, z1 - pz,
                 x0 + px, y0, z0 + pz, x1 + px, y1, z1 + pz, x1 - px, y1, z1 - pz);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    scene.add(new THREE.Mesh(cg, crackMat));
  }
  for (let k = 0; k < 9; k++) {
    const az0 = k / 9 * Math.PI * 2 + 0.3 + Math.random() * 0.4;
    crackRibbon(az0, 110, 218 + Math.random() * 26, 3.1);
    if (k % 3 === 0) crackRibbon(az0 + 0.45 + Math.random() * 0.2, 150, 205 + Math.random() * 20, 1.7);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: puffTexture('rgba(255,150,50,0.85)', 'rgba(255,90,20,0)'),
    transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
  halo.position.copy(WORLD.lake).y += 26;
  halo.scale.set(430, 300, 1);
  scene.add(halo);
  const dropRing = new THREE.Mesh(new THREE.RingGeometry(140, 152, 44),
    new THREE.MeshBasicMaterial({ color: 0xffc44d, transparent: true,
      opacity: 0.85, side: THREE.DoubleSide, fog: false }));
  dropRing.rotation.x = -Math.PI / 2; dropRing.position.copy(WORLD.lake).y += 4;
  scene.add(dropRing);

  const props = buildProps(scene);

  // one seeded random for the rest of the dressing — vegetation keeps
  // its own inside buildVegetation; this one feeds haze, cloud, birds.
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const veg = buildVegetation(scene, props.hut);


  // --- ash column: two sprite layers rising off the vent, drifting east
  const ashTexPale = puffTexture('rgba(216,210,200,0.55)', 'rgba(216,210,200,0)');
  const ashTexDark = puffTexture('rgba(74,66,60,0.62)', 'rgba(74,66,60,0)');
  const ash = [];
  function ashLayer(tex, count, size, tint) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex,
        transparent: true, opacity: 0.5, color: tint, depthWrite: false }));
      sp.userData.age = Math.random();
      sp.userData.size = size * (0.7 + Math.random() * 0.7);
      // no two puffs the same: each carries its own weight and shade
      sp.userData.opMul = 0.7 + Math.random() * 0.6;
      sp.material.color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.09);
      scene.add(sp); ash.push(sp);
    }
  }
  ashLayer(ashTexPale, 72, 330, 0xe8e2d8);
  ashLayer(ashTexDark, 56, 200, 0x8a8078);
  ashLayer(puffTexture('rgba(140,128,116,0.5)', 'rgba(140,128,116,0)'), 30, 250, 0xb8aa9a);
  // a dark collar at the vent, so the column grows out of the crater
  // instead of hovering above it
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ashTexDark,
      transparent: true, opacity: 0.34, depthWrite: false }));
    sp.position.set((Math.random() - 0.5) * 130, 645 + i * 26, (Math.random() - 0.5) * 130);
    const s = 300 + i * 60;
    sp.scale.set(s, s * 0.55, 1);
    scene.add(sp);
  }

  // embers: bright flecks riding the first stretch of the column
  const EMBERS = 90;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(EMBERS * 3);
  const emberSeed = [];
  for (let i = 0; i < EMBERS; i++) emberSeed.push([Math.random(), Math.random() * Math.PI * 2]);
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({
    color: 0xffa03c, size: 5.5, sizeAttenuation: true, transparent: true,
    opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(embers);

  // downwind ash haze: broad, thin, barely there
  const hazeTex = puffTexture('rgba(196,188,176,0.16)', 'rgba(196,188,176,0)');
  const hazes = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hazeTex,
      transparent: true, opacity: 0.10, depthWrite: false }));
    sp.position.set(1000 + i * 420 + rnd() * 200, 470 + rnd() * 260, (rnd() - 0.5) * 900);
    sp.scale.set(950, 300, 1);
    scene.add(sp); hazes.push(sp);
  }

  // --- clouds: clusters of puffs, lit tops and grey bellies, drifting east
  const cloudTex = puffTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
  const cloudGreyTex = puffTexture('rgba(196,208,216,0.75)', 'rgba(196,208,216,0)');
  const clouds = [];
  for (let i = 0; i < 11; i++) {
    const grp = new THREE.Group();
    const n = 5 + (rnd() * 3 | 0);
    for (let j = 0; j < n; j++) {
      const grey = j === 0;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: grey ? cloudGreyTex : cloudTex, transparent: true,
        opacity: grey ? 0.8 : 0.88, depthWrite: false }));
      sp.position.set((rnd() - 0.5) * 300, grey ? -26 : (rnd() - 0.5) * 44, (rnd() - 0.5) * 90);
      const s = 190 + rnd() * 260;
      sp.scale.set(s, s * 0.52, 1);
      grp.add(sp);
    }
    grp.position.set((rnd() - 0.5) * 11500, 780 + rnd() * 430, (rnd() - 0.5) * 11500);
    scene.add(grp); clouds.push(grp);
  }

  // the sun itself: a soft glow on the light's own bearing, and two
  // high cloud bands, so the upper sky is not an empty gradient.
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: puffTexture('rgba(255,238,200,0.95)', 'rgba(255,238,200,0)'),
    transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
  sunGlow.position.set(10600, 6900, 4800);
  sunGlow.scale.set(5600, 5600, 1);
  scene.add(sunGlow);
  for (let i = 0; i < 3; i++) {
    const grp = new THREE.Group();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex,
      transparent: true, opacity: 0.32, depthWrite: false }));
    sp.scale.set(3400 + i * 500, 300, 1);
    grp.add(sp);
    grp.position.set(-4200 + i * 3900, 1560 + i * 260, -2600 - i * 1500);
    scene.add(grp); clouds.push(grp);
  }

  // --- birds: a kettle of swiftlets working the crater thermals
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x232a30, side: THREE.DoubleSide });
  const birds = [];
  const flock = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const b = new THREE.Group();
    const bodyGeo = new THREE.ConeGeometry(0.30, 1.8, 5);
    bodyGeo.rotateX(Math.PI / 2);
    b.add(new THREE.Mesh(bodyGeo, birdMat));
    const wingGeo = new THREE.PlaneGeometry(2.7, 0.72);
    wingGeo.translate(1.35, 0, 0);
    const wl = new THREE.Mesh(wingGeo, birdMat);
    const wr = new THREE.Mesh(wingGeo, birdMat);
    wr.rotation.y = Math.PI;
    b.add(wl); b.add(wr);
    b.userData = { wl, wr, off: new THREE.Vector3((rnd() - 0.5) * 130, (rnd() - 0.5) * 46, (rnd() - 0.5) * 130),
                   phase: rnd() * 6.28, r: 1250 + rnd() * 750, h: 300 + rnd() * 150, sp: 0.016 + rnd() * 0.008 };
    flock.add(b); birds.push(b);
  }
  scene.add(flock);

  // --- spray pool (water contact states: wake puffs and splash)
  const sprayTex = puffTexture('rgba(240,250,252,0.8)', 'rgba(240,250,252,0)');
  const spray = [];
  for (let i = 0; i < 42; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprayTex,
      transparent: true, opacity: 0, depthWrite: false }));
    sp.userData.life = 0;
    scene.add(sp); spray.push(sp);
  }
  let sprayIdx = 0;
  function spawnSpray(pos, big) {
    const sp = spray[sprayIdx++ % spray.length];
    sp.position.copy(pos);
    sp.userData.life = 1;
    sp.userData.big = big ? 26 : 13;
  }

  // --- wake pool: flat discs that spread and fade behind the floats,
  // so a water run leaves a trail the eye can follow.
  const wakeTex = puffTexture('rgba(235,248,250,0.9)', 'rgba(235,248,250,0)');
  const wakes = [];
  for (let i = 0; i < 36; i++) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(1, 20),
      new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true,
        opacity: 0, depthWrite: false }));
    w.rotation.x = -Math.PI / 2;
    w.position.y = 0.55;
    w.userData.age = 99;
    scene.add(w); wakes.push(w);
  }
  let wakeIdx = 0;
  function spawnWake(pos) {
    const w = wakes[wakeIdx++ % wakes.length];
    w.position.x = pos.x; w.position.z = pos.z;
    w.userData.age = 0;
  }

  let t = 0;
  function update(dt) {
    t += dt;
    const pulse = 0.9 + 0.16 * Math.sin(t * 2.3) + 0.06 * Math.sin(t * 7.1);
    lava.scale.set(pulse, pulse, 1);
    halo.material.opacity = 0.32 + 0.1 * Math.sin(t * 2.3);
    glow.intensity = 1.6 * pulse;
    dropRing.material.opacity = 0.6 + 0.3 * Math.sin(t * 3);
    dropRing.rotation.z = t * 0.15;
    for (const ring of props.rings) ring.material.opacity = 0.42 + 0.2 * Math.sin(t * 2.2);
    for (const sp of ash) {
      sp.userData.age += dt / 26;
      if (sp.userData.age > 1) sp.userData.age -= 1;
      const a = sp.userData.age;
      const wob = Math.sin(a * 21 + sp.userData.size) * 26 * a;
      sp.position.set(
        WORLD.vent.x + a * 620 + wob,
        WORLD.vent.y + a * 1150,
        WORLD.vent.z + Math.cos(a * 17 + sp.userData.size) * 30 * a);
      const s = sp.userData.size * (0.45 + a * 1.9);
      const anvil = a > 0.72 ? (a - 0.72) * 2.4 : 0;   // the top spreads out
      sp.scale.set(s * (1 + anvil), s * (1 - anvil * 0.25), 1);
      sp.material.opacity = 0.52 * Math.sin(Math.PI * Math.min(1, a * 1.15)) * (sp.userData.opMul || 1);
    }
    // embers ride the young column, then burn out
    for (let i = 0; i < EMBERS; i++) {
      const [seedA, seedB] = emberSeed[i];
      const life = (t * 0.14 + seedA) % 1;
      const ang = seedB + life * 2.4;
      const rad = 14 + life * 60;
      emberPos[i * 3] = Math.cos(ang) * rad + life * 130;
      emberPos[i * 3 + 1] = WORLD.lake.y + 12 + life * 330;
      emberPos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    emberGeo.attributes.position.needsUpdate = true;
    embers.material.opacity = 0.65 + 0.3 * Math.sin(t * 9);
    for (const hz of hazes) {
      hz.position.x += dt * 9;
      if (hz.position.x > 2900) hz.position.x = 750;
    }
    for (const cl of clouds) {
      cl.position.x += dt * 6;
      if (cl.position.x > 6400) cl.position.x = -6400;
    }
    // birds circle the cone, riding the same thermals the Candra uses
    for (const b of birds) {
      const u = b.userData;
      const a = t * u.sp + u.phase;
      const px = Math.cos(a) * u.r + u.off.x, pz = Math.sin(a) * u.r + u.off.z;
      const py = u.h + Math.sin(t * 0.5 + u.phase) * 22 + u.off.y;
      b.position.set(px, py, pz);
      b.rotation.order = 'YXZ';
      b.rotation.set(0, -a, 0.35);
      const flap = Math.sin(t * 8.5 + u.phase * 3) * 0.6;
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    }
    // the near sea breathes: two slow swells crossing
    const sp2 = seaGeo.attributes.position;
    for (let i = 0; i < sp2.count; i++) {
      const bx = seaBase[i * 3], bz = seaBase[i * 3 + 2];
      sp2.setY(i, Math.sin(bx * 0.021 + t * 1.05) * 0.22 + Math.cos(bz * 0.016 + t * 0.75) * 0.19);
    }
    sp2.needsUpdate = true;
    seaGeo.computeVertexNormals();
    foams.forEach((f, i) => {
      f.material.opacity = 0.55 + 0.25 * Math.sin(t * 0.9 + i * 1.7);
      f.rotation.z = t * 0.014 * (i % 2 ? 1 : -1);
    });
    for (const sp of spray) {
      if (sp.userData.life <= 0) continue;
      sp.userData.life -= dt * 1.4;
      const l = Math.max(0, sp.userData.life);
      const s = sp.userData.big * (1.6 - l);
      sp.scale.set(s, s * 0.6, 1);
      sp.material.opacity = 0.55 * l;
      sp.position.y += dt * 3;
    }
    for (const w of wakes) {
      if (w.userData.age > 3.2) { w.material.opacity = 0; continue; }
      w.userData.age += dt;
      const a = w.userData.age;
      const s = 5 + a * 17;
      w.scale.set(s, s, 1);
      w.material.opacity = 0.55 * Math.max(0, 1 - a / 3.2);
    }
    props.waveArm.rotation.z = -0.5 + Math.sin(t * 5) * 0.35;
    if (veg.windsock) veg.windsock.rotation.y = 0.7 + Math.sin(t * 0.6) * 0.25;
  }
  return { update, spawnSpray, spawnWake, setCrewVisible: props.setCrewVisible };
}
