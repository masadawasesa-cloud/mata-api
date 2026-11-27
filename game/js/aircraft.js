// aircraft.js — the Candra C-2, a fictional survey floatplane modelled on
// the real Cessna 208B Grand Caravan Amphibian, proportion for proportion:
// a slab-sided fuselage extruded from the true side profile (blunt nose,
// stepped windshield, long flat roof, upswept tail cone), six cabin windows
// a side, a strut-braced tapered wing, a tall fin on a long dorsal fillet,
// and two long slender floats whose bows reach the prop arc. The survey
// camera rides in a shallow belly pod. Nose points +Z; the float bottoms
// sit FLOAT_DROP below the origin.

const FLOAT_DROP = 4.35;

function strutBetween(a, b, w, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.55, len), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.lookAt(b);
  return m;
}

function liveryTexture() {
  // one cabin side: six windows, door + cargo-door outlines, panel
  // seams, the orange cheatline and small titles — the surface detail
  // that makes the scale read as a real airframe, not a toy.
  const c = document.createElement('canvas'); c.width = 640; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 640, 96);
  g.fillStyle = '#e86a1e'; g.fillRect(0, 68, 640, 10);
  g.fillStyle = '#18242c';
  for (let i = 0; i < 6; i++) {
    g.beginPath(); g.roundRect(38 + i * 88, 14, 58, 36, 9); g.fill();
  }
  g.strokeStyle = 'rgba(24,36,44,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(566, 8, 62, 78, 6); g.stroke();
  g.strokeStyle = 'rgba(24,36,44,0.35)'; g.lineWidth = 2.5;
  g.beginPath(); g.roundRect(452, 10, 84, 74, 5); g.stroke();   // cargo door
  g.strokeStyle = 'rgba(24,36,44,0.16)'; g.lineWidth = 1.5;    // panel seams
  for (const x of [128, 246, 364, 482]) {
    g.beginPath(); g.moveTo(x, 4); g.lineTo(x, 92); g.stroke();
  }
  g.beginPath(); g.moveTo(0, 58); g.lineTo(640, 58); g.stroke();
  g.fillStyle = 'rgba(24,36,44,0.78)';
  g.font = '700 15px system-ui, sans-serif';
  g.fillText('C A N D R A', 40, 88);
  g.font = '600 10px system-ui, sans-serif';
  g.fillText('PK-CND', 584, 20);
  const t = new THREE.CanvasTexture(c);
  return t;
}

function finDecalTexture() {
  // white CANDRA titles for the orange fin, one per side
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = 'rgba(255,246,238,0.95)';
  g.font = 'italic 700 74px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('CANDRA', 256, 68);
  return new THREE.CanvasTexture(c);
}

function propDiscTexture() {
  // a spinning prop is not a grey plate: a faint wash, three blurred
  // blade streaks and a bright rim where the yellow tips sweep.
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0, 'rgba(14,18,22,0.05)');
  grad.addColorStop(0.75, 'rgba(14,18,22,0.16)');
  grad.addColorStop(0.97, 'rgba(14,18,22,0.05)');
  grad.addColorStop(1, 'rgba(14,18,22,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
  g.fillStyle = 'rgba(12,16,20,0.13)';
  for (let i = 0; i < 3; i++) {
    g.save(); g.translate(128, 128); g.rotate(i / 3 * Math.PI * 2 + 0.4);
    g.beginPath();
    g.moveTo(-7, -18); g.quadraticCurveTo(-13, -80, -5, -122);
    g.quadraticCurveTo(0, -128, 6, -122);
    g.quadraticCurveTo(11, -80, 7, -18); g.closePath(); g.fill();
    g.restore();
  }
  g.strokeStyle = 'rgba(255,196,77,0.40)'; g.lineWidth = 5;
  g.beginPath(); g.arc(128, 128, 121, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(210,222,228,0.30)'; g.lineWidth = 2;
  g.beginPath(); g.arc(128, 128, 126, 0, 7); g.stroke();
  return new THREE.CanvasTexture(c);
}

// Extrude a side profile (shape x = aircraft z, shape y = aircraft y)
// across the body width, with a small bevel so the slab sides get the
// soft pressed-metal edge of the real airframe.
function profileBody(points, width, mat) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) sh.lineTo(points[i][0], points[i][1]);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: width, bevelEnabled: true, bevelThickness: 0.13,
    bevelSize: 0.11, bevelSegments: 2, steps: 1,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);   // shape x (nose +) onto world +Z, depth onto X
  return new THREE.Mesh(geo, mat);
}

function buildAircraft() {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf2f0ea });
  const orange = new THREE.MeshLambertMaterial({ color: 0xc24f08 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2f36 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x14242e, shininess: 160,
    specular: 0xcfe8f2 });

  // --- fuselage: the Caravan silhouette, extruded
  const body = profileBody([
    [5.95, -0.80], [6.28, -0.28], [6.30, 0.35], [5.50, 0.68], [4.50, 1.10],
    [4.15, 1.26], [0.0, 1.30], [-3.20, 1.24], [-5.40, 0.88], [-6.28, 0.45],
    [-6.32, 0.16], [-5.20, -0.20], [-4.40, -0.45], [-1.50, -0.82],
    [2.50, -0.85], [4.80, -0.84],
  ], 1.32, white);
  g.add(body);

  // --- windshield: raked front panes + wrap-around side panes, laid on
  // the profile step with lookAt so the glass hugs the slope.
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 1.30), glass);
  shield.position.set(0, 0.92, 5.02);
  shield.lookAt(0, 1.34, 4.02);
  g.add(shield);
  for (const s of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.95), glass);
    pane.position.set(s * 0.74, 0.80, 4.90);
    pane.rotation.set(-0.40, s * -0.42, 0);
    g.add(pane);
  }
  // cabin window band with the painted cheatline
  const liv = liveryTexture();
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 4.9),
      new THREE.MeshLambertMaterial({ map: liv, transparent: true }));
    strip.position.set(s * 0.80, 0.42, 0.95);
    if (s < 0) strip.rotation.y = Math.PI;
    g.add(strip);
  }

  // --- belly survey pod: long and shallow, tucked against the belly —
  // the Caravan's cargo-pod line, with the camera eye at its rear.
  const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 3.6, 4, 10), white);
  pod.rotation.x = Math.PI / 2;
  pod.scale.set(1.55, 1, 0.85);
  pod.position.set(0, -1.10, 0.2);
  g.add(pod);
  const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.10, 3.4), orange);
  podStripe.position.set(0, -1.16, 0.2);
  g.add(podStripe);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8), glass);
  lens.scale.set(1, 0.62, 1);
  lens.position.set(0, -1.30, -1.45);
  g.add(lens);

  // --- wing: extruded trapezoids, orange tips, two struts a side
  function wingHalfGeo(sign) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -1.15); sh.lineTo(0, 1.15);
    sh.lineTo(sign * 7.9, 0.55); sh.lineTo(sign * 7.9, -0.70); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.38, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 2.0), white);
  fairing.position.set(0, 1.32, 0.85);
  g.add(fairing);
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(wingHalfGeo(s), white);
    half.position.set(0, 1.46, 0.85);
    half.rotation.z = s * 0.045;
    g.add(half);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 1.28), orange);
    tip.position.set(s * 7.93, 1.97, 0.78);
    g.add(tip);
    g.add(strutBetween(new THREE.Vector3(s * 0.70, -0.55, 1.70),
                       new THREE.Vector3(s * 3.5, 1.55, 1.10), 0.15, dark));
    g.add(strutBetween(new THREE.Vector3(s * 0.70, -0.55, -0.10),
                       new THREE.Vector3(s * 3.5, 1.55, 0.40), 0.15, dark));
  }
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  navL.position.set(-8.06, 1.97, 0.78); g.add(navL);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0x35e065 }));
  navR.position.set(8.06, 1.97, 0.78); g.add(navR);

  // --- tail: a tall fin on a long dorsal fillet + a low stabiliser
  const fin = profileBody([
    [-2.60, 1.20], [-4.85, 2.95], [-5.25, 3.15], [-6.10, 3.10],
    [-6.30, 0.55], [-5.20, 0.72], [-3.80, 1.05],
  ], 0.16, orange);
  g.add(fin);
  const finTex = finDecalTexture();
  for (const s of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.72),
      new THREE.MeshBasicMaterial({ map: finTex, transparent: true,
        depthWrite: false }));
    decal.position.set(s * 0.115, 2.42, -5.28);
    decal.rotation.y = s * Math.PI / 2;
    decal.rotation.z = 0.06;
    g.add(decal);
  }
  function stabHalfGeo(sign) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.62); sh.lineTo(0, 0.62);
    sh.lineTo(sign * 2.6, 0.42); sh.lineTo(sign * 2.6, -0.46); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }
  for (const s of [-1, 1]) {
    const stab = new THREE.Mesh(stabHalfGeo(s), white);
    stab.position.set(0, 0.32, -5.95);
    g.add(stab);
  }

  // --- propeller at true scale: a 2.7 m three-blade, not a windmill
  const prop = new THREE.Group();
  const spinnerGeo = new THREE.CylinderGeometry(0.06, 0.44, 1.15, 12);
  spinnerGeo.rotateX(Math.PI / 2);
  const spinner = new THREE.Mesh(spinnerGeo, dark);
  spinner.position.z = 0.35; prop.add(spinner);
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.16, 0); bladeShape.quadraticCurveTo(-0.24, 1.4, -0.10, 2.62);
  bladeShape.quadraticCurveTo(0.02, 2.78, 0.13, 2.62);
  bladeShape.quadraticCurveTo(0.22, 1.3, 0.15, 0); bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.07, bevelEnabled: false });
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeo, dark);
    blade.position.y = 0.28;
    blade.rotation.y = 0.28;
    holder.add(blade);
    const tipY = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.09),
      new THREE.MeshLambertMaterial({ color: 0xffc44d }));
    tipY.position.set(0.02, 2.72, 0.1);
    holder.add(tipY);
    holder.rotation.z = i / 3 * Math.PI * 2;
    prop.add(holder);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.95, 28),
    new THREE.MeshBasicMaterial({ map: propDiscTexture(), transparent: true,
      opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.z = -0.06;
  prop.add(disc);
  prop.scale.set(0.47, 0.47, 0.47);
  prop.position.set(0, 0.02, 6.48);
  g.add(prop);

  // details: the PT6 exhaust stub on the right cheek, antenna, beacon
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.85, 7), dark);
  exhaust.position.set(0.55, -0.88, 5.30);
  exhaust.rotation.z = 0.15; exhaust.rotation.x = 0.9;
  g.add(exhaust);
  const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.36), dark);
  antenna.position.set(0, 1.40, -0.6);
  g.add(antenna);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), beaconMat);
  beacon.position.set(0, 1.36, -3.4);
  g.add(beacon);

  // --- floats: long, slender Wipline lines — bow at the prop arc, stern
  // under the tail, a step behind the centre, three struts a side and
  // spreader bars between them.
  for (const s of [-1, 1]) {
    const f = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.46, 8.2, 10), white);
    hull.rotation.x = Math.PI / 2;
    f.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.10, 8.4), white);
    deck.position.y = 0.42;
    f.add(deck);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.43, 1.6, 10), white);
    bow.rotation.x = Math.PI / 2 - 0.14;
    bow.position.set(0, 0.10, 4.75);
    f.add(bow);
    const stern = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.42, 1.7, 10), white);
    stern.rotation.x = Math.PI / 2 + 0.38;
    stern.position.set(0, 0.26, -4.75);
    f.add(stern);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.28, 0.9), orange);
    step.position.set(0, -0.42, -0.4);
    f.add(step);
    // water rudder at the stern — the little fin the real amphibian
    // steers with on the water, and what the eye expects to find there
    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.55), dark);
    rudder.position.set(0, -0.28, -5.45);
    f.add(rudder);
    f.position.set(s * 1.85, -3.89, 0.7);
    g.add(f);
    // a boarding step rung on the rear strut, the way crews climb up
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.42), dark);
    rung.position.set(s * 1.32, -2.30, -2.45);
    g.add(rung);
    g.add(strutBetween(new THREE.Vector3(s * 0.55, -0.70, 3.40),
                       new THREE.Vector3(s * 1.85, -3.42, 4.30), 0.14, dark));
    g.add(strutBetween(new THREE.Vector3(s * 0.72, -0.75, 0.90),
                       new THREE.Vector3(s * 1.85, -3.42, 1.20), 0.14, dark));
    g.add(strutBetween(new THREE.Vector3(s * 0.72, -0.75, -1.90),
                       new THREE.Vector3(s * 1.85, -3.42, -2.60), 0.14, dark));
  }
  for (const zz of [4.3, -2.6]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.7, 6), dark);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, -3.40, zz);
    g.add(bar);
  }

  return { group: g, prop, disc, beacon };
}
