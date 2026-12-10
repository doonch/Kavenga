/**
 * Sculpted Polynesian Landmarks, Crafts & Island Shore Props Builder.
 * Replaces simple primitive placeholders across detailed islands and Walkable Shore scenes
 * while staying reusable by the standalone Asset Debug Viewer.
 */

import * as THREE from 'three';
import {
  createGiantPearlShellGroup,
  createGiantPearlValveGeometry,
  createHippedRoofGeometry,
} from './IslandSculptToolkit.js';
import {
  applyBasaltMaterialTextures,
  applyCoralSandMaterialTextures,
  applyThatchMaterialTextures,
  applyTimberMaterialTextures,
  applyWovenPandanusMaterialTextures,
} from './ProceduralTextures.js';

export function makeStoneRockGeometry(radius = 0.35, seed = 0) {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const jitter =
      0.86 +
      0.24 *
        Math.sin(x * 5.2 + seed * 1.7 + z * 3.1) *
        Math.cos(y * 4.4 - seed * 0.9);
    pos.setXYZ(i, x * jitter, y * jitter * 0.72, z * jitter);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFlameGroup(trackMat, scale = 1.0) {
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  const outerMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff7e26, side: THREE.DoubleSide }),
    0.92
  );
  const coreMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe48a }),
    0.96
  );

  // Teardrop curved outer flame tongues
  const ptsOuter = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.11, 0.05),
    new THREE.Vector2(0.135, 0.14),
    new THREE.Vector2(0.082, 0.27),
    new THREE.Vector2(0.028, 0.39),
    new THREE.Vector2(0.001, 0.45),
  ];
  const outerGeo = new THREE.LatheGeometry(ptsOuter, 9);
  const mainTongue = new THREE.Mesh(outerGeo, outerMat);
  grp.add(mainTongue);

  for (const [rx, rz, ox, oz, sc] of [
    [0.18, 0.14, 0.045, 0.02, 0.72],
    [-0.16, -0.18, -0.04, -0.025, 0.65],
  ]) {
    const wisp = new THREE.Mesh(outerGeo, outerMat);
    wisp.scale.setScalar(sc);
    wisp.position.set(ox, 0.02, oz);
    wisp.rotation.set(rx, 0, rz);
    grp.add(wisp);
  }

  const ptsCore = [
    new THREE.Vector2(0.001, 0.02),
    new THREE.Vector2(0.068, 0.07),
    new THREE.Vector2(0.052, 0.17),
    new THREE.Vector2(0.015, 0.27),
    new THREE.Vector2(0.001, 0.31),
  ];
  const core = new THREE.Mesh(new THREE.LatheGeometry(ptsCore, 8), coreMat);
  grp.add(core);

  return grp;
}

/**
 * 1. Kiritimati — Giant Fluted White & Jade Tridacna Clam-Shell Sanctuary Altar
 */
export function createSculptedTridacnaAltarGroup(trackMat) {
  const grp = new THREE.Group();

  const plinthMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.88 }),
      { bumpScale: 0.24 }
    )
  );
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.38, 0.34, 12),
    plinthMat
  );
  plinth.position.y = 0.17;
  plinth.receiveShadow = true;
  grp.add(plinth);

  const clam = createGiantPearlShellGroup(trackMat, {
    mode: 'open_pearl',
    pearlType: 'cream',
    tridacnaPalette: true,
    scale: 1.5,
    openAngleRad: 0.74,
  });
  clam.group.position.y = 0.32;
  grp.add(clam.group);
  grp.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 1.32 }];

  return { group: grp, clam };
}

/**
 * 2. Mo'orea — Twin Carved Dugout Tamanu Vaka Hulls on Notched Timber Cradles
 */
export function createCarvedHullPairGroup(trackMat) {
  const grp = new THREE.Group();
  const hullMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x9b5a2e, roughness: 0.72 }),
      { bumpScale: 0.22 }
    )
  );
  const gunwaleMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x5c3418, roughness: 0.8 }),
      { bumpScale: 0.24 }
    )
  );
  const cradleMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x6b4527, roughness: 0.86 }),
      { bumpScale: 0.26 }
    )
  );

  // Build curved lofted dugout hull along Z (-3.4 to +3.4) with upturned manu finials
  const zSegs = 24;
  const rSegs = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= zSegs; i += 1) {
    const t = i / zSegs; // 0..1
    const u = t * 2.0 - 1.0; // -1..+1
    const z = u * 3.35;
    const beam = Math.max(0.025, 0.34 * Math.pow(1.0 - Math.pow(Math.abs(u), 1.85), 0.75));
    const depth = Math.max(0.035, 0.36 * Math.pow(1.0 - Math.pow(Math.abs(u), 2.1), 0.72));
    // Upturned carved prow & stern sweep
    const sheerLift = 0.42 * Math.pow(Math.max(0.0, Math.abs(u) - 0.55) / 0.45, 1.85);

    for (let j = 0; j < rSegs; j += 1) {
      const ang = (j / rSegs) * Math.PI * 2.0;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const x = sinA * beam;
      // Flatten deck top slightly, deepen U-hull keel below
      const yLocal = cosA > 0.2 ? depth * 0.22 : cosA * depth;
      positions.push(x, yLocal + sheerLift, z);
      const uvU = Math.abs(2.0 * (j / rSegs) - 1.0) * 1.5;
      uvs.push(uvU, t * 4.0);
    }
  }

  for (let i = 0; i < zSegs; i += 1) {
    for (let j = 0; j < rSegs; j += 1) {
      const jn = (j + 1) % rSegs;
      const a = i * rSegs + j;
      const b = i * rSegs + jn;
      const c = (i + 1) * rSegs + j;
      const d = (i + 1) * rSegs + jn;
      indices.push(a, c, d, a, d, b);
    }
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hullGeo.setIndex(indices);
  hullGeo.computeVertexNormals();

  const prowFinialGeo = new THREE.BoxGeometry(0.09, 0.34, 0.28);

  for (const hxOff of [-0.78, 0.78]) {
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.set(hxOff, 0.56, 0.5);
    hull.castShadow = true;
    grp.add(hull);

    // Carved upright manu prow & stern crests
    for (const endZ of [-2.82, 3.82]) {
      const manu = new THREE.Mesh(prowFinialGeo, gunwaleMat);
      manu.position.set(hxOff, 1.08, endZ);
      manu.rotation.x = endZ < 0 ? 0.35 : -0.35;
      grp.add(manu);
    }
  }

  // Twin notched crossbeam cradles & kiato lashing beams (deep timber cribbing resists beach slope gaps)
  for (const cz of [-1.25, 1.85]) {
    const sleeper = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 3.2, 0.24),
      cradleMat
    );
    sleeper.position.set(0, -1.35, cz);
    grp.add(sleeper);

    const kiato = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 2.1, 6),
      cradleMat
    );
    kiato.rotation.z = Math.PI * 0.5;
    kiato.position.set(0, 0.72, cz);
    grp.add(kiato);
  }

  grp.userData.solidColliders = [
    { shape: 'box', x: 0.0, z: 0.5, hx: 1.18, hz: 3.32 },
  ];

  return { group: grp };
}

/**
 * 3. Huahine / Mo'orea — Sculpted Woven Pandanus Sail Rack & Billowing Sail Cloth
 */
export function createPandanusSailFrameGroup(
  trackMat,
  { sailColorHex = 0xe8cb88, width = 2.4, height = 1.48, arched = true } = {}
) {
  const grp = new THREE.Group();
  const timberMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x6b4728, roughness: 0.86 }),
      { bumpScale: 0.26 }
    )
  );
  const lashingMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xc29e68, roughness: 0.9 }),
      { bumpScale: 0.2 }
    )
  );
  const sailMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: sailColorHex,
        roughness: 0.78,
        side: THREE.DoubleSide,
      }),
      { bumpScale: 0.22 }
    )
  );

  // Twin carved upright Aito posts + horizontal hanging spar + lower tension pole (planted deep into sloped banks)
  const postH = height + 0.88;
  const postSkirt = 1.1;
  for (const px of [-width * 0.52, width * 0.52]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.078, postH + postSkirt, 7),
      timberMat
    );
    post.position.set(px, (postH - postSkirt) * 0.5, 0);
    post.castShadow = true;
    grp.add(post);

    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.024, 5, 10),
      lashingMat
    );
    lash.position.set(px, postH - 0.14, 0);
    grp.add(lash);
  }

  const topSpar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, width * 1.16, 7),
    timberMat
  );
  topSpar.rotation.z = Math.PI * 0.5;
  topSpar.position.set(0, postH - 0.14, 0);
  topSpar.castShadow = true;
  grp.add(topSpar);

  // Curved crab-claw / draped woven pandanus sail cloth (subdivided billowing sheet)
  const segX = 14;
  const segY = 10;
  const clothGeo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = clothGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5); // -1..+1
    const ny = (y + height * 0.5) / height; // 0 (bottom) .. 1 (top)
    const belly = Math.sin(ny * Math.PI) * Math.cos(nx * Math.PI * 0.42) * 0.18;
    const scallop = arched ? (1.0 - ny) * 0.16 * (1.0 - nx * nx) : 0.0;
    const taperX = arched ? x * (0.76 + 0.24 * ny) : x;
    pos.setXYZ(i, taperX, y + scallop, belly);
  }
  clothGeo.computeVertexNormals();

  const clothMesh = new THREE.Mesh(clothGeo, sailMat);
  clothMesh.position.set(0, postH - 0.16 - height * 0.5, 0.03);
  clothMesh.castShadow = true;
  grp.add(clothMesh);
  grp.userData.solidColliders = [
    { shape: 'box', x: 0.0, z: 0.0, hx: width * 0.54, hz: 0.25 },
  ];

  return { group: grp, sailMat, clothMesh };
}

/**
 * 4. Mo'orea — Carved Basalt Sail-Dyeing Vats (LatheGeometry Basins + Stirring Paddles)
 */
export function createSailDyeVatsCluster(
  trackMat,
  vatColors = [0xb83227, 0xd9a441, 0x2ea89c],
  ringRadius = 1.15
) {
  const grp = new THREE.Group();
  const basaltMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3b3938, roughness: 0.9 })
    )
  );
  const paddleMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x734a27, roughness: 0.82 }),
      { bumpScale: 0.22 }
    )
  );

  // Carved thick-walled stone basin profile (outer rounded belly -> wide rim -> deep hollow interior)
  const vatProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.55, 0.24),
    new THREE.Vector2(0.58, 0.48),
    new THREE.Vector2(0.54, 0.62),
    new THREE.Vector2(0.45, 0.63),
    new THREE.Vector2(0.43, 0.52),
    new THREE.Vector2(0.37, 0.18),
    new THREE.Vector2(0.001, 0.14),
  ];
  const vatGeo = new THREE.LatheGeometry(vatProfile, 16);
  const liquidGeo = new THREE.CircleGeometry(0.425, 18);
  const stickGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.88, 6);

  for (let v = 0; v < vatColors.length; v += 1) {
    const ang = (v / vatColors.length) * Math.PI * 2.0 + 0.35;
    const vx = Math.cos(ang) * ringRadius;
    const vz = Math.sin(ang) * ringRadius;

    const vatUnit = new THREE.Group();
    vatUnit.position.set(vx, 0, vz);

    const basin = new THREE.Mesh(vatGeo, basaltMat);
    basin.castShadow = true;
    basin.receiveShadow = true;
    vatUnit.add(basin);

    const dyePool = new THREE.Mesh(
      liquidGeo,
      trackMat(
        new THREE.MeshStandardMaterial({
          color: vatColors[v],
          roughness: 0.2,
          metalness: 0.12,
        })
      )
    );
    dyePool.rotation.x = -Math.PI * 0.5;
    dyePool.position.y = 0.51;
    vatUnit.add(dyePool);

    const paddle = new THREE.Mesh(stickGeo, paddleMat);
    paddle.position.set(0.16, 0.58, 0.1);
    paddle.rotation.set(0.24, 0.0, -0.34);
    vatUnit.add(paddle);

    grp.add(vatUnit);
  }

  return { group: grp };
}

/**
 * 5. Hiva Oa — Sculpted Red-Tuff Marquesan Tiki Statue & Quarry Block
 */
export function createMarquesanTikiSculpture(redTuffMat, basaltMat, scale = 1.0) {
  const tiki = new THREE.Group();
  tiki.scale.setScalar(scale);

  // Two-stepped dark basalt paepae pedestal
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.38, 1.92), basaltMat);
  base1.position.y = 0.19;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 1.52), basaltMat);
  base2.position.y = 0.52;
  tiki.add(base1, base2);

  // Stout crouched legs
  const legGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.62, 8);
  for (const lx of [-0.34, 0.34]) {
    const leg = new THREE.Mesh(legGeo, redTuffMat);
    leg.position.set(lx, 0.94, 0.06);
    tiki.add(leg);
  }

  // Broad carved torso with chest relief & waist belt
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.62, 1.05, 8),
    redTuffMat
  );
  torso.scale.set(1.06, 1.0, 0.86);
  torso.position.y = 1.7;
  tiki.add(torso);

  // Bent Marquesan arms & symmetric three-fingered belly hands
  const upperArmGeo = new THREE.BoxGeometry(0.2, 0.58, 0.24);
  const forearmGeo = new THREE.BoxGeometry(0.46, 0.2, 0.22);
  for (const side of [-1, 1]) {
    const uArm = new THREE.Mesh(upperArmGeo, redTuffMat);
    uArm.position.set(side * 0.62, 1.84, 0.08);
    uArm.rotation.z = side * 0.12;
    const fArm = new THREE.Mesh(forearmGeo, redTuffMat);
    fArm.position.set(side * 0.36, 1.48, 0.44);
    fArm.rotation.y = -side * 0.28;
    tiki.add(uArm, fArm);
  }

  // Broad sculpted block-head with overhanging brow, wide Mata goggle eyes, carved nose & mouth
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.62, 1.24, 8),
    redTuffMat
  );
  head.scale.set(1.04, 1.0, 0.92);
  head.position.y = 2.86;
  tiki.add(head);

  const browRidge = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.2, 0.28),
    redTuffMat
  );
  browRidge.position.set(0, 3.24, 0.48);
  tiki.add(browRidge);

  const eyeRimGeo = new THREE.TorusGeometry(0.2, 0.058, 6, 12);
  const eyePupilGeo = new THREE.SphereGeometry(0.11, 8, 8);
  for (const ex of [-0.26, 0.26]) {
    const rim = new THREE.Mesh(eyeRimGeo, basaltMat);
    rim.position.set(ex, 2.98, 0.56);
    const pupil = new THREE.Mesh(eyePupilGeo, redTuffMat);
    pupil.scale.set(1.0, 0.72, 0.5);
    pupil.position.set(ex, 2.98, 0.55);
    tiki.add(rim, pupil);
  }

  // Flared flat Marquesan nose + wide grinning lip slot + stepped ear flanges
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.2), redTuffMat);
  nose.position.set(0, 2.74, 0.58);
  const mouthOuter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.14), basaltMat);
  mouthOuter.position.set(0, 2.46, 0.56);
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.16), redTuffMat);
  tongue.position.set(0, 2.46, 0.57);
  tiki.add(nose, mouthOuter, tongue);

  const earGeo = new THREE.BoxGeometry(0.14, 0.56, 0.24);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, redTuffMat);
    ear.position.set(side * 0.72, 2.84, 0.02);
    tiki.add(ear);
  }

  tiki.userData.solidColliders = [
    { shape: 'box', x: 0.0, z: 0.0, hx: 0.94, hz: 0.94 },
  ];

  return tiki;
}

export function createQuarriedTikiBlockGroup(redTuffMat, basaltMat) {
  const grp = new THREE.Group();
  // Rough quarried basalt/tuff bed slab + partially carved recumbent Tiki emerging from stone
  const roughBed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 4.05), redTuffMat);
  roughBed.position.y = 0.36;
  grp.add(roughBed);

  const emerging = createMarquesanTikiSculpture(redTuffMat, basaltMat, 0.78);
  delete emerging.userData.solidColliders;
  emerging.rotation.x = -Math.PI * 0.5;
  emerging.position.set(0, 0.64, -1.32);
  grp.add(emerging);
  grp.userData.solidColliders = [
    { shape: 'box', x: 0.0, z: 0.0, hx: 0.92, hz: 2.04 },
  ];
  return { group: grp };
}

/**
 * 6. Rangiroa — Lagoon Pearl-Oyster Longlines (Sennit Lines, Carved Floats & Shell Baskets)
 */
export function createPearlLineClusterGroup(trackMat, rows = 3, cols = 6) {
  const grp = new THREE.Group();
  const ropeMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xb6925c, roughness: 0.9 }),
      { bumpScale: 0.2 }
    )
  );
  const floatMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xe6eadb, roughness: 0.56 }),
      { bumpScale: 0.14 }
    )
  );
  const woodBandMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.85 }),
      { bumpScale: 0.22 }
    )
  );
  const valveGeo = createGiantPearlValveGeometry({ radius: 0.26, dishDepth: 0.06, thickness: 0.022 });
  const shellMat = trackMat(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2 })
  );

  // Double-cone carved spindle buoy profile
  const floatGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -0.22),
      new THREE.Vector2(0.14, -0.06),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.001, 0.22),
    ],
    10
  );
  floatGeo.rotateZ(Math.PI * 0.5);

  const colSpacing = 2.6;
  const rowSpacing = 3.4;
  const midRow = (rows - 1) * 0.5;

  for (let r = 0; r < rows; r += 1) {
    const rx = (r - midRow) * rowSpacing;
    const pts = [];
    for (let c = 0; c < cols; c += 1) {
      const cz = c * colSpacing;
      const fx = rx;
      const fy = 0.24;
      pts.push(new THREE.Vector3(fx, fy - 0.04, cz));

      const buoy = new THREE.Mesh(floatGeo, floatMat);
      buoy.position.set(fx, fy, cz);
      buoy.rotation.y = (r + c) * 0.45;
      grp.add(buoy);

      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.05, 10),
        woodBandMat
      );
      band.rotation.z = Math.PI * 0.5;
      band.position.set(fx, fy, cz);
      band.rotation.y = buoy.rotation.y;
      grp.add(band);

      // Hanging pearl oyster tether dipping below surface
      const drop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.34, 5),
        ropeMat
      );
      drop.position.set(fx, fy - 0.18, cz);
      grp.add(drop);

      const oyster = new THREE.Mesh(valveGeo, shellMat);
      oyster.position.set(fx, fy - 0.36, cz - 0.08);
      oyster.rotation.set(Math.PI * 0.42, c * 0.8, 0);
      grp.add(oyster);
    }

    const lineCurve = new THREE.CatmullRomCurve3(pts);
    const lineMesh = new THREE.Mesh(
      new THREE.TubeGeometry(lineCurve, cols * 4, 0.025, 5, false),
      ropeMat
    );
    grp.add(lineMesh);

    // Seabed mooring anchor lines at both ends of each floating longline
    for (const endZ of [0.0, (cols - 1) * colSpacing]) {
      const anchorLine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 2.8, 5),
        ropeMat
      );
      anchorLine.position.set(rx, -1.2, endZ);
      grp.add(anchorLine);
    }
  }

  return { group: grp };
}

/**
 * 7. Ua Pou — Paired Tapered Bleached Whale-Jawbone Archway
 */
export function createWhaleJawArchGroup(trackMat) {
  const grp = new THREE.Group();
  const boneMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xf1ebd8, roughness: 0.64 }),
      { bumpScale: 0.16 }
    )
  );
  const stoneMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3b3836, roughness: 0.92 }),
      { bumpScale: 0.36 }
    )
  );
  const lashMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x9b7444, roughness: 0.88 }),
      { bumpScale: 0.22 }
    )
  );

  for (const side of [-1, 1]) {
    // Basalt anchorage stone socket
    const socket = new THREE.Mesh(makeStoneRockGeometry(0.45, side + 2), stoneMat);
    socket.position.set(side * 1.85, 0.22, 0);
    grp.add(socket);

    const pts = [
      new THREE.Vector3(side * 1.82, 0.15, 0.0),
      new THREE.Vector3(side * 1.65, 1.15, 0.06),
      new THREE.Vector3(side * 1.12, 2.02, 0.04),
      new THREE.Vector3(side * 0.42, 2.48, 0.0),
      new THREE.Vector3(-side * 0.08, 2.58, -0.02),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.16, 7, false);
    const pos = tubeGeo.attributes.position;
    // Taper radius gently from thick jaw root toward graceful apex tip
    for (let i = 0; i < pos.count; i += 1) {
      const ringIdx = Math.floor(i / 8);
      const t = Math.min(1.0, ringIdx / 18);
      const cPt = curve.getPointAt(t);
      const taper = 1.18 - 0.68 * t;
      pos.setXYZ(
        i,
        cPt.x + (pos.getX(i) - cPt.x) * taper,
        cPt.y + (pos.getY(i) - cPt.y) * taper,
        cPt.z + (pos.getZ(i) - cPt.z) * taper
      );
    }
    tubeGeo.computeVertexNormals();
    const mandible = new THREE.Mesh(tubeGeo, boneMat);
    mandible.castShadow = true;
    grp.add(mandible);
  }

  // Lashed sennit collar at apex crossing
  const apexLash = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.045, 6, 12),
    lashMat
  );
  apexLash.position.set(0, 2.55, 0);
  apexLash.rotation.y = Math.PI * 0.5;
  grp.add(apexLash);
  grp.userData.solidColliders = [
    { shape: 'circle', x: -1.85, z: 0.0, r: 0.5 },
    { shape: 'circle', x: 1.85, z: 0.0, r: 0.5 },
  ];

  return { group: grp };
}

/**
 * 8. Huahine — Stacked Basalt Boulder Maeva Fish Weir (V-Funnel + Stone Pen)
 */
export function createBasaltFishWeirGroup(trackMat) {
  const grp = new THREE.Group();
  const stoneMatA = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.94 }),
      { bumpScale: 0.38 }
    )
  );
  const stoneMatB = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x4c4a46, roughness: 0.92 }),
      { bumpScale: 0.36 }
    )
  );
  const stakeMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.88 }),
      { bumpScale: 0.22 }
    )
  );

  const rockGeos = [
    makeStoneRockGeometry(0.28, 1),
    makeStoneRockGeometry(0.32, 3),
    makeStoneRockGeometry(0.24, 7),
  ];

  const weirColliders = [];
  // Two diverging stone funnel arms
  for (const armSign of [-1, 1]) {
    for (let s = 0; s < 14; s += 1) {
      const t = s / 13;
      const rx = -5.0 + t * 5.2;
      const rz = armSign * (2.6 - t * 1.9);
      const rock = new THREE.Mesh(
        rockGeos[(s + (armSign > 0 ? 1 : 0)) % 3],
        s % 2 === 0 ? stoneMatA : stoneMatB
      );
      rock.position.set(rx, 0.08 + (s % 2) * 0.04, rz);
      rock.scale.set(1.25, 0.78, 1.05);
      rock.rotation.y = s * 0.9;
      grp.add(rock);
      if (s % 2 === 0) weirColliders.push({ shape: 'circle', x: rx, z: rz, r: 0.42 });
    }
  }

  // Circular catchment stone ring at apex + bamboo guide stakes
  for (let p = 0; p < 12; p += 1) {
    const ang = -Math.PI * 0.78 + (p / 11) * (Math.PI * 1.56);
    const px = 0.9 + Math.cos(ang) * 0.92;
    const pz = Math.sin(ang) * 0.92;
    const rock = new THREE.Mesh(rockGeos[p % 3], p % 2 === 0 ? stoneMatA : stoneMatB);
    rock.position.set(px, 0.1, pz);
    rock.scale.set(1.1, 0.85, 1.1);
    rock.rotation.y = p * 1.1;
    grp.add(rock);
    if (p % 2 === 0) weirColliders.push({ shape: 'circle', x: px, z: pz, r: 0.4 });

    if (p % 3 === 0) {
      const stake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 0.95, 5),
        stakeMat
      );
      stake.position.set(px, 0.45, pz);
      grp.add(stake);
    }
  }
  grp.userData.solidColliders = weirColliders;

  return { group: grp };
}

/**
 * 9. Shared — Carved Aito Kukui Torch with Woven Basket Cup & Multi-Tongue Flame
 */
export function createKukuiTorchGroup(trackMat, { height = 1.65 } = {}) {
  const grp = new THREE.Group();
  const poleMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.88 }),
      { bumpScale: 0.24 }
    )
  );
  const cupMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x7d5834, roughness: 0.9 }),
      { bumpScale: 0.24 }
    )
  );
  const emberMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x2a1812,
        emissive: 0xff5a18,
        emissiveIntensity: 0.65,
        roughness: 0.9,
      }),
      { bumpScale: 0.32 }
    )
  );

  // Flared bamboo/aito post with lashed node rings
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.068, height, 7),
    poleMat
  );
  pole.position.y = height * 0.5;
  pole.castShadow = true;
  grp.add(pole);

  const cupProfile = [
    new THREE.Vector2(0.05, 0.0),
    new THREE.Vector2(0.11, 0.08),
    new THREE.Vector2(0.16, 0.2),
    new THREE.Vector2(0.135, 0.21),
    new THREE.Vector2(0.08, 0.09),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 9), cupMat);
  cup.position.y = height - 0.05;
  grp.add(cup);

  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), emberMat);
  coals.scale.set(1.0, 0.55, 1.0);
  coals.position.y = height + 0.12;
  grp.add(coals);

  const flame = createSculptedFlameGroup(trackMat, 0.72);
  flame.position.y = height + 0.14;
  grp.add(flame);
  grp.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.3 }];

  return { group: grp, flame };
}

/**
 * 10. Shared — Sculpted Chamfered Basalt Standing Stone (Ofai Backrest Stela)
 */
export function createCarvedStandingStoneGroup(
  trackMat,
  { width = 0.44, height = 1.18, depth = 0.28, colorHex = 0x3b3a3c } = {}
) {
  const sCol = new THREE.Color(colorHex);
  const sHsl = {};
  sCol.getHSL(sHsl);
  const mat = trackMat(
    (sHsl.l > 0.56 ? applyCoralSandMaterialTextures : applyBasaltMaterialTextures)(
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9 }),
      { bumpScale: sHsl.l > 0.56 ? 0.24 : 0.36 }
    )
  );
  // Tapered octagonal/chamfered monolithic stone slab (wider sturdy base rooted -0.35m underground -> beveled top)
  const skirt = 0.35;
  const totalH = height + skirt;
  const geo = new THREE.CylinderGeometry(0.42, 0.58, totalH, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i) + (height - skirt) * 0.5;
    const z = pos.getZ(i);
    const topPinch = y > height * 0.85 ? 0.84 : 1.0;
    pos.setXYZ(i, x * width * topPinch, y, z * depth);
  }
  geo.computeVertexNormals();
  const stone = new THREE.Mesh(geo, mat);
  stone.castShadow = true;
  stone.receiveShadow = true;
  stone.userData.solidColliders = [
    { shape: 'circle', x: 0.0, z: 0.0, r: Math.max(width, depth) * 0.58 },
  ];
  return { group: stone, mesh: stone };
}

/**
 * 11. Shared — Village Coral-Stone Hearth Ring with Charred Logs & Multi-Tongue Flame
 */
export function createVillageHearthGroup(trackMat, { scale = 1.0 } = {}) {
  const grp = new THREE.Group();
  grp.scale.setScalar(scale);

  const stoneMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xbab09c, roughness: 0.92 }),
      { bumpScale: 0.28 }
    )
  );
  const logMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3a2518, roughness: 0.92 }),
      { bumpScale: 0.26 }
    )
  );
  const ashMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x2c1b15,
        emissive: 0xff4e14,
        emissiveIntensity: 0.55,
        roughness: 0.95,
      }),
      { bumpScale: 0.34 }
    )
  );

  const hearthBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.98, 1.15, 12),
    stoneMat
  );
  hearthBase.position.y = -0.52;
  grp.add(hearthBase);

  const rockGeos = [makeStoneRockGeometry(0.18, 2), makeStoneRockGeometry(0.2, 5)];
  for (let i = 0; i < 11; i += 1) {
    const ang = (i / 11) * Math.PI * 2.0;
    const stone = new THREE.Mesh(rockGeos[i % 2], stoneMat);
    stone.position.set(Math.cos(ang) * 0.68, 0.1, Math.sin(ang) * 0.68);
    stone.rotation.y = ang + i * 0.4;
    grp.add(stone);
  }

  const emberBed = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 6), ashMat);
  emberBed.scale.set(1.0, 0.28, 1.0);
  emberBed.position.y = 0.08;
  grp.add(emberBed);

  for (let l = 0; l < 3; l += 1) {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.08, 0.92, 6),
      logMat
    );
    log.rotation.z = Math.PI * 0.42;
    log.rotation.y = (l * Math.PI * 2.0) / 3.0 + 0.3;
    log.position.y = 0.16;
    grp.add(log);
  }

  const flame = createSculptedFlameGroup(trackMat, 1.05);
  flame.position.y = 0.16;
  grp.add(flame);
  grp.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.9 }];

  return { group: grp, flame };
}

/**
 * 12. Manuae — Stacked Weathered Coral Pass Marker Cairn (Ti'ahu Ava)
 */
export function createCoralCairnGroup(trackMat) {
  const grp = new THREE.Group();
  const baseMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xbdb49f, roughness: 0.92 }),
      { bumpScale: 0.28 }
    )
  );
  const topMat = trackMat(
    applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xe7dfd0, roughness: 0.86 }),
      { bumpScale: 0.24 }
    )
  );

  const cairnBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.38, 1.05, 10),
    baseMat
  );
  cairnBase.position.y = -0.46;
  grp.add(cairnBase);

  const tiers = [
    { r: 1.05, y: 0.28, sx: 1.15, sy: 0.56, sz: 1.02, mat: baseMat, seed: 1 },
    { r: 0.82, y: 0.72, sx: 1.08, sy: 0.54, sz: 0.98, mat: topMat, seed: 4 },
    { r: 0.58, y: 1.12, sx: 1.04, sy: 0.52, sz: 0.95, mat: baseMat, seed: 8 },
  ];
  for (const t of tiers) {
    const boulder = new THREE.Mesh(makeStoneRockGeometry(t.r, t.seed), t.mat);
    boulder.scale.set(t.sx, t.sy, t.sz);
    boulder.position.y = t.y;
    boulder.rotation.y = t.seed * 0.8;
    grp.add(boulder);
  }

  // Sculpted white shell crowning the pass marker cairn
  const capShell = createGiantPearlShellGroup(trackMat, {
    mode: 'single_valve',
    tridacnaPalette: true,
    scale: 0.48,
  });
  capShell.group.position.set(0, 1.44, 0);
  capShell.group.rotation.set(0.32, 0.4, 0.0);
  grp.add(capShell.group);
  grp.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 1.05 }];

  return { group: grp };
}

/**
 * 13. Fatu Hiva / Manuae — Sculpted Open-Front Canoe Shipwright Shed with Curved Thatch Eaves
 */
export function createSculptedShipwrightShedGroup(
  trackMat,
  { width = 4.6, depth = 6.8, timberHex = 0x694224, thatchHex = 0xb88b4e } = {}
) {
  const grp = new THREE.Group();
  const timberMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: timberHex, roughness: 0.85 }),
      { bumpScale: 0.28 }
    )
  );
  const thatchMat = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: thatchHex, roughness: 0.88 }),
      { bumpScale: 0.36 }
    )
  );

  const postH = 1.95;
  const shedSkirt = 5.2;
  const plinthMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x45413d, roughness: 0.93 }),
      { bumpScale: 0.34 }
    )
  );
  const shedFloor = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.98, shedSkirt, depth * 0.98),
    plinthMat
  );
  shedFloor.position.y = -shedSkirt * 0.5 + 0.04;
  shedFloor.userData.walkableSurface = true;
  grp.add(shedFloor);

  const postGeo = new THREE.CylinderGeometry(0.11, 0.14, postH + shedSkirt, 7);
  const shedColliders = [];
  for (const px of [-width * 0.46, width * 0.46]) {
    for (const pz of [-depth * 0.44, 0, depth * 0.44]) {
      const p = new THREE.Mesh(postGeo, timberMat);
      p.position.set(px, (postH - shedSkirt) * 0.5, pz);
      grp.add(p);
      shedColliders.push({ shape: 'circle', x: px, z: pz, r: 0.24 });
    }
  }
  grp.userData.solidColliders = shedColliders;

  const roofH = 2.45;
  const roofBaseW = width * 1.04;
  const roofBaseD = depth * 1.12;
  const ridgeLen = depth * 0.82;
  const roof = new THREE.Mesh(
    createHippedRoofGeometry(roofBaseW, roofBaseD, roofH, ridgeLen),
    thatchMat
  );
  roof.position.y = postH - 0.04;
  grp.add(roof);

  const eave = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.66, width * 0.76, 0.28, 4),
    thatchMat
  );
  eave.rotation.y = Math.PI * 0.25;
  eave.scale.set(1.0, 1.0, (depth * 1.15) / width);
  eave.position.y = postH + 0.05;
  grp.add(eave);

  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.2, ridgeLen + 0.22),
    timberMat
  );
  ridge.position.y = postH + roofH - 0.04;
  grp.add(ridge);

  // Tapered timber careening slipway rails
  for (const rz of [-1.25, 1.25]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 7.6, 6),
      timberMat
    );
    rail.rotation.z = Math.PI * 0.5 - 0.12;
    rail.position.set(3.8, 0.12, rz);
    grp.add(rail);
  }

  return { group: grp };
}

/**
 * 13b. Ra'iatea / Manuae — Open-Sided Thatched Fare Pote'e Council Pavilion
 * Raised coral-stone plinth, timber verandah posts, and a hipped thatch roof
 * capped with a flush timber ridgepole.
 */
export function createFarePoteeGroup(
  trackMat,
  {
    plinthW = 3.4,
    plinthH = 0.3,
    plinthD = 4.4,
    plinthY = 0.08,
    postH = 1.45,
    postY = 0.9,
    postRadiusTop = 0.09,
    postRadiusBottom = 0.11,
    postXs = [-1.25, 1.25],
    postZs = [-1.55, 0.0, 1.55],
    roofBaseW = 3.35,
    roofBaseD = 4.65,
    roofH = 1.85,
    ridgeLen = 2.75,
    roofY = 1.58,
    ridgeW = 0.18,
    ridgeH = 0.16,
    ridgeOverhang = 0.18,
    walkablePlinth = true,
    plinthMat = null,
    timberMat = null,
    thatchMat = null,
    plinthHex = 0xd4c8b2,
    timberHex = 0x623f24,
    thatchHex = 0xc59a5b,
  } = {}
) {
  const grp = new THREE.Group();
  const pMat = plinthMat
    ? plinthMat.map
      ? plinthMat
      : applyCoralSandMaterialTextures(plinthMat, { bumpScale: 0.24 })
    : trackMat(
        applyCoralSandMaterialTextures(
          new THREE.MeshStandardMaterial({ color: plinthHex, roughness: 0.92 }),
          { bumpScale: 0.24 }
        )
      );
  const tMat = timberMat
    ? timberMat.map
      ? timberMat
      : applyTimberMaterialTextures(timberMat)
    : trackMat(
        applyTimberMaterialTextures(
          new THREE.MeshStandardMaterial({ color: timberHex, roughness: 0.86 })
        )
      );
  const rMat = thatchMat
    ? thatchMat.map
      ? thatchMat
      : applyThatchMaterialTextures(thatchMat)
    : trackMat(
        applyThatchMaterialTextures(
          new THREE.MeshStandardMaterial({ color: thatchHex, roughness: 0.88 })
        )
      );

  const plinthSkirt = 2.0;
  const totalPlinthH = plinthH + plinthSkirt;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(plinthW, totalPlinthH, plinthD),
    pMat
  );
  plinth.position.y = plinthY - plinthSkirt * 0.5;
  if (walkablePlinth) plinth.userData.walkableSurface = true;
  grp.add(plinth);

  const postGeo = new THREE.CylinderGeometry(postRadiusTop, postRadiusBottom, postH, 6);
  const poteeColliders = [];
  for (const pxOff of postXs) {
    for (const pzOff of postZs) {
      const post = new THREE.Mesh(postGeo, tMat);
      post.position.set(pxOff, postY, pzOff);
      grp.add(post);
      poteeColliders.push({ shape: 'circle', x: pxOff, z: pzOff, r: 0.2 });
    }
  }
  grp.userData.solidColliders = poteeColliders;

  const roof = new THREE.Mesh(
    createHippedRoofGeometry(roofBaseW, roofBaseD, roofH, ridgeLen),
    rMat
  );
  roof.position.y = roofY;
  grp.add(roof);

  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(ridgeW, ridgeH, ridgeLen + ridgeOverhang),
    tMat
  );
  ridge.position.y = roofY + roofH;
  grp.add(ridge);

  return { group: grp };
}

/**
 * Stepped irrigated Hawaiian lo'i kalo (wetland taro terraces) enclosed by
 * dry-stacked basalt bund walls with emerald water sheets & kalo leaf clumps.
 */
export function createHawaiianLoiKaloGroup(trackMat) {
  const group = new THREE.Group();
  const stoneMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3b3a3e, roughness: 0.92, flatShading: true }),
      { bumpScale: 0.36 }
    )
  );
  const waterMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x2f9478, depthWrite: false }),
    0.72
  );
  const stemMat = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x4b7a2c, roughness: 0.78 }),
      { bumpScale: 0.14 }
    )
  );
  const leafMatA = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x267522, roughness: 0.68, side: THREE.DoubleSide }),
      { bumpScale: 0.14 }
    )
  );
  const leafMatB = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3c942c, roughness: 0.65, side: THREE.DoubleSide }),
      { bumpScale: 0.14 }
    )
  );
  const leafGeo = new THREE.ConeGeometry(0.28, 0.56, 5);
  leafGeo.scale(1.0, 1.0, 0.22);

  const loiColliders = [];
  for (let tier = 0; tier < 3; tier += 1) {
    const ty = tier * 0.55;
    const tz = -tier * 3.4;
    const w = 9.4 - tier * 1.1;
    const d = 3.2;
    loiColliders.push({ shape: 'box', x: 0.0, z: tz, hx: w * 0.5, hz: d * 0.52 });

    const dikeSkirt = 1.45;
    const dikeH = 0.72 + dikeSkirt;
    const dikeY = ty + 0.58 - dikeH * 0.5;

    const bedRetainer = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.1, dikeSkirt + 0.48, d),
      stoneMat
    );
    bedRetainer.position.set(0, ty + 0.3 - (dikeSkirt + 0.48) * 0.5, tz);
    group.add(bedRetainer);

    const dikeFront = new THREE.Mesh(new THREE.BoxGeometry(w, dikeH, 0.55), stoneMat);
    dikeFront.position.set(0, dikeY, tz + d * 0.5);
    group.add(dikeFront);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, dikeH, d), stoneMat);
      sideWall.position.set(side * (w * 0.5 - 0.25), dikeY, tz);
      group.add(sideWall);
    }

    const pond = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.8, d - 0.45), waterMat);
    pond.rotation.x = -Math.PI * 0.5;
    pond.position.set(0, ty + 0.34, tz);
    group.add(pond);

    const nPlants = 12 - tier * 2;
    for (let p = 0; p < nPlants; p += 1) {
      const px = ((p + 0.5) / nPlants - 0.5) * (w - 1.8) + ((p % 2) - 0.5) * 0.35;
      const pz = tz + (((p * 37) % 10) / 10 - 0.5) * (d - 1.1);
      const plant = new THREE.Group();
      plant.position.set(px, ty + 0.32, pz);
      for (let s = 0; s < 3; s += 1) {
        const ang = (s / 3) * Math.PI * 2.0 + p * 0.7;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.45, 5), stemMat);
        stalk.position.set(Math.cos(ang) * 0.07, 0.2, Math.sin(ang) * 0.07);
        stalk.rotation.z = -Math.cos(ang) * 0.28;
        stalk.rotation.x = Math.sin(ang) * 0.28;
        plant.add(stalk);

        const blade = new THREE.Mesh(leafGeo, s % 2 === 0 ? leafMatA : leafMatB);
        blade.position.set(Math.cos(ang) * 0.17, 0.42, Math.sin(ang) * 0.17);
        blade.rotation.y = -ang + Math.PI * 0.5;
        blade.rotation.x = 1.05;
        plant.add(blade);
      }
      group.add(plant);
    }
  }
  group.userData.solidColliders = loiColliders;

  return { group };
}

/**
 * Carved Hawaiian wooden ki'i akua temple statue flanked by feathered kahili
 * royal standards and white kapa-wrapped pulo'ulou tabu staffs.
 */
export function createHawaiianKahiliAndKiiGroup(trackMat, { scale = 1.0 } = {}) {
  const group = new THREE.Group();
  const woodMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.84, flatShading: true }),
      { bumpScale: 0.28 }
    )
  );
  const kapaMat = trackMat(
    applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.86 }),
      { bumpScale: 0.18 }
    )
  );
  const crimsonFeatherMat = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xc2271e, roughness: 0.68 }),
      { bumpScale: 0.22 }
    )
  );
  const goldFeatherMat = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0xe6a828, roughness: 0.64 }),
      { bumpScale: 0.22 }
    )
  );

  const kiiBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 0.9), woodMat);
  kiiBase.position.y = -0.29;
  group.add(kiiBase);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.55, 8), woodMat);
  body.position.y = 1.08;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.44), woodMat);
  head.position.y = 2.02;
  group.add(head);

  const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.55, 6), woodMat);
  crest.scale.set(0.55, 1.0, 1.35);
  crest.position.y = 2.48;
  group.add(crest);

  const kahiliPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 3.95, 7), woodMat);
  kahiliPole.position.set(-1.35, 1.125, 0.15);
  group.add(kahiliPole);

  const featherCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.85, 10), crimsonFeatherMat);
  featherCore.position.set(-1.35, 2.75, 0.15);
  group.add(featherCore);

  const featherTip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), goldFeatherMat);
  featherTip.position.set(-1.35, 3.18, 0.15);
  group.add(featherTip);

  const kapuPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 3.55, 7), woodMat);
  kapuPole.position.set(1.35, 0.925, 0.15);
  group.add(kapuPole);

  const kapuOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), kapaMat);
  kapuOrb.position.set(1.35, 2.72, 0.15);
  group.add(kapuOrb);

  group.userData.solidColliders = [
    { shape: 'box', x: 0.0, z: 0.0, hx: 0.48, hz: 0.48 },
    { shape: 'circle', x: -1.35, z: 0.15, r: 0.22 },
    { shape: 'circle', x: 1.35, z: 0.15, r: 0.22 },
  ];

  group.scale.setScalar(scale);
  return { group };
}

/**
 * Hawaiian stone-lined imu earth oven pit with hot lava pohaku stones,
 * ti-leaf steaming mat, and glowing ember core.
 */
export function createHawaiianImuPitGroup(trackMat, { scale = 1.0 } = {}) {
  const group = new THREE.Group();
  const rockMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x2f2d30, roughness: 0.92, flatShading: true }),
      { bumpScale: 0.36 }
    )
  );
  const emberMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff6218, depthWrite: false }),
    0.85
  );
  const leafMat = trackMat(
    applyThatchMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x356928, roughness: 0.8 }),
      { bumpScale: 0.16 }
    )
  );

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2.0;
    const stone = new THREE.Mesh(makeStoneRockGeometry(0.28, i + 4), rockMat);
    stone.position.set(Math.cos(a) * 1.05, 0.14, Math.sin(a) * 1.05);
    group.add(stone);
  }
  const glowBed = new THREE.Mesh(new THREE.CircleGeometry(0.88, 14), emberMat);
  glowBed.rotation.x = -Math.PI * 0.5;
  glowBed.position.y = 0.06;
  group.add(glowBed);

  for (let p = 0; p < 5; p += 1) {
    const a = (p / 5) * Math.PI * 2.0;
    const tiPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.12, 6), leafMat);
    tiPatch.position.set(Math.cos(a) * 0.36, 0.12, Math.sin(a) * 0.36);
    tiPatch.rotation.z = Math.cos(a) * 0.15;
    group.add(tiPatch);
  }
  group.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 1.22 }];

  group.scale.setScalar(scale);
  return { group };
}

/**
 * Authentic Hawaiian Loko Kuapa (coastal basalt seawall fishpond) with a timber
 * makaha sluice gate, tranquil aqua fishpool, and darting mullet silhouettes.
 */
export function createHawaiianLokoIaFishpondGroup(trackMat, { radius = 8.4 } = {}) {
  const group = new THREE.Group();
  const wallMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x2c2b2f, roughness: 0.92, flatShading: true }),
      { bumpScale: 0.38 }
    )
  );
  const timberMat = trackMat(
    applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({ color: 0x6b4728, roughness: 0.86 }),
      { bumpScale: 0.26 }
    )
  );
  const waterMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x2198a0, depthWrite: false }),
    0.72
  );
  const fishMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x103c42, depthWrite: false }),
    0.78
  );

  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.5, 24), waterMat);
  pool.rotation.x = -Math.PI * 0.5;
  pool.position.y = 0.18;
  group.add(pool);

  const wallColliders = [];
  for (let i = 0; i < 16; i += 1) {
    const a = -1.25 + (i / 15) * 2.5;
    const wx = Math.cos(a) * radius;
    const wz = Math.sin(a) * radius;
    wallColliders.push({ shape: 'circle', x: wx, z: wz, r: 0.92 });
    if (i === 7 || i === 8) {
      const sluice = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 1.7), timberMat);
      sluice.position.set(wx, -1.95, wz);
      sluice.rotation.y = -a;
      group.add(sluice);
      continue;
    }
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.8, 1.9), wallMat);
    block.position.set(wx, -1.965, wz);
    block.rotation.y = -a;
    group.add(block);
  }
  group.userData.solidColliders = wallColliders;

  for (let f = 0; f < 6; f += 1) {
    const fa = (f / 6) * Math.PI * 2.0;
    const fr = radius * (0.35 + (f % 2) * 0.25);
    const fish = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 5), fishMat);
    fish.scale.set(2.2, 0.45, 0.7);
    fish.position.set(Math.cos(fa) * fr, 0.22, Math.sin(fa) * fr);
    fish.rotation.y = -fa + Math.PI * 0.5;
    group.add(fish);
  }

  return { group };
}
