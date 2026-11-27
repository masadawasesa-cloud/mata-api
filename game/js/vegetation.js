// vegetation.js — everything that grows: four kinds of tree planted
// in groves over canopy-mass discs, the home islet's planting, the
// scattered rocks, and the windsock over the strip. Placement runs on
// its own seeded random, so the island grows the same way every load.

function buildVegetation(scene, hut) {
  // --- vegetation: four kinds, because a volcano island is not one tree
  // repeated — broadleaf canopy trees in the lowlands, palms on the shore,
  // dark pines up the slope, and bushes everywhere between.
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function slopeSpots(count, rMin, rMax, hMin, hMax) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 30) {
      const a = rnd() * Math.PI * 2, r = rMin + rnd() * (rMax - rMin);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h > hMin && h < hMax && Math.abs(terrainHeight(x + 16, z) - h) < 8) out.push([x, h, z]);
    }
    return out;
  }
  // groves: cluster centres first, then scatter members around them —
  // a real island forest is clumps and clearings, not a uniform sprinkle.
  function groveSpots(count, rMin, rMax, hMin, hMax, groves, spread) {
    const centres = slopeSpots(groves, rMin, rMax, hMin, hMax);
    groveSpots.centres = centres;
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 40) {
      const c = centres[(rnd() * centres.length) | 0];
      const x = c[0] + (rnd() + rnd() - 1) * spread, z = c[2] + (rnd() + rnd() - 1) * spread;
      const h = terrainHeight(x, z);
      if (h > hMin && h < hMax && Math.abs(terrainHeight(x + 16, z) - h) < 8) out.push([x, h, z]);
    }
    return out;
  }
  const m4 = new THREE.Matrix4(), eul = new THREE.Euler(), qt = new THREE.Quaternion(),
        sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const greens = [new THREE.Color(0x2e6128), new THREE.Color(0x477a2e),
                  new THREE.Color(0x5c8f36), new THREE.Color(0x26512a)];
  const WHITES = [new THREE.Color(0xffffff)];
  function fillInstances(mesh, spots, place, palette) {
    const pal = palette || greens;
    spots.forEach((sp, i) => {
      place(sp, i);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, pal[(rnd() * pal.length) | 0]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }
  const vegMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2e });

  // broadleaf: trunk + a blob canopy of two spheres, squashed and varied
  const canopySpots = groveSpots(520, 620, 1560, 8, 240, 46, 85);
  const canopyCentres = groveSpots.centres;
  const cTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.9, 5.6, 5), trunkMat, canopySpots.length);
  fillInstances(cTrunks, canopySpots, ([x, h, z]) => {
    const s = 0.9 + rnd() * 1.0;
    pv.set(x, h + 2.6 * s, z); qt.identity(); sv.set(s, s, s);
    m4.compose(pv, qt, sv);
  }, WHITES);
  const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.4, 1), vegMat, canopySpots.length * 3);
  {
    const list = [];
    canopySpots.forEach(([x, h, z]) => {
      const s = 0.9 + rnd() * 1.0;
      list.push([x, h + (5.6 + 2.8) * s, z, s, 0]);
      list.push([x + (rnd() - 0.5) * 4.2, h + (5.6 + 4.6) * s, z + (rnd() - 0.5) * 4.2, s * 0.62, 0]);
      list.push([x + (rnd() - 0.5) * 6.4, h + (5.6 + 1.1) * s, z + (rnd() - 0.5) * 6.4, s * 0.8, 0]);
    });
    fillInstances(canopies, list, ([x, y, z, s]) => {
      pv.set(x, y, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
      sv.set(s * (0.9 + rnd() * 0.3), s * (0.6 + rnd() * 0.26), s * (0.9 + rnd() * 0.3));
      m4.compose(pv, qt, sv);
    });
  }
  // palm crowns: drawn fronds on three crossed planes, so a palm reads
  // as a palm from any side — not an upturned cone.
  function frondTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 128);
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.42;                       // fan of leaf angles
      const droop = 20 + Math.abs(i - 3) * 8;
      const tipX = 128 + Math.sin(a) * 118, tipY = 104 - Math.cos(a) * 58 + droop;
      g.strokeStyle = 'rgba(238,246,232,0.96)';
      g.lineWidth = 7 - Math.abs(i - 3) * 0.8;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(128, 114);
      g.quadraticCurveTo(128 + Math.sin(a) * 62, 106 - Math.cos(a) * 52, tipX, tipY);
      g.stroke();
      g.lineWidth = 2.2;                              // leaflets
      for (let t = 0.3; t < 0.95; t += 0.18) {
        const bx = 128 + Math.sin(a) * 112 * t, by = 112 - Math.cos(a) * 60 * t + droop * t * t;
        g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 9, by + 6); g.stroke();
        g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 9, by + 6); g.stroke();
      }
    }
    return new THREE.CanvasTexture(c);
  }
  function frondGeometry() {
    const parts = [];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.PlaneGeometry(10.5, 5.2).toNonIndexed();
      p.applyMatrix4(new THREE.Matrix4().makeRotationY(i * Math.PI / 3));
      parts.push(p);
    }
    const total = parts.reduce((n, p) => n + p.attributes.position.count, 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3),
          uv = new Float32Array(total * 2);
    let o3 = 0, o2 = 0;
    for (const p of parts) {
      pos.set(p.attributes.position.array, o3);
      nor.set(p.attributes.normal.array, o3);
      uv.set(p.attributes.uv.array, o2);
      o3 += p.attributes.position.array.length;
      o2 += p.attributes.uv.array.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }
  const frondMat = new THREE.MeshLambertMaterial({ map: frondTexture(),
    alphaTest: 0.4, side: THREE.DoubleSide });
  const frondGeo = frondGeometry();

  // palms: a leaning trunk and a frond crown, near the shore
  const palmSpots = slopeSpots(170, 1150, 1620, 3, 42);
  const pTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.42, 7.5, 5), trunkMat, palmSpots.length);
  fillInstances(pTrunks, palmSpots, ([x, h, z], i) => {
    const lean = 0.14 + rnd() * 0.2, la = rnd() * Math.PI * 2;
    pv.set(x, h + 3.4, z);
    eul.set(Math.cos(la) * lean, 0, Math.sin(la) * lean); qt.setFromEuler(eul);
    const s = 0.85 + rnd() * 0.5; sv.set(s, s, s);
    m4.compose(pv, qt, sv);
    palmSpots[i] = [x + Math.sin(la) * lean * 7 * s * 0.5, h + 7.2 * s, z + Math.cos(la) * lean * 7 * s * 0.5, s];
  }, WHITES);
  const pCrowns = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length);
  fillInstances(pCrowns, palmSpots, ([x, y, z, s]) => {
    pv.set(x, y + 0.8, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
    sv.set(s, s, s);
    m4.compose(pv, qt, sv);
  });
  // pines: a lathe-turned two-tier silhouette, darker, higher up
  const pineSpots = slopeSpots(260, 500, 1250, 190, 430);
  const pineProfile = [[0.0, 0.0], [3.9, 0.5], [4.3, 1.7], [2.1, 3.3], [3.0, 4.5],
    [3.2, 5.9], [1.3, 7.7], [1.9, 8.9], [1.8, 10.1], [0.6, 11.9], [0.0, 13.2]]
    .map(p => new THREE.Vector2(p[0], p[1]));
  const pines = new THREE.InstancedMesh(new THREE.LatheGeometry(pineProfile, 7),
    new THREE.MeshLambertMaterial({ color: 0x274d24 }), pineSpots.length);
  fillInstances(pines, pineSpots, ([x, h, z]) => {
    const s = 0.85 + rnd() * 0.8;
    pv.set(x, h - 0.3, z); qt.identity(); sv.set(s, s, s);
    m4.compose(pv, qt, sv);
  });
  // bushes: low blobs filling the gaps
  const bushSpots = groveSpots(700, 500, 1650, 4, 210, 60, 110);
  const bushCentres = groveSpots.centres;
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 0), vegMat, bushSpots.length);
  fillInstances(bushes, bushSpots, ([x, h, z]) => {
    const s = 0.8 + rnd() * 1.4;
    pv.set(x, h + 0.7 * s, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
    sv.set(s, s * 0.7, s);
    m4.compose(pv, qt, sv);
  });

  // canopy-mass discs under each grove: from two kilometres up, a forest
  // reads as dark green mass, not individual trees — the discs carry the
  // mass, the instanced trees on top carry the texture.
  function groveDisc(cx, cz, r, color, opacity) {
    const geo = new THREE.RingGeometry(0.01, r, 22, 4);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainHeight(cx + pos.getX(i), cz + pos.getZ(i)) + 0.7);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      color, transparent: true, opacity, depthWrite: false }));
    m.position.set(cx, 0, cz);
    m.renderOrder = 1;
    scene.add(m);
  }
  for (const [x, , z] of canopyCentres) {
    groveDisc(x, z, 100, 0x24511f, 0.8);
    groveDisc(x, z, 55, 0x1c451b, 0.85);
  }
  for (const [x, , z] of bushCentres) groveDisc(x, z, 115, 0x33632a, 0.5);

  // --- the home islet, dressed: planting around the strip (kept clear
  // of the shelf), crates and drums by the huts, and a windsock that
  // swings over the strip end.
  let windsock = null;
  function isletSpots(count, hMin, hMax) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 40) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (ISLE.r + 40);
      const x = ISLE.x + Math.cos(a) * r, z = ISLE.z + Math.sin(a) * r;
      const lx = x - ISLE.x, lz = z - ISLE.z;
      if (Math.abs(lx) < 285 && Math.abs(lz) < 95) continue;
      const h = terrainHeight(x, z);
      if (h > hMin && h < hMax) out.push([x, h, z]);
    }
    return out;
  }
  const islePalms = isletSpots(26, 2, 20);
  const ipTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.42, 7.5, 5), trunkMat, islePalms.length);
  fillInstances(ipTrunks, islePalms, ([x, h, z], i) => {
    const lean = 0.14 + rnd() * 0.2, la = rnd() * Math.PI * 2;
    pv.set(x, h + 3.4, z);
    eul.set(Math.cos(la) * lean, 0, Math.sin(la) * lean); qt.setFromEuler(eul);
    const s = 0.85 + rnd() * 0.5; sv.set(s, s, s);
    m4.compose(pv, qt, sv);
    islePalms[i] = [x + Math.sin(la) * lean * 7 * s * 0.5, h + 7.2 * s, z + Math.cos(la) * lean * 7 * s * 0.5, s];
  }, WHITES);
  const ipCrowns = new THREE.InstancedMesh(frondGeo, frondMat, islePalms.length);
  fillInstances(ipCrowns, islePalms, ([x, y, z, s]) => {
    pv.set(x, y + 0.8, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
    sv.set(s, s, s);
    m4.compose(pv, qt, sv);
  });
  const isleCanopy = isletSpots(24, 6, 24);
  const icTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.9, 5.6, 5), trunkMat, isleCanopy.length);
  fillInstances(icTrunks, isleCanopy, ([x, h, z]) => {
    const s = 0.9 + rnd() * 1.0;
    pv.set(x, h + 2.6 * s, z); qt.identity(); sv.set(s, s, s);
    m4.compose(pv, qt, sv);
  }, WHITES);
  const icBlobs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.4, 1), vegMat, isleCanopy.length * 2);
  {
    const list = [];
    isleCanopy.forEach(([x, h, z]) => {
      const s = 0.9 + rnd() * 1.0;
      list.push([x, h + (5.6 + 2.8) * s, z, s, 0]);
      list.push([x + (rnd() - 0.5) * 4.2, h + (5.6 + 4.6) * s, z + (rnd() - 0.5) * 4.2, s * 0.62, 0]);
    });
    fillInstances(icBlobs, list, ([x, y, z, s]) => {
      pv.set(x, y, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
      sv.set(s * (0.9 + rnd() * 0.3), s * 0.74, s * (0.9 + rnd() * 0.3));
      m4.compose(pv, qt, sv);
    });
  }
  const isleBushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 0), vegMat, 46);
  fillInstances(isleBushes, isletSpots(46, 2, 24), ([x, h, z]) => {
    const s = 0.8 + rnd() * 1.4;
    pv.set(x, h + 0.7 * s, z); eul.set(0, rnd() * 3, 0); qt.setFromEuler(eul);
    sv.set(s, s * 0.7, s);
    m4.compose(pv, qt, sv);
  });
  hut(ISLE.x - 40, ISLE.z + 150, 0.2);
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x9a7c55 });
  for (const [cx, cz, ry] of [[118, -64, 0.3], [122, -58, 1.1], [119, -61, 0.7]]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), crateMat);
    crate.position.set(ISLE.x + cx, ISLE.h + 1.2 + (ry > 1 ? 2.4 : 0), ISLE.z + cz);
    crate.rotation.y = ry;
    scene.add(crate);
  }
  for (const [bx, bz, col] of [[132, -52, 0x7a3b2a], [136, -50, 0x2a5a6a]]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.1, 10),
      new THREE.MeshLambertMaterial({ color: col }));
    drum.position.set(ISLE.x + bx, ISLE.h + 1.05, ISLE.z + bz);
    scene.add(drum);
  }
  {
    windsock = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6),
      new THREE.MeshLambertMaterial({ color: 0xd8d8d2 }));
    pole.position.y = 3.75; windsock.add(pole);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.6, 8),
      new THREE.MeshLambertMaterial({ color: 0xe86a1e }));
    sock.rotation.z = Math.PI / 2;
    sock.position.set(1.45, 7.1, 0);
    windsock.add(sock);
    windsock.position.set(ISLE.x - 195, ISLE.h, ISLE.z + 46);
    scene.add(windsock);
  }

  // scattered rocks on the bare slopes — the mountain's bones showing through
  const rockSpots = slopeSpots(130, 350, 1500, 50, 570);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), rockSpots.length);
  fillInstances(rocks, rockSpots, ([x, h, z]) => {
    const s = 1.4 + rnd() * 4.4;
    pv.set(x, h + s * 0.2, z);
    eul.set(rnd() * 3, rnd() * 3, rnd() * 3); qt.setFromEuler(eul);
    sv.set(s, s * (0.6 + rnd() * 0.5), s);
    m4.compose(pv, qt, sv);
    rocks.setColorAt(0, new THREE.Color(0x6e675e)); // placeholder, real colours below
  });
  rockSpots.forEach((_, i) => {
    const c = new THREE.Color(0x6e675e).offsetHSL(0, 0, (rnd() - 0.5) * 0.09);
    rocks.setColorAt(i, c);
  });
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  return { windsock };
}
