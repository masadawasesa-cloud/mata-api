// props.js — the built things of the world: the home strip and its
// huts, the shore watch post with its crew, the landing-zone rings and
// their buoys. world.js keeps the land, sea and sky; this file dresses
// the places the missions actually touch.

function buildProps(scene) {
  // --- home strip, huts, shore post, buoys
  const stripMat = new THREE.MeshLambertMaterial({ color: 0x3d4148 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(430, 1.2, 26), stripMat);
  strip.position.copy(WORLD.homeStrip);
  scene.add(strip);
  const paintMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ea });
  for (let i = -5; i <= 5; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(18, 1.5, 1.6), paintMat);
    dash.position.set(ISLE.x + i * 38, ISLE.h + 1.1, ISLE.z);
    scene.add(dash);
  }
  const hutWall = new THREE.MeshLambertMaterial({ color: 0xc9b189 });
  const hutRoof = new THREE.MeshLambertMaterial({ color: 0x8a4a2c });
  function hut(x, z, ry) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), hutWall);
    base.position.y = 4; g.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.5, 6, 4), hutRoof);
    roof.position.y = 11; roof.rotation.y = Math.PI / 4; g.add(roof);
    g.position.set(x, terrainHeight(x, z), z); g.rotation.y = ry;
    scene.add(g);
  }
  hut(ISLE.x - 120, ISLE.z - 120, 0.4);
  hut(ISLE.x + 60, ISLE.z - 150, -0.3);
  hut(ISLE.x + 170, ISLE.z - 110, 0.9);

  // shore watch post: platform on stilts at the volcano shore + one hut
  const post = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 2, 22),
    new THREE.MeshLambertMaterial({ color: 0x9a7c55 }));
  deck.position.y = 7; post.add(deck);
  for (const [sx, sz] of [[-12, -8], [12, -8], [-12, 8], [12, 8]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 9), hutRoof);
    leg.position.set(sx, 2.5, sz); post.add(leg);
  }
  const postHut = new THREE.Mesh(new THREE.BoxGeometry(13, 6.5, 10), hutWall);
  postHut.position.y = 11; post.add(postHut);
  const postRoof = new THREE.Mesh(new THREE.ConeGeometry(10, 4.5, 4), hutRoof);
  postRoof.position.y = 16.5; postRoof.rotation.y = Math.PI / 4; post.add(postRoof);
  // the shore here is a slope, not sea level: lift the whole post so
  // the deck (top at local y 8) clears the ground by ~2.5 m and the
  // crew standing on it are actually visible, not buried in the hill.
  post.position.set(WORLD.shorePost.x + 130,
    terrainHeight(WORLD.shorePost.x + 130, WORLD.shorePost.z + 60) - 5.5,
    WORLD.shorePost.z + 60);
  scene.add(post);

  // the watch crew, waiting on the deck in bright shirts — sortie 3
  // exists because these three need a ride home. One of them waves.
  const crewGroup = new THREE.Group();
  function person(shirt) {
    const p = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.78, 3, 8),
      new THREE.MeshLambertMaterial({ color: shirt }));
    body.position.y = 0.85; p.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7),
      new THREE.MeshLambertMaterial({ color: 0xc9a189 }));
    head.position.y = 1.72; p.add(head);
    return p;
  }
  const crewA = person(0xe86a1e); crewA.position.set(-11.5, 8, -4); crewGroup.add(crewA);
  const crewB = person(0x2a7a8c); crewB.position.set(-11.5, 8, 3); crewGroup.add(crewB);
  const crewC = person(0xd8b13a); crewC.position.set(-8, 8, -8.5); crewGroup.add(crewC);
  const waveArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.85, 0.13),
    new THREE.MeshLambertMaterial({ color: 0xe86a1e }));
  waveArm.position.set(0.45, 1.55, 0); waveArm.rotation.z = -0.5;
  crewA.add(waveArm);
  post.add(crewGroup);
  function setCrewVisible(v) { crewGroup.visible = v; }

  // landing-zone rings on the water + marker buoys
  const rings = [];
  function zoneRing(centre, r) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 7, r, 44),
      new THREE.MeshBasicMaterial({ color: 0xffa63d, transparent: true,
        opacity: 0.55, side: THREE.DoubleSide, fog: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(centre.x, 1.2, centre.z);
    scene.add(ring); rings.push(ring);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0xff7a2a, emissive: 0x903c00 }));
      buoy.position.set(centre.x + Math.cos(a) * r, 1, centre.z + Math.sin(a) * r);
      scene.add(buoy);
    }
  }
  zoneRing(WORLD.shorePost, 230);
  zoneRing(WORLD.homeDock, 260);
  return { hut, setCrewVisible, rings, waveArm };
}
