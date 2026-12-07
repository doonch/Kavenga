/**
 * Procedural 3D Player Character Builder for Kavenga: Songs of the Star Path.
 *
 * Defines four traditional Polynesian wayfinder character designs tied to difficulty mode:
 *  - Easy (`easy` / Apprentice): 12-14 year old youth apprentice in woven pandanus pareu,
 *    braided green auti (ti-leaf) headband with tipanie blossoms, cowrie cord & star-shell pouch.
 *  - Medium (`medium` / Wayfinder): 18-20 year old young adult wayfinder with high topknot,
 *    frigatebird feather, diagonal barkcloth kihei sash, wave-patterned tapa wrap & first tatau.
 *  - Hard (`hard` / Navigator): 30 year old broad-shouldered navigator with flowing dark hair,
 *    crimson kura feather circlet & twin plumes, ti-leaf mantle, layered ta'ovala mat & full tatau.
 *  - Master Navigator (`master_navigator`): 50 year old elder master navigator with a full
 *    silver-gray beard, streaked crown knot, golden-crimson feather & pearl-shell headdress,
 *    sacred taumi chest gorget, master tatau, and wind-rippling ceremonial kahu tapa cloak.
 */

import * as THREE from 'three';
import { Difficulty } from '../core/gameConstants.js';
import {
  PLAYER_CHARACTER_PROFILES,
  getPlayerCharacterProfile,
} from '../data/playerCharactersData.js';

export { PLAYER_CHARACTER_PROFILES, getPlayerCharacterProfile };

// ---------------------------------------------------------------------------
// Shared Procedural Geometry Helpers (Elliptical Loft, Patterned Tapa, Plumes)
// ---------------------------------------------------------------------------

/**
 * Lofts an anatomical elliptical tube along Y from ring definitions [{ y, rx, rz, ox?, oz? }].
 */
export function createLoftedBodyPartGeometry(rings, radialSegments = 16, capEnds = true) {
  const positions = [];
  const indices = [];
  const ringVertIndices = [];

  for (let r = 0; r < rings.length; r += 1) {
    const { y, rx, rz, ox = 0.0, oz = 0.0 } = rings[r];
    const row = [];
    for (let s = 0; s < radialSegments; s += 1) {
      const theta = (s / radialSegments) * Math.PI * 2.0;
      const x = ox + Math.cos(theta) * rx;
      const z = oz + Math.sin(theta) * rz;
      const idx = positions.length / 3;
      positions.push(x, y, z);
      row.push(idx);
    }
    ringVertIndices.push(row);
  }

  for (let r = 0; r < rings.length - 1; r += 1) {
    const rowA = ringVertIndices[r];
    const rowB = ringVertIndices[r + 1];
    for (let s = 0; s < radialSegments; s += 1) {
      const sNext = (s + 1) % radialSegments;
      const a0 = rowA[s];
      const a1 = rowA[sNext];
      const b0 = rowB[s];
      const b1 = rowB[sNext];
      indices.push(a0, b0, b1, a0, b1, a1);
    }
  }

  if (capEnds && rings.length >= 2) {
    const bot = rings[0];
    const botCenter = positions.length / 3;
    positions.push(bot.ox ?? 0.0, bot.y, bot.oz ?? 0.0);
    for (let s = 0; s < radialSegments; s += 1) {
      const sNext = (s + 1) % radialSegments;
      indices.push(botCenter, ringVertIndices[0][sNext], ringVertIndices[0][s]);
    }

    const top = rings[rings.length - 1];
    const topCenter = positions.length / 3;
    positions.push(top.ox ?? 0.0, top.y, top.oz ?? 0.0);
    const lastRow = ringVertIndices[rings.length - 1];
    for (let s = 0; s < radialSegments; s += 1) {
      const sNext = (s + 1) % radialSegments;
      indices.push(topCenter, lastRow[s], lastRow[sNext]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a wraparound Polynesian pareu / lavalava skirt with vertex-colored traditional border motifs
 * and a natural front-side overlap pleat.
 */
export function createPareuSkirtMesh({
  topRx,
  topRz,
  botRx,
  botRz,
  height,
  baseRgb,
  bandRgb,
  trimRgb,
  wovenCheck = false,
  forwardDrapeZ = 0.0,
  colorFn = null,
}) {
  const segU = 28;
  const segV = 12;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV; // 0 = waist top, 1 = hem bottom
    const y = -v * height;
    const flare = Math.pow(v, 1.15);
    const rx = topRx + (botRx - topRx) * flare;
    const rz = topRz + (botRz - topRz) * flare;

    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU;
      const theta = u * Math.PI * 2.0;
      // Subtle front-wrap overlap fold near theta ~ -1.15 (-Z front-left)
      const pleat =
        0.014 * Math.exp(-Math.pow(((u - 0.68) * 9.0), 2.0)) * (0.3 + 0.7 * v);
      const drapeWave = 0.006 * Math.sin(theta * 5.0) * v;
      const x = Math.cos(theta) * (rx + pleat + drapeWave);
      const z = Math.sin(theta) * (rz + pleat + drapeWave) - forwardDrapeZ * flare;
      positions.push(x, y, z);

      let col = baseRgb;
      if (colorFn) {
        col = colorFn(u, v, theta);
      } else {
        if (wovenCheck) {
          const check =
            (Math.floor(u * 36.0) + Math.floor(v * 16.0)) % 2 === 0 ? 1.0 : 0.91;
          col = [baseRgb[0] * check, baseRgb[1] * check, baseRgb[2] * check];
        }

        // Traditional geometric niho (spear/shark-tooth) & swell border bands near hem
        const saw = Math.abs(((u * 18.0) % 1.0) * 2.0 - 1.0);
        if (v > 0.88) {
          col = trimRgb;
        } else if (v > 0.72 && v < 0.86) {
          col = v - 0.72 > saw * 0.09 ? bandRgb : trimRgb;
        } else if (v > 0.56 && v < 0.62) {
          col = bandRgb;
        }
      }

      colors.push(col[0], col[1], col[2]);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Piecewise-linearly samples the lofted torso cross-section `{ rx, rz, oz }` at local height `y`.
 */
function sampleTorsoEllipse(torsoRings, y) {
  if (y <= torsoRings[0].y) {
    const r0 = torsoRings[0];
    return { rx: r0.rx, rz: r0.rz, oz: r0.oz ?? 0.0 };
  }
  const last = torsoRings[torsoRings.length - 1];
  if (y >= last.y) {
    return { rx: last.rx, rz: last.rz, oz: last.oz ?? 0.0 };
  }
  for (let i = 0; i < torsoRings.length - 1; i += 1) {
    const a = torsoRings[i];
    const b = torsoRings[i + 1];
    if (y >= a.y && y <= b.y) {
      const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
      return {
        rx: a.rx + (b.rx - a.rx) * t,
        rz: a.rz + (b.rz - a.rz) * t,
        oz: (a.oz ?? 0.0) + ((b.oz ?? 0.0) - (a.oz ?? 0.0)) * t,
      };
    }
  }
  return { rx: last.rx, rz: last.rz, oz: last.oz ?? 0.0 };
}

/**
 * Builds a closed, 3D surface-conforming crossbody cord (`easy`) or folded barkcloth
 * kihei shoulder sash (`medium`) that hugs the exact lofted torso contour from one
 * shoulder diagonally across the chest and back to the opposite hip without gaps or clipping.
 */
export function createTorsoCrossbodyBandMesh({
  torsoRings,
  torsoH,
  shoulderSide = 1, // +1 = right shoulder to left hip; -1 = left shoulder to right hip
  halfWidth = 0.014,
  thickness = 0.005,
  liftM = 0.003,
  variant = 'braided_cord', // 'braided_cord' | 'kihei_sash'
}) {
  const segU = 64;
  const segW = 4; // width subdivisions across [-halfWidth .. +halfWidth]

  const evalCenterPoint = (alpha) => {
    const lat = shoulderSide * Math.cos(alpha);
    const fb = -Math.sin(alpha);
    const phi = Math.atan2(fb, lat);
    const tUp = 0.5 * (1.0 + Math.cos(alpha));
    const yHip = 0.022;
    const yShoulder = torsoH * 0.948;
    const y = yHip + (yShoulder - yHip) * Math.pow(tUp, 0.92);
    const { rx, rz, oz } = sampleTorsoEllipse(torsoRings, y);
    return new THREE.Vector3(
      Math.cos(phi) * (rx + liftM),
      y,
      oz + Math.sin(phi) * (rz + liftM)
    );
  };

  const evalOutwardNormal = (p) => {
    const { rx, rz, oz } = sampleTorsoEllipse(torsoRings, p.y);
    const nx = p.x / Math.max(1e-4, rx * rx);
    const nz = (p.z - oz) / Math.max(1e-4, rz * rz);
    // Account for upward shoulder taper near collarbone so shoulder normal points up-and-out
    const ny = p.y > torsoH * 0.88 ? 0.55 / Math.max(1e-3, rx) : 0.06;
    return new THREE.Vector3(nx, ny, nz).normalize();
  };

  const projectOntoTorso = (rawPt, extraLift) => {
    const clampedY = Math.max(-0.015, Math.min(torsoH * 1.01, rawPt.y));
    const { rx, rz, oz } = sampleTorsoEllipse(torsoRings, clampedY);
    const phi = Math.atan2(rawPt.z - oz, rawPt.x);
    const totLift = liftM + extraLift;
    return new THREE.Vector3(
      Math.cos(phi) * (rx + totLift),
      clampedY,
      oz + Math.sin(phi) * (rz + totLift)
    );
  };

  const positions = [];
  const colors = [];
  const indices = [];

  const ringCount = segW * 2; // closed perimeter around band cross-section (outer face + inner face)
  const eps = 0.025;

  const sampleBandColor = (u, wNorm) => {
    if (variant === 'kihei_sash') {
      // Warm golden-ochre mulberry tapa barkcloth with traditional dark umber & madder border stripes
      const ochre = [0.84, 0.67, 0.43];
      const madder = [0.64, 0.23, 0.14];
      const umber = [0.22, 0.13, 0.09];
      const edge = Math.abs(wNorm);
      const chevron = Math.abs(((u * 26.0) % 1.0) * 2.0 - 1.0);
      if (edge > 0.82) return umber;
      if (edge > 0.62) return edge - 0.62 > chevron * 0.14 ? madder : ochre;
      return ochre;
    }
    // Braided pandanus & sennit pouch cord (warm woven golden-brown chevrons, never bone-white)
    const braidA = [0.66, 0.46, 0.24];
    const braidB = [0.46, 0.29, 0.15];
    const twist = Math.sin(u * Math.PI * 44.0 + wNorm * 2.4);
    return twist >= 0.0 ? braidA : braidB;
  };

  for (let iu = 0; iu < segU; iu += 1) {
    const u = iu / segU;
    const alpha = u * Math.PI * 2.0;
    const c0 = evalCenterPoint(alpha);
    const cPrev = evalCenterPoint(alpha - eps);
    const cNext = evalCenterPoint(alpha + eps);
    const tangent = cNext.clone().sub(cPrev).normalize();
    const normal = evalOutwardNormal(c0);
    const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    // Closed cross-section loop:
    //   k = 0 .. segW: outer face from -halfWidth to +halfWidth
    //   k = segW+1 .. 2*segW-1: inner skin-hugging face returning from +halfWidth to -halfWidth
    for (let k = 0; k < ringCount; k += 1) {
      let wNorm;
      let isOuter;
      if (k <= segW) {
        wNorm = (k / segW) * 2.0 - 1.0;
        isOuter = true;
      } else {
        const backIdx = ringCount - k;
        wNorm = (backIdx / segW) * 2.0 - 1.0;
        isOuter = false;
      }

      const wOff = wNorm * halfWidth;
      const candidate = c0.clone().addScaledVector(binormal, wOff);
      const edgeRound = Math.sqrt(Math.max(0.0, 1.0 - wNorm * wNorm * 0.88));
      const extraLift = isOuter ? thickness * edgeRound : 0.0;
      const pt = projectOntoTorso(candidate, extraLift);

      positions.push(pt.x, pt.y, pt.z);
      const col = sampleBandColor(u, wNorm);
      const shade = isOuter ? 1.0 : 0.82;
      colors.push(col[0] * shade, col[1] * shade, col[2] * shade);
    }
  }

  for (let iu = 0; iu < segU; iu += 1) {
    const iuNext = (iu + 1) % segU;
    const rowA = iu * ringCount;
    const rowB = iuNext * ringCount;
    for (let k = 0; k < ringCount; k += 1) {
      const kNext = (k + 1) % ringCount;
      const a0 = rowA + k;
      const a1 = rowA + kNext;
      const b0 = rowB + k;
      const b1 = rowB + kNext;
      indices.push(a0, b0, b1, a0, b1, a1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a ceremonial Kahu Tapa voyaging shoulder cloak draping down the Master Navigator's back (+Z).
 * Deformed dynamically each frame by `updateKahuTapaCloak` so it billows in the wind and gently
 * wraps around the navigator's shoulders, waist sash, and pareu without ever clipping the body.
 */
function createKahuTapaCloakMesh(shoulderW, cloakLen) {
  const segU = 24;
  const segV = 18;
  const positions = [];
  const colors = [];
  const indices = [];

  const ivory = [0.88, 0.81, 0.67];
  const crimson = [0.58, 0.14, 0.11];
  const umber = [0.18, 0.11, 0.08];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV; // 0 = shoulders, 1 = lower hem
    const y = -v * cloakLen;
    const halfSpan = shoulderW * (0.56 + 0.34 * Math.pow(v, 0.85));

    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU; // 0 = left edge, 1 = right edge
      const s = u * 2.0 - 1.0; // -1 .. +1
      const x = s * halfSpan;
      const wrapArc = (1.0 - s * s) * (0.065 + 0.04 * v);
      const z = 0.14 + wrapArc + v * 0.12;

      positions.push(x, y, z);

      const edgeDist = Math.min(u, 1.0 - u);
      const saw = Math.abs(((u * 14.0) % 1.0) * 2.0 - 1.0);
      let col = ivory;
      if (v > 0.9 || edgeDist < 0.055) {
        col = crimson;
      } else if (v > 0.78 && v <= 0.9) {
        col = v - 0.78 > saw * 0.08 ? umber : ivory;
      } else if (edgeDist < 0.11 || (v > 0.06 && v < 0.12)) {
        col = umber;
      }
      colors.push(col[0], col[1], col[2]);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, d, c, a, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return {
    mesh,
    geo,
    segU,
    segV,
    shoulderW,
    cloakLen,
  };
}

/**
 * Exact 3D ray-capsule outer exit distance along horizontal spine ray `O + t * D`
 * (`O = (0, py, 0)`, `D = (ux, 0, uz)`, `t >= 0`) against 3D capsule `A -> B` of radius `rad`.
 * Handles arbitrary limb/staff tilt angles without underestimating horizontal cross-sections,
 * and always resolves to the outer exit so adjacent cloth vertices never straddle a limb.
 */
function maxSpineExitForCapsule(py, ux, uz, rHoriz, ax, ay, az, bx, by, bz, rad) {
  let bestT = rHoriz;
  const rSq = rad * rad;

  // 1. Check sphere caps at endpoints A and B
  for (let pass = 0; pass < 2; pass += 1) {
    const cx = pass === 0 ? ax : bx;
    const cy = pass === 0 ? ay : by;
    const cz = pass === 0 ? az : bz;
    const dy = py - cy;
    const rEffSq = rSq - dy * dy;
    if (rEffSq > 0.0) {
      const proj = cx * ux + cz * uz;
      const perpSq = cx * cx + cz * cz - proj * proj;
      if (perpSq < rEffSq) {
        const tCap = proj + Math.sqrt(rEffSq - perpSq);
        if (tCap > bestT) bestT = tCap;
      }
    }
  }

  // 2. Check infinite cylinder around segment A -> B clamped to [0, segLen]
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const segLen = Math.hypot(abx, aby, abz);
  if (segLen < 1e-5) return bestT;

  const vx = abx / segLen;
  const vy = aby / segLen;
  const vz = abz / segLen;

  // W = O - A = (-ax, py - ay, -az); D = (ux, 0, uz)
  const wx = -ax;
  const wy = py - ay;
  const wz = -az;

  const dDotV = ux * vx + uz * vz;
  const wDotV = wx * vx + wy * vy + wz * vz;

  const dpx = ux - dDotV * vx;
  const dpy = -dDotV * vy;
  const dpz = uz - dDotV * vz;

  const wpx = wx - wDotV * vx;
  const wpy = wy - wDotV * vy;
  const wpz = wz - wDotV * vz;

  const a = dpx * dpx + dpy * dpy + dpz * dpz;
  if (a > 1e-6) {
    const b = wpx * dpx + wpy * dpy + wpz * dpz;
    const c = wpx * wpx + wpy * wpy + wpz * wpz - rSq;
    const disc = b * b - a * c;
    if (disc > 0.0) {
      const tCyl = (-b + Math.sqrt(disc)) / a;
      if (tCyl > bestT) {
        const uHit = wDotV + tCyl * dDotV;
        if (uHit >= 0.0 && uHit <= segLen) {
          bestT = tCyl;
        }
      }
    }
  }

  return bestT;
}

const _tmpBoneVecA = new THREE.Vector3();
const _tmpBoneVecB = new THREE.Vector3();
const _tmpInvTorsoMat = new THREE.Matrix4();
const _tmpPelvisToTorsoMat = new THREE.Matrix4();

/**
 * Deforms the Master Navigator's ceremonial Kahu Tapa cape in real time so it:
 *  1. Billows and ripples gracefully back-and-forth in the ocean trade wind or walking breeze,
 *  2. Gently wraps its side borders around his shoulders, waist sash, and pareu flanks as it
 *     swings close to his body, and
 *  3. Enforces exact outward spine-ray clearance against his live torso, belt, layered skirts,
 *     ironwood hip token, arms, and legs so no part of the body ever protrudes through the cape.
 */
function updateKahuTapaCloak(
  rig,
  elapsedSec,
  { windStrength = 0.65, walkAmount = 0.0, steerNorm = 0.0 } = {}
) {
  const cd = rig?.cloakData;
  if (!cd?.geo) return;

  const spec = rig.spec;
  const H = spec.totalHeightM;
  const lt = spec.limbThickness;
  const hipY = H * 0.525;
  const waistY = H * 0.585;
  const neckBaseY = H * 0.845;
  const torsoH = neckBaseY - waistY;
  const torsoOffsetY = waistY - hipY;
  const skirtTopPelvisY = torsoOffsetY + 0.015;
  const pareuHeight = H * 0.32;
  const cloakPivotY = cd.pivotY ?? torsoH * 0.93;

  if (cd.pivot) {
    cd.pivot.rotation.set(0.0, 0.0, 0.0);
  }

  // Update local matrices of pelvisGroup, torsoGroup, arms & legs to read exact bone coordinates
  rig.pelvisGroup.updateMatrix();
  rig.torsoGroup.updateMatrix();
  _tmpInvTorsoMat.copy(rig.torsoGroup.matrix).invert();

  const rxT = rig.torsoGroup.rotation.x;
  const te = rig.torsoGroup.matrix.elements; // column-major 4x4: torsoGroup -> pelvisGroup
  const ti = _tmpInvTorsoMat.elements; // column-major 4x4: pelvisGroup -> torsoGroup

  // Exact live arm capsules in torsoGroup space (shoulder -> elbow -> hand)
  const upperArmLen = H * 0.175;
  const forearmLen = H * 0.155;
  const armCapR = 0.048 * lt * 1.08 + 0.032;
  const armSegs = [];
  for (const key of ['left', 'right']) {
    const arm = rig.arms?.[key];
    if (!arm) continue;
    const sp = arm.shoulderPivot;
    const ep = arm.elbowPivot;
    sp.updateMatrix();
    ep.updateMatrix();

    const sx0 = sp.position.x;
    const sy0 = sp.position.y;
    const sz0 = sp.position.z;

    _tmpBoneVecA.set(0.0, -upperArmLen, 0.0).applyMatrix4(sp.matrix);
    const ex0 = _tmpBoneVecA.x;
    const ey0 = _tmpBoneVecA.y;
    const ez0 = _tmpBoneVecA.z;
    armSegs.push({ ax: sx0, ay: sy0, az: sz0, bx: ex0, by: ey0, bz: ez0, r: armCapR });

    _tmpBoneVecB
      .set(0.0, -forearmLen - 0.026 * lt, 0.0)
      .applyMatrix4(ep.matrix)
      .applyMatrix4(sp.matrix);
    armSegs.push({
      ax: ex0,
      ay: ey0,
      az: ez0,
      bx: _tmpBoneVecB.x,
      by: _tmpBoneVecB.y,
      bz: _tmpBoneVecB.z,
      r: armCapR * 0.88,
    });
  }

  // Exact live leg capsules + left-hip carved ironwood whisk token in pelvisGroup space
  const thighLen = hipY * 0.5;
  const shinLen = hipY * 0.44;
  const legCapR = 0.066 * lt * 1.1 + 0.032;
  const pelvisSegs = [];
  for (const key of ['left', 'right']) {
    const leg = rig.legs?.[key];
    if (!leg) continue;
    const hp = leg.hipPivot;
    const kp = leg.kneePivot;
    hp.updateMatrix();
    kp.updateMatrix();

    const hx = hp.position.x;
    const hy = hp.position.y;
    const hz = hp.position.z;

    _tmpBoneVecA.set(0.0, -thighLen, 0.0).applyMatrix4(hp.matrix);
    const kx = _tmpBoneVecA.x;
    const ky = _tmpBoneVecA.y;
    const kz = _tmpBoneVecA.z;
    pelvisSegs.push({ ax: hx, ay: hy, az: hz, bx: kx, by: ky, bz: kz, r: legCapR });

    _tmpBoneVecB
      .set(0.0, -shinLen, 0.0)
      .applyMatrix4(kp.matrix)
      .applyMatrix4(hp.matrix);
    pelvisSegs.push({
      ax: kx,
      ay: ky,
      az: kz,
      bx: _tmpBoneVecB.x,
      by: _tmpBoneVecB.y,
      bz: _tmpBoneVecB.z,
      r: legCapR * 0.9,
    });
  }

  // Left-hip carved ironwood whisk token + sennit waist tassels capsule in pelvisGroup space
  const beltRadiusX = spec.waistWidthM * 0.58;
  const staffCx = -beltRadiusX * 1.04;
  const staffCy = skirtTopPelvisY - 0.075;
  const staffCz = 0.04;
  pelvisSegs.push({
    ax: staffCx - 0.12 * Math.sin(0.18),
    ay: staffCy + 0.12 * Math.cos(0.18),
    az: staffCz + 0.12 * Math.sin(0.14),
    bx: staffCx + 0.12 * Math.sin(0.18),
    by: staffCy - 0.12 * Math.cos(0.18),
    bz: staffCz - 0.12 * Math.sin(0.14),
    r: 0.052,
  });

  // Evaluate combined outer elliptical body/belt/skirt envelope at pelvis-space height `pyPelvis`
  const evalPelvisEnvelope = (pyPelvis, pyTorso) => {
    const torsoSec = sampleTorsoEllipse(cd.torsoRings, pyTorso);
    const shoulderBlend = Math.max(
      0.0,
      Math.min(1.0, (pyTorso - torsoH * 0.66) / (torsoH * 0.24))
    );
    let envRx = Math.max(
      torsoSec.rx,
      shoulderBlend * (spec.shoulderWidthM * 0.48 + 0.048 * lt)
    );
    let envRz = torsoSec.rz;
    let envOz = torsoSec.oz;

    // Braided sennit waist belt + knotted left-hip tassels around skirtTopPelvisY
    const beltDist = (pyPelvis - (skirtTopPelvisY - 0.005)) / 0.068;
    if (Math.abs(beltDist) < 2.4) {
      const bWeight = Math.exp(-beltDist * beltDist);
      envRx = Math.max(envRx, spec.waistWidthM * 0.64 * bWeight + envRx * (1.0 - bWeight));
      envRz = Math.max(envRz, spec.chestDepthM * 0.65 * bWeight + envRz * (1.0 - bWeight));
    }

    // Layered masterMatWrap (ta'ovala) + masterPareu flare from waist down past knees
    if (pyPelvis <= skirtTopPelvisY + 0.04) {
      const vSkirt = Math.max(
        0.0,
        Math.min(1.12, (skirtTopPelvisY + 0.02 - pyPelvis) / (pareuHeight + 0.02))
      );
      const flare = Math.pow(Math.min(1.0, vSkirt), 1.02);
      // Include pleat + drapeWave margin (+0.02m) on both skirts
      const sRx =
        spec.waistWidthM * 0.63 +
        (spec.hipWidthM * 0.86 + 0.02 - spec.waistWidthM * 0.63) * flare;
      const sRz =
        spec.chestDepthM * 0.63 +
        (spec.chestDepthM * 0.87 + 0.02 - spec.chestDepthM * 0.63) * flare;
      const stanceAft = Math.max(0.0, vSkirt - 0.5) * 0.045;
      envRx = Math.max(envRx, sRx);
      envRz = Math.max(envRz, sRz + stanceAft);
      envOz = Math.max(envOz, 0.004);
    }

    return { envRx, envRz, envOz };
  };

  const breeze = Math.max(0.0, Math.min(1.6, windStrength ?? 0.65));
  const walk = Math.max(0.0, Math.min(1.0, walkAmount ?? 0.0));

  // Smooth back-and-forth wind cycle: 0 = gently settles & wraps around body, 1 = billows aft
  const mainFreq = 1.85 + breeze * 1.55;
  const cycle01 = 0.5 + 0.5 * Math.sin(elapsedSec * mainFreq);
  const openBlend = Math.max(
    0.0,
    Math.min(1.0, cycle01 * (0.42 + 0.46 * breeze) + walk * 0.42)
  );

  const posAttr = cd.geo.getAttribute('position');
  const arr = posAttr.array;
  const { segU, segV, cloakLen, shoulderW } = cd;

  let vertIdx = 0;
  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    const vPow = Math.pow(v, 1.18);

    const billowMaxZ = (0.058 + breeze * 0.108 + walk * 0.145) * vPow;
    const billowZ = openBlend * billowMaxZ;
    const liftY = billowZ * 0.24 * v;
    const yLocal = -v * cloakLen + liftY;
    const pyTorso = cloakPivotY + yLocal;

    const estPelvisY = te[13] + te[5] * pyTorso + te[9] * 0.18;
    const { envRx, envRz, envOz } = evalPelvisEnvelope(estPelvisY, pyTorso);
    const torsoPitchShiftZ = Math.max(
      0.0,
      (cloakPivotY - pyTorso) * Math.sin(Math.max(0.0, rxT))
    );

    // Gentle flank wrap when close to body (~62 deg around sides) vs broader wind sail (~36 deg)
    const collarWrap = Math.exp(-v * 6.5);
    const wrapAngleClose = 1.08 + 0.34 * collarWrap;
    const wrapAngleOpen = 0.64 + 0.78 * collarWrap;
    const halfWrapAngle =
      wrapAngleClose + (wrapAngleOpen - wrapAngleClose) * openBlend;

    const clearance = 0.025 + 0.006 * v;
    const closeRx = envRx + clearance;
    const openRx = Math.max(
      closeRx,
      shoulderW * (0.56 + 0.36 * Math.pow(v, 0.85))
    );
    const rowRx = closeRx + (openRx - closeRx) * openBlend;
    const rowRz = envRz + clearance + torsoPitchShiftZ;

    const swayX =
      (Math.sin(elapsedSec * (1.35 + breeze * 1.05) - v * 1.7) *
        (0.01 + breeze * 0.022) -
        steerNorm * 0.032) *
      Math.pow(v, 1.3);

    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU;
      const s = u * 2.0 - 1.0;
      const ang = s * halfWrapAngle;

      const travelWave =
        Math.sin(elapsedSec * (2.8 + breeze * 2.3) - v * 3.3 + s * 0.9) *
        (0.008 + breeze * 0.015) *
        vPow *
        (0.25 + 0.75 * openBlend);
      const pleat =
        (0.5 + 0.5 * Math.sin(s * Math.PI * 3.0)) * 0.012 * Math.pow(v, 0.75);
      const radialWave = Math.max(-0.003 * openBlend, travelWave) + pleat;

      const shoulderArchY =
        collarWrap * (1.0 - Math.abs(Math.cos(ang))) * 0.024;

      let px =
        Math.sin(ang) * (rowRx + radialWave * 0.35) +
        swayX * (0.4 + 0.6 * (1.0 - s * s));
      let py = pyTorso + shoulderArchY;
      let pz =
        envOz +
        Math.cos(ang) * (rowRz + radialWave) +
        billowZ * (0.72 + 0.28 * (1.0 - s * s));

      // 1. Outward spine-ray clearance in torsoGroup space (torso ellipse + live arm capsules)
      let rH = Math.hypot(px, pz);
      if (rH > 1e-5) {
        const ux = px / rH;
        const uz = pz / rH;
        const tSec = sampleTorsoEllipse(cd.torsoRings, py);
        const tRx = tSec.rx + 0.024;
        const tRz = tSec.rz + 0.024;
        const qUnit = (ux * ux) / (tRx * tRx) + (uz * uz) / (tRz * tRz);
        const minTorsoR = 1.0 / Math.sqrt(Math.max(1e-6, qUnit));
        if (rH < minTorsoR) rH = minTorsoR;

        for (let a = 0; a < armSegs.length; a += 1) {
          const seg = armSegs[a];
          rH = maxSpineExitForCapsule(
            py,
            ux,
            uz,
            rH,
            seg.ax,
            seg.ay,
            seg.az,
            seg.bx,
            seg.by,
            seg.bz,
            seg.r
          );
        }
        px = ux * rH;
        pz = uz * rH;
      }

      // 2. Transform into pelvisGroup space and enforce outward spine-ray clearance against
      //    waist belt, tassels, ironwood whisk token, layered pareu/ta'ovala skirts & live legs!
      let ppx = te[0] * px + te[4] * py + te[8] * pz + te[12];
      const ppy = te[1] * px + te[5] * py + te[9] * pz + te[13];
      let ppz = te[2] * px + te[6] * py + te[10] * pz + te[14];

      let rP = Math.hypot(ppx, ppz);
      if (rP > 1e-5) {
        const uxP = ppx / rP;
        const uzP = ppz / rP;
        const pEnv = evalPelvisEnvelope(ppy, py);
        const pRx = pEnv.envRx + 0.024;
        const pRz = pEnv.envRz + 0.024;
        const qUnitP = (uxP * uxP) / (pRx * pRx) + (uzP * uzP) / (pRz * pRz);
        const minPelvisR = 1.0 / Math.sqrt(Math.max(1e-6, qUnitP));
        if (rP < minPelvisR) rP = minPelvisR;

        for (let l = 0; l < pelvisSegs.length; l += 1) {
          const lseg = pelvisSegs[l];
          rP = maxSpineExitForCapsule(
            ppy,
            uxP,
            uzP,
            rP,
            lseg.ax,
            lseg.ay,
            lseg.az,
            lseg.bx,
            lseg.by,
            lseg.bz,
            lseg.r
          );
        }
        ppx = uxP * rP;
        ppz = uzP * rP;
      }

      // Transform guarded pelvisGroup point back to cloakPivot local space
      const finalTorsoX = ti[0] * ppx + ti[4] * ppy + ti[8] * ppz + ti[12];
      const finalTorsoY = ti[1] * ppx + ti[5] * ppy + ti[9] * ppz + ti[13];
      const finalTorsoZ = ti[2] * ppx + ti[6] * ppy + ti[10] * ppz + ti[14];

      arr[vertIdx] = finalTorsoX;
      arr[vertIdx + 1] = finalTorsoY - cloakPivotY;
      arr[vertIdx + 2] = finalTorsoZ;
      vertIdx += 3;
    }
  }

  posAttr.needsUpdate = true;
  cd.geo.computeVertexNormals();
}

export function createFeatherPlume(length, width, colorHex, tipHex = null) {
  const grp = new THREE.Group();
  const quillMat = new THREE.MeshStandardMaterial({
    color: 0xeae0cc,
    roughness: 0.65,
  });
  const vaneMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  const quill = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.005, length, 5),
    quillMat
  );
  quill.position.y = length * 0.5;
  grp.add(quill);

  const shape = new THREE.Shape();
  shape.moveTo(0, length * 0.12);
  shape.quadraticCurveTo(width, length * 0.55, 0, length);
  shape.quadraticCurveTo(-width * 0.88, length * 0.55, 0, length * 0.12);

  const vane = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), vaneMat);
  grp.add(vane);

  if (tipHex !== null) {
    const tip = new THREE.Mesh(
      new THREE.CircleGeometry(width * 0.52, 8),
      new THREE.MeshStandardMaterial({
        color: tipHex,
        roughness: 0.55,
        side: THREE.DoubleSide,
      })
    );
    tip.position.set(0, length * 0.84, 0.002);
    tip.scale.set(0.8, 1.45, 1.0);
    grp.add(tip);
  }
  return grp;
}

export function addTatauBands(parentMeshGroup, radiiY, bandMat) {
  for (const { y, r, h = 0.022 } of radiiY) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.025, r * 1.015, h, 14, 1, true),
      bandMat
    );
    band.position.y = y;
    parentMeshGroup.add(band);
  }
}

// ---------------------------------------------------------------------------
// Main Articulated Polynesian Character Builder
// ---------------------------------------------------------------------------

/**
 * Builds a complete, articulated 3D Polynesian player character for the specified difficulty.
 * Character faces -Z (dead ahead toward the canoe's twin manu prows), with feet at y = 0.0.
 */
export function createPlayerCharacterRig(difficulty = Difficulty.EASY) {
  const spec = getPlayerCharacterProfile(difficulty);
  const H = spec.totalHeightM;
  const lt = spec.limbThickness;

  const root = new THREE.Group();
  root.name = `player_character_${spec.id}`;

  // Shared materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: spec.skinHex,
    roughness: 0.66,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: spec.hairHex,
    roughness: 0.78,
  });
  const darkHairStreakMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.76,
  });
  const silverBeardMat = new THREE.MeshStandardMaterial({
    color: 0xc8cfd8,
    roughness: 0.74,
  });
  const sennitMat = new THREE.MeshStandardMaterial({
    color: 0x4b2d17,
    roughness: 0.86,
  });
  const pandanusMat = new THREE.MeshStandardMaterial({
    color: 0xd9bc84,
    roughness: 0.84,
  });
  const pearlShellMat = new THREE.MeshStandardMaterial({
    color: 0xeef5f4,
    roughness: 0.25,
    metalness: 0.28,
  });
  const blackPearlMat = new THREE.MeshStandardMaterial({
    color: 0x2e4a52,
    roughness: 0.22,
    metalness: 0.38,
  });
  const tiLeafMat = new THREE.MeshStandardMaterial({
    color: 0x3b762f,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const kuraRedMat = new THREE.MeshStandardMaterial({
    color: 0xc82d22,
    roughness: 0.62,
  });
  const kuraGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe9a934,
    roughness: 0.58,
  });
  const tatauMat = new THREE.MeshStandardMaterial({
    color: 0x1c252c,
    roughness: 0.74,
    side: THREE.DoubleSide,
  });

  // Key vertical landmarks scaled proportionally to totalHeightM
  const hipY = H * 0.525;
  const waistY = H * 0.585;
  const shoulderY = H * 0.815;
  const neckBaseY = H * 0.845;
  const headCenterY = H - spec.headRadiusM * 1.05;

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0.0, hipY, 0.0);
  root.add(pelvisGroup);

  // -------------------------------------------------------------------------
  // 1. Bare Feet, Sculpted Calves & Thighs (Wide Balanced Sea-Legs Stance)
  // -------------------------------------------------------------------------
  const stanceHalfX = spec.hipWidthM * 0.44;
  const legLen = hipY;
  const thighLen = legLen * 0.5;
  const shinLen = legLen * 0.44;
  const ankleY = legLen * 0.06;

  const legs = {};
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    const zStanceOffset = side < 0 ? -0.055 : 0.065; // Left foot slightly forward, right foot braced aft
    hipPivot.position.set(side * stanceHalfX, 0.0, zStanceOffset);
    hipPivot.rotation.z = side * -0.045;
    pelvisGroup.add(hipPivot);

    // Articulated thigh (hip -> knee) and shin (knee -> ankle)
    const rThigh = 0.066 * lt;
    const rKnee = 0.047 * lt;
    const rCalf = 0.051 * lt;
    const rAnkle = 0.032 * lt;

    const thighGeo = createLoftedBodyPartGeometry([
      { y: -thighLen, rx: rKnee, rz: rKnee * 1.04, oz: -0.006 },
      { y: -thighLen * 0.45, rx: rThigh * 0.94, rz: rThigh * 1.02 },
      { y: 0.02, rx: rThigh, rz: rThigh * 1.06 },
    ]);
    const thighMesh = new THREE.Mesh(thighGeo, skinMat);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0.0, -thighLen, 0.0);
    hipPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(rKnee * 0.96, 8, 8),
      skinMat
    );
    kneePivot.add(kneeCap);

    const shinBottomY = -hipY + ankleY + thighLen; // negative offset below kneePivot
    const shinGeo = createLoftedBodyPartGeometry([
      { y: shinBottomY, rx: rAnkle, rz: rAnkle * 1.08 },
      { y: shinBottomY + shinLen * 0.56, rx: rCalf, rz: rCalf * 1.12, oz: 0.01 },
      { y: 0.0, rx: rKnee, rz: rKnee * 1.04, oz: -0.006 },
    ]);
    const shinMesh = new THREE.Mesh(shinGeo, skinMat);
    shinMesh.castShadow = true;
    shinMesh.receiveShadow = true;
    kneePivot.add(shinMesh);

    // Sculpted bare Polynesian foot planted on the deck / sand (-Z toes)
    const footGrp = new THREE.Group();
    footGrp.position.set(0.0, -hipY + 0.026 + thighLen, -0.038);
    footGrp.rotation.y = side * -0.08;
    const footMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.076 * lt, 0.044, 0.195 * lt),
      skinMat
    );
    footMesh.castShadow = true;
    footGrp.add(footMesh);
    const heel = new THREE.Mesh(
      new THREE.SphereGeometry(0.035 * lt, 8, 8),
      skinMat
    );
    heel.position.set(0, -0.003, 0.072 * lt);
    footGrp.add(heel);
    kneePivot.add(footGrp);

    // Difficulty-specific leg tatau & ankle bindings
    if (spec.id === Difficulty.EASY && side === 1) {
      // Braided pandanus youth ankle cord
      const anklet = new THREE.Mesh(
        new THREE.TorusGeometry(rAnkle * 1.08, 0.008, 6, 14),
        pandanusMat
      );
      anklet.rotation.x = Math.PI * 0.5;
      anklet.position.y = shinBottomY + 0.035;
      kneePivot.add(anklet);
    } else if (spec.id === Difficulty.MEDIUM && side === -1) {
      // First initiation calf tatau bands on left leg
      addTatauBands(
        kneePivot,
        [
          { y: shinBottomY + shinLen * 0.48, r: rCalf * 1.05, h: 0.026 },
          { y: shinBottomY + shinLen * 0.62, r: rCalf * 1.04, h: 0.018 },
        ],
        tatauMat
      );
    } else if (spec.id === Difficulty.HARD || spec.id === Difficulty.MASTER_NAVIGATOR) {
      // Full seasoned navigator calf & lower-thigh tatau bands on both legs
      addTatauBands(
        hipPivot,
        [{ y: -thighLen * 0.72, r: rThigh * 0.92, h: 0.032 }],
        tatauMat
      );
      addTatauBands(
        kneePivot,
        [
          { y: shinBottomY + shinLen * 0.36, r: rCalf * 0.98, h: 0.026 },
          { y: shinBottomY + shinLen * 0.56, r: rCalf * 1.07, h: 0.034 },
          { y: shinBottomY + shinLen * 0.74, r: rKnee * 1.06, h: 0.022 },
        ],
        tatauMat
      );
      if (spec.id === Difficulty.MASTER_NAVIGATOR) {
        const sennitAnklet = new THREE.Mesh(
          new THREE.TorusGeometry(rAnkle * 1.12, 0.009, 6, 14),
          sennitMat
        );
        sennitAnklet.rotation.x = Math.PI * 0.5;
        sennitAnklet.position.y = shinBottomY + 0.032;
        kneePivot.add(sennitAnklet);
      }
    }

    legs[side < 0 ? 'left' : 'right'] = {
      hipPivot,
      kneePivot,
      footGrp,
      baseZ: zStanceOffset,
      side,
    };
  }

  // -------------------------------------------------------------------------
  // 2. Traditional Polynesian Waist Attire (Pareu / Lavalava / Ta'ovala)
  // -------------------------------------------------------------------------
  const skirtTopY = waistY - hipY + 0.015;
  if (spec.id === Difficulty.EASY) {
    const pareu = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.55,
      topRz: spec.chestDepthM * 0.56,
      botRx: spec.hipWidthM * 0.76,
      botRz: spec.chestDepthM * 0.78,
      height: H * 0.255,
      baseRgb: [0.87, 0.76, 0.56],
      bandRgb: [0.55, 0.33, 0.18],
      trimRgb: [0.25, 0.15, 0.09],
      wovenCheck: true,
    });
    pareu.position.y = skirtTopY;
    pelvisGroup.add(pareu);
  } else if (spec.id === Difficulty.MEDIUM) {
    const pareu = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.56,
      topRz: spec.chestDepthM * 0.56,
      botRx: spec.hipWidthM * 0.78,
      botRz: spec.chestDepthM * 0.8,
      height: H * 0.265,
      baseRgb: [0.71, 0.3, 0.17],
      bandRgb: [0.92, 0.85, 0.7],
      trimRgb: [0.16, 0.11, 0.09],
      wovenCheck: false,
    });
    pareu.position.y = skirtTopY;
    pelvisGroup.add(pareu);
  } else if (spec.id === Difficulty.HARD) {
    // Under-pareu in deep madder tapa + shorter finely woven ta'ovala pandanus overskirt
    const underPareu = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.55,
      topRz: spec.chestDepthM * 0.55,
      botRx: spec.hipWidthM * 0.8,
      botRz: spec.chestDepthM * 0.82,
      height: H * 0.285,
      baseRgb: [0.58, 0.2, 0.14],
      bandRgb: [0.9, 0.82, 0.66],
      trimRgb: [0.15, 0.1, 0.08],
    });
    underPareu.position.y = skirtTopY;
    pelvisGroup.add(underPareu);

    const taovala = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.59,
      topRz: spec.chestDepthM * 0.59,
      botRx: spec.hipWidthM * 0.76,
      botRz: spec.chestDepthM * 0.78,
      height: H * 0.185,
      baseRgb: [0.81, 0.65, 0.4],
      bandRgb: [0.36, 0.22, 0.12],
      trimRgb: [0.28, 0.16, 0.09],
      wovenCheck: true,
    });
    taovala.position.y = skirtTopY + 0.01;
    pelvisGroup.add(taovala);
  } else {
    // Master Navigator: Ceremonial crimson-mulberry tapa below knees + plaited elder's ta'ovala mat
    const masterPareu = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.56,
      topRz: spec.chestDepthM * 0.56,
      botRx: spec.hipWidthM * 0.84,
      botRz: spec.chestDepthM * 0.85,
      height: H * 0.32,
      baseRgb: [0.46, 0.14, 0.12],
      bandRgb: [0.89, 0.8, 0.63],
      trimRgb: [0.16, 0.1, 0.08],
    });
    masterPareu.position.y = skirtTopY;
    pelvisGroup.add(masterPareu);

    const masterMatWrap = createPareuSkirtMesh({
      topRx: spec.waistWidthM * 0.6,
      topRz: spec.chestDepthM * 0.6,
      botRx: spec.hipWidthM * 0.79,
      botRz: spec.chestDepthM * 0.8,
      height: H * 0.205,
      baseRgb: [0.83, 0.69, 0.44],
      bandRgb: [0.58, 0.15, 0.12],
      trimRgb: [0.25, 0.15, 0.09],
      wovenCheck: true,
    });
    masterMatWrap.position.y = skirtTopY + 0.012;
    pelvisGroup.add(masterMatWrap);
  }

  // Braided sennit / plaited pandanus waist sash (tatua) + knotted side tassels
  const beltRadiusX = spec.waistWidthM * 0.58;
  const beltRadiusZ = spec.chestDepthM * 0.58;
  const beltGeo = new THREE.TorusGeometry(1.0, 0.055, 8, 28);
  beltGeo.rotateX(Math.PI * 0.5);
  const beltMesh = new THREE.Mesh(
    beltGeo,
    spec.id === Difficulty.MEDIUM ? pandanusMat : sennitMat
  );
  beltMesh.scale.set(beltRadiusX, 0.52, beltRadiusZ);
  beltMesh.position.y = skirtTopY - 0.005;
  pelvisGroup.add(beltMesh);

  for (const tOff of [-0.02, 0.022]) {
    const tassel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.016, H * 0.13, 6),
      sennitMat
    );
    tassel.position.set(-beltRadiusX * 0.96, skirtTopY - H * 0.068, tOff);
    tassel.rotation.z = 0.09;
    pelvisGroup.add(tassel);
  }

  // Apprentice woven pandanus star-shell pouch at left hip; Master Navigator carved ironwood whisk token
  if (spec.id === Difficulty.EASY) {
    const pouch = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 10),
      pandanusMat
    );
    pouch.scale.set(0.75, 1.05, 0.95);
    pouch.position.set(-beltRadiusX * 1.05, skirtTopY - 0.045, 0.03);
    pelvisGroup.add(pouch);
  } else if (spec.id === Difficulty.MASTER_NAVIGATOR) {
    const tokenStaff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.5 })
    );
    tokenStaff.position.set(-beltRadiusX * 1.04, skirtTopY - 0.075, 0.04);
    tokenStaff.rotation.z = 0.18;
    tokenStaff.rotation.x = 0.14;
    pelvisGroup.add(tokenStaff);
  }

  // -------------------------------------------------------------------------
  // 3. Sculpted Torso, Chest Ornaments, Shoulder Garments & Kahu Tapa Cloak
  // -------------------------------------------------------------------------
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0.0, waistY - hipY, 0.0);
  pelvisGroup.add(torsoGroup);

  const torsoH = neckBaseY - waistY;
  const torsoRings = [
    { y: -0.02, rx: spec.waistWidthM * 0.5, rz: spec.chestDepthM * 0.48, oz: 0.0 },
    { y: torsoH * 0.34, rx: spec.chestWidthM * 0.47, rz: spec.chestDepthM * 0.5, oz: 0.0 },
    { y: torsoH * 0.72, rx: spec.chestWidthM * 0.52, rz: spec.chestDepthM * 0.52, oz: -0.005 },
    { y: torsoH * 0.92, rx: spec.shoulderWidthM * 0.45, rz: spec.chestDepthM * 0.44, oz: 0.0 },
    { y: torsoH * 1.03, rx: spec.headRadiusM * 0.52, rz: spec.headRadiusM * 0.52, oz: 0.0 },
  ];
  const torsoGeo = createLoftedBodyPartGeometry(torsoRings);
  const torsoMesh = new THREE.Mesh(torsoGeo, skinMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Neck cylinder
  const neckLen = headCenterY - neckBaseY;
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(
      spec.headRadiusM * 0.44,
      spec.headRadiusM * 0.5,
      neckLen + 0.04,
      12
    ),
    skinMat
  );
  neck.position.y = torsoH + neckLen * 0.42;
  torsoGroup.add(neck);

  // Difficulty-specific Upper-Body Polynesian Attire & Necklaces
  let cloakData = null;

  if (spec.id === Difficulty.EASY) {
    // Surface-conforming braided sennit-pandanus crossbody pouch cord (right shoulder -> left-hip star pouch)
    const pouchCord = createTorsoCrossbodyBandMesh({
      torsoRings,
      torsoH,
      shoulderSide: 1,
      halfWidth: 0.012,
      thickness: 0.005,
      liftM: 0.0025,
      variant: 'braided_cord',
    });
    torsoGroup.add(pouchCord);

    const neckCord = new THREE.Mesh(
      new THREE.TorusGeometry(spec.headRadiusM * 0.74, 0.007, 6, 18),
      sennitMat
    );
    neckCord.rotation.x = Math.PI * 0.5 + 0.22;
    neckCord.position.set(0, torsoH * 0.9, -0.015);
    torsoGroup.add(neckCord);

    for (const cAng of [-0.35, 0.0, 0.35]) {
      const cowrie = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 8, 8),
        pearlShellMat
      );
      cowrie.scale.set(0.75, 1.2, 0.65);
      cowrie.position.set(
        Math.sin(cAng) * 0.055,
        torsoH * 0.85,
        -spec.chestDepthM * 0.5
      );
      torsoGroup.add(cowrie);
    }
  } else if (spec.id === Difficulty.MEDIUM) {
    // Surface-conforming patterned mulberry barkcloth kihei sash (left shoulder -> right waist)
    const kiheiSash = createTorsoCrossbodyBandMesh({
      torsoRings,
      torsoH,
      shoulderSide: -1,
      halfWidth: 0.038,
      thickness: 0.006,
      liftM: 0.003,
      variant: 'kihei_sash',
    });
    torsoGroup.add(kiheiSash);

    // Black-lip pearl-shell crescent pendant on chest
    const cord = new THREE.Mesh(
      new THREE.TorusGeometry(spec.headRadiusM * 0.78, 0.007, 6, 18),
      sennitMat
    );
    cord.rotation.x = Math.PI * 0.5 + 0.24;
    cord.position.set(0, torsoH * 0.9, -0.014);
    torsoGroup.add(cord);

    const crescent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.01, 14),
      blackPearlMat
    );
    crescent.rotation.x = Math.PI * 0.5 - 0.12;
    crescent.position.set(0, torsoH * 0.76, -spec.chestDepthM * 0.54);
    torsoGroup.add(crescent);
  } else if (spec.id === Difficulty.HARD) {
    // Layered auti (ti-leaf) voyaging shoulder collar fanning around shoulders & upper back
    const leafGeo = new THREE.ConeGeometry(0.036, 0.17, 4);
    leafGeo.translate(0, -0.085, 0);
    leafGeo.scale(1.0, 1.0, 0.22);
    const leafCount = 18;
    for (let i = 0; i < leafCount; i += 1) {
      const ang = (i / leafCount) * Math.PI * 2.0;
      const leaf = new THREE.Mesh(leafGeo, tiLeafMat);
      const rx = spec.shoulderWidthM * 0.43;
      const rz = spec.chestDepthM * 0.48;
      leaf.position.set(
        Math.cos(ang) * rx,
        torsoH * 0.92,
        Math.sin(ang) * rz
      );
      leaf.rotation.y = -ang + Math.PI * 0.5;
      leaf.rotation.x = 0.48;
      torsoGroup.add(leaf);
    }

    // Carved whalebone & pearl-shell rei-miro chest gorget (-Z front)
    const gorget = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.018, 8, 16, Math.PI * 1.15),
      pearlShellMat
    );
    gorget.rotation.z = Math.PI * 0.92;
    gorget.rotation.x = -0.18;
    gorget.position.set(0, torsoH * 0.79, -spec.chestDepthM * 0.52);
    torsoGroup.add(gorget);
  } else {
    // Master Navigator: Sacred tiered pearl-shell & kura-trimmed taumi gorget + Kahu Tapa cloak!
    const taumi = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.024, 8, 18, Math.PI * 1.2),
      pearlShellMat
    );
    taumi.rotation.z = Math.PI * 0.9;
    taumi.rotation.x = -0.2;
    taumi.position.set(0, torsoH * 0.79, -spec.chestDepthM * 0.53);
    torsoGroup.add(taumi);

    const taumiTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.011, 6, 18, Math.PI * 1.15),
      kuraRedMat
    );
    taumiTrim.rotation.z = Math.PI * 0.92;
    taumiTrim.rotation.x = -0.2;
    taumiTrim.position.set(0, torsoH * 0.78, -spec.chestDepthM * 0.52);
    torsoGroup.add(taumiTrim);

    // Shoulder clasps & flowing ceremonial Kahu Tapa cloak down the back (+Z)
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.012, 10),
        pearlShellMat
      );
      clasp.rotation.x = Math.PI * 0.4;
      clasp.position.set(
        side * spec.shoulderWidthM * 0.34,
        torsoH * 0.91,
        -spec.chestDepthM * 0.36
      );
      torsoGroup.add(clasp);
    }

    const cloakPivot = new THREE.Group();
    const cloakPivotY = torsoH * 0.93;
    cloakPivot.position.set(0.0, cloakPivotY, 0.0);
    cloakData = createKahuTapaCloakMesh(spec.shoulderWidthM, H * 0.54);
    cloakData.pivot = cloakPivot;
    cloakData.pivotY = cloakPivotY;
    cloakData.torsoRings = torsoRings;
    cloakPivot.add(cloakData.mesh);
    torsoGroup.add(cloakPivot);
  }

  // -------------------------------------------------------------------------
  // 4. Articulated Arms & Hands (Right Arm Tending Steering Sweep, Left Steady)
  // -------------------------------------------------------------------------
  const upperArmLen = H * 0.175;
  const forearmLen = H * 0.155;
  const rShoulder = 0.048 * lt;
  const rElbow = 0.036 * lt;
  const rWrist = 0.027 * lt;

  const arms = {};
  for (const side of [-1, 1]) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(
      side * spec.shoulderWidthM * 0.48,
      torsoH * 0.88,
      0.0
    );
    torsoGroup.add(shoulderPivot);

    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(rShoulder * 1.06, 10, 10),
      skinMat
    );
    shoulderPivot.add(deltoid);

    const upperArmGeo = createLoftedBodyPartGeometry([
      { y: -upperArmLen, rx: rElbow, rz: rElbow },
      { y: -upperArmLen * 0.48, rx: rShoulder * 0.9, rz: rShoulder * 0.94 },
      { y: 0.0, rx: rShoulder, rz: rShoulder },
    ]);
    const upperArm = new THREE.Mesh(upperArmGeo, skinMat);
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    if (spec.id === Difficulty.HARD || spec.id === Difficulty.MASTER_NAVIGATOR) {
      // Bold Polynesian shoulder / bicep tatau sleeves
      addTatauBands(
        shoulderPivot,
        [
          { y: -upperArmLen * 0.24, r: rShoulder * 0.98, h: 0.034 },
          { y: -upperArmLen * 0.52, r: rShoulder * 0.91, h: 0.026 },
        ],
        tatauMat
      );
    }

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0.0, -upperArmLen, 0.0);
    shoulderPivot.add(elbowPivot);

    const elbowJoint = new THREE.Mesh(
      new THREE.SphereGeometry(rElbow * 0.96, 8, 8),
      skinMat
    );
    elbowPivot.add(elbowJoint);

    const forearmGeo = createLoftedBodyPartGeometry([
      { y: -forearmLen, rx: rWrist, rz: rWrist * 1.08 },
      { y: -forearmLen * 0.42, rx: rElbow * 0.94, rz: rElbow * 0.98 },
      { y: 0.0, rx: rElbow, rz: rElbow },
    ]);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    if (
      (spec.id === Difficulty.MEDIUM && side === 1) ||
      spec.id === Difficulty.HARD ||
      spec.id === Difficulty.MASTER_NAVIGATOR
    ) {
      addTatauBands(
        elbowPivot,
        [
          { y: -forearmLen * 0.36, r: rElbow * 0.92, h: 0.024 },
          { y: -forearmLen * 0.68, r: rWrist * 1.12, h: 0.02 },
        ],
        tatauMat
      );
    }

    if (spec.id === Difficulty.MEDIUM || spec.id === Difficulty.MASTER_NAVIGATOR) {
      const wristlet = new THREE.Mesh(
        new THREE.TorusGeometry(rWrist * 1.15, 0.008, 6, 12),
        spec.id === Difficulty.MEDIUM ? pearlShellMat : sennitMat
      );
      wristlet.rotation.x = Math.PI * 0.5;
      wristlet.position.y = -forearmLen + 0.018;
      elbowPivot.add(wristlet);
    }

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(rWrist * 1.25, 8, 8),
      skinMat
    );
    hand.scale.set(0.85, 1.35, 1.05);
    hand.position.set(0.0, -forearmLen - 0.026 * lt, 0.0);
    elbowPivot.add(hand);

    arms[side < 0 ? 'left' : 'right'] = { shoulderPivot, elbowPivot };
  }

  // Default poised wayfinder arm pose:
  // Right arm (+X) reaches down-and-outboard to grip/tend the Hoe Uli steering sweep tiller;
  // Left arm (-X) rests poised slightly outboard & forward for sea balance.
  arms.right.shoulderPivot.rotation.set(-0.22, 0.0, 0.18);
  arms.right.elbowPivot.rotation.set(0.36, 0.0, -0.08);

  arms.left.shoulderPivot.rotation.set(0.16, 0.0, -0.16);
  arms.left.elbowPivot.rotation.set(0.34, 0.0, 0.06);

  // -------------------------------------------------------------------------
  // 5. Sculpted Head, Facial Features, Gray Beard & Traditional Headgear
  // -------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0.0, headCenterY - waistY, 0.0);
  torsoGroup.add(headGroup);

  const R = spec.headRadiusM;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 16), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Nose bridge (-Z forward face), ears, brow & dark eyes
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.16, R * 0.38, 6),
    skinMat
  );
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0.0, -R * 0.04, -R * 0.96);
  headGroup.add(nose);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x160f0b,
    roughness: 0.3,
  });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(R * 0.09, 8, 8), eyeMat);
    eye.position.set(side * R * 0.32, R * 0.08, -R * 0.88);
    headGroup.add(eye);

    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(R * 0.26, R * 0.055, R * 0.08),
      spec.id === Difficulty.MASTER_NAVIGATOR ? silverBeardMat : hairMat
    );
    brow.position.set(side * R * 0.33, R * 0.22, -R * 0.88);
    brow.rotation.z = side * -0.08;
    headGroup.add(brow);

    const ear = new THREE.Mesh(new THREE.SphereGeometry(R * 0.19, 8, 8), skinMat);
    ear.scale.set(0.42, 0.95, 0.65);
    ear.position.set(side * R * 0.91, -R * 0.02, 0.02);
    headGroup.add(ear);
  }

  // Hairstyles, Headbands, Plumes & Master Navigator's Full Gray Beard
  if (spec.id === Difficulty.EASY) {
    // Youth wavy hair cap + nape curls + braided green ti-leaf headband + white tipanie blossoms
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.04, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairCap.scale.set(0.95, 1.06, 1.02);
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);

    for (let i = -3; i <= 3; i += 1) {
      const lock = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.25, 8, 8),
        hairMat
      );
      lock.scale.set(0.85, 1.45, 0.85);
      const ang = i * 0.34;
      lock.position.set(
        Math.sin(ang) * R * 0.86,
        -R * 0.28,
        Math.cos(ang) * R * 0.88 + 0.015
      );
      headGroup.add(lock);
    }

    const tiBand = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.96, R * 0.11, 7, 22),
      tiLeafMat
    );
    tiBand.rotation.x = Math.PI * 0.5 - 0.12;
    tiBand.position.y = R * 0.3;
    headGroup.add(tiBand);

    // Trailing green ti-leaf ribbons at back of headband (+Z)
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.14, 0.006),
        tiLeafMat
      );
      tail.position.set(side * 0.022, R * 0.02, R * 1.03);
      tail.rotation.z = side * -0.18;
      tail.rotation.x = 0.22;
      headGroup.add(tail);
    }

    // Two white tipanie (frangipani) blossoms tucked over right temple
    for (let b = 0; b < 2; b += 1) {
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.16, 8, 8),
        pearlShellMat
      );
      flower.scale.set(1.0, 0.85, 0.55);
      flower.position.set(
        R * 0.95,
        R * (0.28 - b * 0.12),
        -R * 0.15 + b * 0.03
      );
      headGroup.add(flower);
    }
  } else if (spec.id === Difficulty.MEDIUM) {
    // Young Adult Wayfinder: High topknot (puahi) + plaited cowrie headband + frigatebird feather
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.04, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hairCap.scale.set(0.95, 1.07, 1.02);
    hairCap.rotation.x = -0.25;
    headGroup.add(hairCap);

    const topknot = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.44, 12, 10),
      hairMat
    );
    topknot.scale.set(0.9, 1.18, 0.95);
    topknot.position.set(0.0, R * 1.14, R * 0.22);
    headGroup.add(topknot);

    const knotWrap = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.28, 0.009, 6, 14),
      sennitMat
    );
    knotWrap.rotation.x = Math.PI * 0.5 - 0.2;
    knotWrap.position.set(0.0, R * 0.92, R * 0.18);
    headGroup.add(knotWrap);

    const browBand = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.97, R * 0.1, 7, 22),
      pandanusMat
    );
    browBand.rotation.x = Math.PI * 0.5 - 0.1;
    browBand.position.y = R * 0.28;
    headGroup.add(browBand);

    // Sleek dark frigatebird ('iwa) tail feather rising from right side of headband
    const plume = createFeatherPlume(0.24, 0.028, 0x1b2229, 0x3b4d5e);
    plume.position.set(R * 0.88, R * 0.32, R * 0.2);
    plume.rotation.x = -0.35;
    plume.rotation.z = -0.18;
    headGroup.add(plume);
  } else if (spec.id === Difficulty.HARD) {
    // Seasoned 30yo Navigator: Long cascading black hair + crimson kura circlet & twin tropicbird plumes
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.05, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.66),
      hairMat
    );
    hairCap.scale.set(0.96, 1.08, 1.04);
    hairCap.rotation.x = -0.28;
    headGroup.add(hairCap);

    // Flowing hair mane cascading down back (+Z) between shoulder blades
    const maneGeo = createLoftedBodyPartGeometry([
      { y: -R * 2.55, rx: R * 0.72, rz: R * 0.22, oz: R * 0.92 },
      { y: -R * 1.45, rx: R * 0.88, rz: R * 0.34, oz: R * 0.86 },
      { y: -R * 0.35, rx: R * 0.94, rz: R * 0.42, oz: R * 0.68 },
      { y: R * 0.35, rx: R * 0.82, rz: R * 0.38, oz: R * 0.52 },
    ]);
    const mane = new THREE.Mesh(maneGeo, hairMat);
    mane.castShadow = true;
    headGroup.add(mane);

    const kuraCirclet = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.99, R * 0.125, 8, 24),
      kuraRedMat
    );
    kuraCirclet.rotation.x = Math.PI * 0.5 - 0.1;
    kuraCirclet.position.y = R * 0.32;
    headGroup.add(kuraCirclet);

    for (const side of [-1, 1]) {
      const plume = createFeatherPlume(0.28, 0.03, 0xf2ece0, 0xc82d22);
      plume.position.set(side * R * 0.42, R * 0.38, R * 0.88);
      plume.rotation.x = -0.48;
      plume.rotation.z = side * -0.14;
      headGroup.add(plume);
    }
  } else {
    // Master Navigator (50yo): Streaked charcoal-silver crown hair, FULL SILVER-GRAY BEARD,
    // and sacred golden-crimson kura feather & pearl-shell headdress!
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.05, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hairMat
    );
    hairCap.scale.set(0.96, 1.08, 1.04);
    hairCap.rotation.x = -0.3;
    headGroup.add(hairCap);

    // Silver-streaked temple & nape locks visible from rear, side & front
    for (const side of [-1, 1]) {
      const silverTemple = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.32, 10, 8),
        silverBeardMat
      );
      silverTemple.scale.set(0.55, 1.45, 0.92);
      silverTemple.position.set(side * R * 0.86, -R * 0.16, R * 0.12);
      headGroup.add(silverTemple);
    }

    const napeSilver = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.56, 12, 10),
      darkHairStreakMat
    );
    napeSilver.scale.set(1.15, 0.95, 0.65);
    napeSilver.position.set(0.0, -R * 0.38, R * 0.84);
    headGroup.add(napeSilver);

    const elderKnot = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.46, 12, 10),
      silverBeardMat
    );
    elderKnot.scale.set(0.95, 1.12, 0.95);
    elderKnot.position.set(0.0, R * 1.12, R * 0.24);
    headGroup.add(elderKnot);

    // Full Sculpted Silver-Gray Polynesian Beard & Mustache (-Z face & jawline)
    const beardGeo = createLoftedBodyPartGeometry([
      { y: -R * 1.68, rx: R * 0.38, rz: R * 0.28, oz: -R * 0.68 },
      { y: -R * 1.18, rx: R * 0.62, rz: R * 0.44, oz: -R * 0.62 },
      { y: -R * 0.65, rx: R * 0.78, rz: R * 0.56, oz: -R * 0.46 },
      { y: -R * 0.22, rx: R * 0.82, rz: R * 0.52, oz: -R * 0.34 },
    ]);
    const beardMesh = new THREE.Mesh(beardGeo, silverBeardMat);
    beardMesh.castShadow = true;
    headGroup.add(beardMesh);

    // Mustache sweeping from beneath nose into full gray beard
    for (const side of [-1, 1]) {
      const stache = new THREE.Mesh(
        new THREE.SphereGeometry(R * 0.24, 8, 8),
        silverBeardMat
      );
      stache.scale.set(1.25, 0.48, 0.62);
      stache.position.set(side * R * 0.22, -R * 0.28, -R * 0.88);
      stache.rotation.z = side * -0.28;
      headGroup.add(stache);
    }

    // Sacred Master's Headdress: braided sennit + pearl discs + fan of golden & crimson kura feathers
    const crownBand = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.0, R * 0.13, 8, 24),
      sennitMat
    );
    crownBand.rotation.x = Math.PI * 0.5 - 0.1;
    crownBand.position.y = R * 0.34;
    headGroup.add(crownBand);

    for (let d = 0; d < 8; d += 1) {
      const ang = (d / 8) * Math.PI * 2.0;
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.006, 8),
        pearlShellMat
      );
      disc.position.set(
        Math.cos(ang) * R * 1.11,
        R * 0.34 - Math.sin(ang) * R * 0.1,
        Math.sin(ang) * R * 1.11
      );
      disc.rotation.z = Math.PI * 0.5;
      disc.rotation.y = -ang;
      headGroup.add(disc);
    }

    // Upright golden-amber & crimson kura feather fan
    const fanCount = 7;
    for (let f = 0; f < fanCount; f += 1) {
      const norm = (f / (fanCount - 1)) * 2.0 - 1.0; // -1 .. +1
      const isCenter = Math.abs(norm) < 0.35;
      const fLen = (isCenter ? 0.22 : 0.17) - Math.abs(norm) * 0.03;
      const feather = createFeatherPlume(
        fLen,
        0.026,
        f % 2 === 0 ? 0xe9a934 : 0xc82d22,
        isCenter ? 0xfff3d1 : null
      );
      const ang = -Math.PI * 0.5 + norm * 0.85;
      feather.position.set(
        Math.cos(ang) * R * 0.96,
        R * 0.42,
        Math.sin(ang) * R * 0.96
      );
      feather.rotation.z = -norm * 0.32;
      feather.rotation.x = -0.18;
      headGroup.add(feather);
    }

    // Golden kura ring binding the elder's silver-streaked crown knot
    const knotGoldRing = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.3, 0.011, 6, 14),
      kuraGoldMat
    );
    knotGoldRing.rotation.set(Math.PI * 0.42, 0, 0);
    elderKnot.add(knotGoldRing);
  }

  const rig = {
    root,
    difficulty: spec.id,
    spec,
    pelvisGroup,
    torsoGroup,
    headGroup,
    arms,
    legs,
    cloakData,
    cloakMesh: cloakData?.mesh || null,
  };

  if (cloakData) {
    updateKahuTapaCloak(rig, 0.0, { windStrength: 0.5, walkAmount: 0.0, steerNorm: 0.0 });
  }

  optimizeArticulatedCharacterRig(
    rig,
    [
      root,
      pelvisGroup,
      torsoGroup,
      headGroup,
      arms.left.shoulderPivot,
      arms.left.elbowPivot,
      arms.right.shoulderPivot,
      arms.right.elbowPivot,
      legs.left.hipPivot,
      legs.left.kneePivot,
      legs.left.footGrp,
      legs.right.hipPivot,
      legs.right.kneePivot,
      legs.right.footGrp,
    ],
    cloakData ? [cloakData.mesh, cloakData.pivot] : []
  );

  return rig;
}

/**
 * Builds the Polynesian Female Elder / Adult Woman NPC 3D rig used across inhabited shores:
 *  - `'kupuna_heiau'` / `'kupuna_village'`: white/silver-streaked hair & chignon bun with braided
 *    ti-leaf & blossom lei po'o, lei niho palaoa, and kihei mantle (Hawai'i Council & Keeper Akura).
 *  - `'adult_woman'`: dark cascading braided hair, ti-leaf blossom circlet, woven tapa bodice
 *    and patterned pareu wrap without heavy elder kihei cloak (Hina, Vaihere, Vaea, Tahia).
 * Shares the exact joint hierarchy of `createPlayerCharacterRig` for `animatePlayerCharacterAshore`.
 */
export function createElderFemaleRig({ variant = 'kupuna_heiau' } = {}) {
  const FEMALE_VARIANTS = {
    kupuna_heiau: {
      id: 'elder_female_heiau',
      title: 'Elder Female Wayfinder',
      totalHeightM: 1.65,
      shoulderWidthM: 0.37,
      chestWidthM: 0.33,
      chestDepthM: 0.215,
      waistWidthM: 0.275,
      hipWidthM: 0.34,
      limbThickness: 0.9,
      skinHex: 0x915432,
      hairHex: 0x6e747d,
      templeBandHex: 0x26282c,
      blossomHex: 0xc82d22,
      kiheiHex: 0x8f281c,
      kiheiVariant: 'kihei',
      hasKihei: true,
      hasFlowingBraid: false,
      skirtHeightRatio: 0.43,
      baseRgb: [0.91, 0.78, 0.44],
      bandRgb: [0.58, 0.17, 0.13],
    },
    kupuna_village: {
      id: 'elder_female_village',
      title: 'Kupuna Village Keeper',
      totalHeightM: 1.65,
      shoulderWidthM: 0.37,
      chestWidthM: 0.33,
      chestDepthM: 0.215,
      waistWidthM: 0.275,
      hipWidthM: 0.34,
      limbThickness: 0.9,
      skinHex: 0x985b38,
      hairHex: 0x6e747d,
      templeBandHex: 0x26282c,
      blossomHex: 0xf6eed6,
      kiheiHex: 0xe4d2ae,
      kiheiVariant: 'royal_kahu',
      hasKihei: true,
      hasFlowingBraid: false,
      skirtHeightRatio: 0.43,
      baseRgb: [0.88, 0.79, 0.62],
      bandRgb: [0.42, 0.24, 0.14],
    },
    adult_woman: {
      id: 'adult_female_mentor',
      title: 'Island Wayfinder & Artisan',
      totalHeightM: 1.67,
      shoulderWidthM: 0.38,
      chestWidthM: 0.335,
      chestDepthM: 0.218,
      waistWidthM: 0.265,
      hipWidthM: 0.335,
      limbThickness: 0.92,
      skinHex: 0x9c5f3b,
      hairHex: 0x1b1511,
      templeBandHex: 0x15100d,
      blossomHex: 0xf8f0d8,
      kiheiHex: 0xcaa472,
      kiheiVariant: 'royal_kahu',
      hasKihei: false,
      hasFlowingBraid: true,
      skirtHeightRatio: 0.36,
      baseRgb: [0.8, 0.58, 0.34],
      bandRgb: [0.26, 0.17, 0.12],
    },
  };
  const cfg = FEMALE_VARIANTS[variant] || FEMALE_VARIANTS.kupuna_heiau;
  const spec = {
    id: cfg.id,
    title: cfg.title,
    totalHeightM: cfg.totalHeightM,
    shoulderWidthM: cfg.shoulderWidthM,
    chestWidthM: cfg.chestWidthM,
    chestDepthM: cfg.chestDepthM,
    waistWidthM: cfg.waistWidthM,
    hipWidthM: cfg.hipWidthM,
    limbThickness: cfg.limbThickness,
    headRadiusM: 0.107,
    skinHex: cfg.skinHex,
    hairHex: cfg.hairHex,
  };
  const H = spec.totalHeightM;
  const lt = spec.limbThickness;
  const R = spec.headRadiusM;

  const root = new THREE.Group();
  root.name = `elder_female_${variant}`;

  const skinMat = new THREE.MeshStandardMaterial({
    color: spec.skinHex,
    roughness: 0.66,
    metalness: 0.03,
  });
  const silverHairMat = new THREE.MeshStandardMaterial({
    color: cfg.hairHex,
    roughness: 0.76,
  });
  const darkHairMat = new THREE.MeshStandardMaterial({
    color: cfg.templeBandHex,
    roughness: 0.78,
  });
  const sennitMat = new THREE.MeshStandardMaterial({
    color: 0x4b2d17,
    roughness: 0.86,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe2,
    roughness: 0.34,
    metalness: 0.12,
  });
  const kukuiMat = new THREE.MeshStandardMaterial({
    color: 0x1e1612,
    roughness: 0.26,
    metalness: 0.18,
  });
  const tiLeafMat = new THREE.MeshStandardMaterial({
    color: 0x3b762f,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: cfg.blossomHex,
    roughness: 0.56,
  });
  const tatauMat = new THREE.MeshStandardMaterial({
    color: 0x1c252c,
    roughness: 0.74,
    side: THREE.DoubleSide,
  });
  const kiheiMat = new THREE.MeshStandardMaterial({
    color: cfg.kiheiHex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });

  const hipY = H * 0.525;
  const waistY = H * 0.585;
  const neckBaseY = H * 0.845;
  const headCenterY = H - R * 1.05;

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0.0, hipY, 0.0);
  root.add(pelvisGroup);

  // 1. Bare Feet & Lower Limbs under Long Ceremonial Kapa Pa'u
  const stanceHalfX = spec.hipWidthM * 0.4;
  const legLen = hipY;
  const thighLen = legLen * 0.5;
  const shinLen = legLen * 0.44;
  const ankleY = legLen * 0.06;

  const legs = {};
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    const zStanceOffset = side < 0 ? -0.035 : 0.045;
    hipPivot.position.set(side * stanceHalfX, 0.0, zStanceOffset);
    hipPivot.rotation.z = side * -0.025;
    pelvisGroup.add(hipPivot);

    const rThigh = 0.062 * lt;
    const rKnee = 0.044 * lt;
    const rCalf = 0.047 * lt;
    const rAnkle = 0.03 * lt;

    const thighMesh = new THREE.Mesh(
      createLoftedBodyPartGeometry([
        { y: -thighLen, rx: rKnee, rz: rKnee * 1.04, oz: -0.005 },
        { y: -thighLen * 0.45, rx: rThigh * 0.94, rz: rThigh * 1.02 },
        { y: 0.02, rx: rThigh, rz: rThigh * 1.06 },
      ]),
      skinMat
    );
    thighMesh.castShadow = true;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0.0, -thighLen, 0.0);
    hipPivot.add(kneePivot);

    const shinBottomY = -hipY + ankleY + thighLen;
    const shinMesh = new THREE.Mesh(
      createLoftedBodyPartGeometry([
        { y: shinBottomY, rx: rAnkle, rz: rAnkle * 1.08 },
        { y: shinBottomY + shinLen * 0.56, rx: rCalf, rz: rCalf * 1.1, oz: 0.008 },
        { y: 0.0, rx: rKnee, rz: rKnee * 1.04, oz: -0.005 },
      ]),
      skinMat
    );
    shinMesh.castShadow = true;
    kneePivot.add(shinMesh);

    const footGrp = new THREE.Group();
    footGrp.position.set(0.0, -hipY + 0.026 + thighLen, -0.034);
    footGrp.rotation.y = side * -0.06;
    const footMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.072 * lt, 0.042, 0.185 * lt),
      skinMat
    );
    footMesh.castShadow = true;
    footGrp.add(footMesh);
    kneePivot.add(footGrp);

    legs[side < 0 ? 'left' : 'right'] = {
      hipPivot,
      kneePivot,
      footGrp,
      baseZ: zStanceOffset,
      side,
    };
  }

  // 2. Woven Kapa Pa'u Skirt / Patterned Pareu with Stamped 'Ohe Kapala Hem Borders
  const skirtTopY = waistY - hipY + 0.02;
  const baseRgb = cfg.baseRgb;
  const bandRgb = cfg.bandRgb;
  const trimRgb = [0.16, 0.12, 0.1];
  const kapalaSkirt = createPareuSkirtMesh({
    topRx: spec.waistWidthM * 0.56,
    topRz: spec.chestDepthM * 0.56,
    botRx: spec.hipWidthM * 0.74,
    botRz: spec.chestDepthM * 0.88,
    height: H * cfg.skirtHeightRatio,
    baseRgb,
    bandRgb,
    trimRgb,
    colorFn: (u, v) => {
      const zig = Math.abs(((u * 16.0) % 1.0) * 2.0 - 1.0);
      const wave = Math.sin(u * Math.PI * 10.0 + v * 3.0);
      if (v > 0.91) return trimRgb;
      if (v > 0.78) return zig > 0.42 ? bandRgb : baseRgb;
      if (v > 0.68 && v < 0.73) return bandRgb;
      return wave > 0.62 ? bandRgb : baseRgb;
    },
  });
  kapalaSkirt.position.y = skirtTopY;
  pelvisGroup.add(kapalaSkirt);

  // Braided dark sennit & kapa waist girdle
  const waistBeltGeo = new THREE.TorusGeometry(1.0, 0.052, 8, 28);
  waistBeltGeo.rotateX(Math.PI * 0.5);
  const waistBelt = new THREE.Mesh(waistBeltGeo, sennitMat);
  waistBelt.scale.set(spec.waistWidthM * 0.57, 0.52, spec.chestDepthM * 0.57);
  waistBelt.position.y = skirtTopY - 0.004;
  pelvisGroup.add(waistBelt);

  // 3. Sculpted Female Torso, Kapa Wrap Bodice, Kihei Shoulder Mantle & Lei Niho Palaoa
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0.0, waistY - hipY, 0.0);
  pelvisGroup.add(torsoGroup);

  const torsoH = neckBaseY - waistY;
  const torsoRings = [
    { y: -0.02, rx: spec.waistWidthM * 0.5, rz: spec.chestDepthM * 0.48, oz: 0.0 },
    { y: torsoH * 0.34, rx: spec.chestWidthM * 0.47, rz: spec.chestDepthM * 0.51, oz: 0.0 },
    { y: torsoH * 0.68, rx: spec.chestWidthM * 0.52, rz: spec.chestDepthM * 0.55, oz: -0.01 },
    { y: torsoH * 0.92, rx: spec.shoulderWidthM * 0.45, rz: spec.chestDepthM * 0.43, oz: 0.0 },
    { y: torsoH * 1.03, rx: R * 0.5, rz: R * 0.5, oz: 0.0 },
  ];
  const torsoMesh = new THREE.Mesh(createLoftedBodyPartGeometry(torsoRings), skinMat);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Upper fitted Kapa Bodice hugging chest cleanly from waist to underarm crest (`torsoH * 0.78`)
  const bodiceRings = torsoRings
    .slice(0, 3)
    .map((rg) => ({ y: rg.y, rx: rg.rx + 0.009, rz: rg.rz + 0.009, oz: rg.oz ?? 0.0 }));
  bodiceRings.push({
    y: torsoH * 0.78,
    rx: spec.chestWidthM * 0.5,
    rz: spec.chestDepthM * 0.52,
    oz: -0.006,
  });
  const bodiceMesh = createPareuSkirtMesh({
    topRx: spec.chestWidthM * 0.5,
    topRz: spec.chestDepthM * 0.52,
    botRx: spec.waistWidthM * 0.52,
    botRz: spec.chestDepthM * 0.51,
    height: torsoH * 0.78,
    baseRgb,
    bandRgb,
    trimRgb,
    colorFn: (u, v) => {
      const zig = Math.abs(((u * 14.0) % 1.0) * 2.0 - 1.0);
      if (v < 0.14) return zig > 0.45 ? bandRgb : trimRgb;
      if (v > 0.85) return bandRgb;
      return baseRgb;
    },
  });
  bodiceMesh.position.y = torsoH * 0.78;
  torsoGroup.add(bodiceMesh);

  // Diagonal Kihei Barkcloth Mantle for ceremonial/village elders
  if (cfg.hasKihei) {
    const kiheiSash = createTorsoCrossbodyBandMesh({
      torsoRings,
      torsoH,
      shoulderSide: 1,
      halfWidth: 0.068,
      thickness: 0.011,
      liftM: 0.004,
      variant: cfg.kiheiVariant,
    });
    torsoGroup.add(kiheiSash);

    const kiheiKnot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), kiheiMat);
    kiheiKnot.scale.set(1.1, 0.8, 1.15);
    kiheiKnot.position.set(spec.shoulderWidthM * 0.34, torsoH * 0.92, -0.01);
    torsoGroup.add(kiheiKnot);
  }

  // Sacred Hawaiian Lei Niho Palaoa (braided hair cord + carved ivory whale-tooth hook) & Kukui Lei
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.42, R * 0.48, headCenterY - neckBaseY + 0.04, 12),
    skinMat
  );
  neck.position.y = torsoH + (headCenterY - neckBaseY) * 0.42;
  torsoGroup.add(neck);

  const hairCordRing = new THREE.Mesh(
    new THREE.TorusGeometry(R * 0.86, 0.018, 8, 22),
    kukuiMat
  );
  hairCordRing.rotation.x = Math.PI * 0.5 + 0.25;
  hairCordRing.position.set(0.0, torsoH * 0.92, -0.018);
  torsoGroup.add(hairCordRing);

  const palaoaHook = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.011, 8, 14, Math.PI * 1.15),
    ivoryMat
  );
  palaoaHook.rotation.set(0.25, Math.PI * 0.5, 0.4);
  palaoaHook.position.set(0.0, torsoH * 0.82, -spec.chestDepthM * 0.56);
  torsoGroup.add(palaoaHook);

  for (let b = 0; b < 10; b += 1) {
    const ba = -Math.PI * 0.5 + ((b / 9) - 0.5) * Math.PI * 1.25;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.012, 7, 7), kukuiMat);
    nut.position.set(
      Math.cos(ba) * R * 1.05,
      torsoH * 0.87 - Math.cos(ba - Math.PI * 0.5) * 0.015,
      Math.sin(ba) * R * 1.05 - 0.02
    );
    torsoGroup.add(nut);
  }

  // 4. Articulated Slender Arms + Forearm Tatau Bands & Cowrie Wristlets
  const upperArmLen = H * 0.172;
  const forearmLen = H * 0.152;
  const rShoulder = 0.044 * lt;
  const rElbow = 0.033 * lt;
  const rWrist = 0.025 * lt;

  const arms = {};
  for (const side of [-1, 1]) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * spec.shoulderWidthM * 0.48, torsoH * 0.88, 0.0);
    torsoGroup.add(shoulderPivot);

    shoulderPivot.add(new THREE.Mesh(new THREE.SphereGeometry(rShoulder * 1.05, 10, 10), skinMat));
    const upperArm = new THREE.Mesh(
      createLoftedBodyPartGeometry([
        { y: -upperArmLen, rx: rElbow, rz: rElbow },
        { y: -upperArmLen * 0.48, rx: rShoulder * 0.9, rz: rShoulder * 0.94 },
        { y: 0.0, rx: rShoulder, rz: rShoulder },
      ]),
      skinMat
    );
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0.0, -upperArmLen, 0.0);
    shoulderPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(
      createLoftedBodyPartGeometry([
        { y: -forearmLen, rx: rWrist, rz: rWrist * 1.06 },
        { y: -forearmLen * 0.42, rx: rElbow * 0.94, rz: rElbow * 0.98 },
        { y: 0.0, rx: rElbow, rz: rElbow },
      ]),
      skinMat
    );
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    addTatauBands(
      elbowPivot,
      [{ y: -forearmLen * 0.48, r: rElbow * 0.92, h: 0.018 }],
      tatauMat
    );
    const cowrieBand = new THREE.Mesh(
      new THREE.TorusGeometry(rWrist * 1.18, 0.008, 6, 12),
      ivoryMat
    );
    cowrieBand.rotation.x = Math.PI * 0.5;
    cowrieBand.position.y = -forearmLen + 0.02;
    elbowPivot.add(cowrieBand);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(rWrist * 1.22, 8, 8), skinMat);
    hand.scale.set(0.84, 1.32, 1.04);
    hand.position.set(0.0, -forearmLen - 0.024 * lt, 0.0);
    elbowPivot.add(hand);

    arms[side < 0 ? 'left' : 'right'] = { shoulderPivot, elbowPivot };
  }

  // 5. Dignified Head, Silver-Streaked Chignon Bun & Braided Ti-Leaf / Blossom Lei Po'o
  const headGroup = new THREE.Group();
  headGroup.position.set(0.0, headCenterY - waistY, 0.0);
  torsoGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 16), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(R * 0.15, R * 0.36, 6), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0.0, -R * 0.04, -R * 0.95);
  headGroup.add(nose);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x160f0b, roughness: 0.3 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(R * 0.088, 8, 8), eyeMat);
    eye.position.set(side * R * 0.32, R * 0.08, -R * 0.88);
    headGroup.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(R * 0.25, R * 0.048, R * 0.075), silverHairMat);
    brow.position.set(side * R * 0.33, R * 0.22, -R * 0.88);
    brow.rotation.z = side * -0.06;
    headGroup.add(brow);
  }

  // Smooth silver-gray swept hair crown + braided chignon bun at back-crown (+Z)
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.04, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
    silverHairMat
  );
  hairCrown.scale.set(0.95, 1.08, 1.03);
  hairCrown.rotation.x = -0.22;
  headGroup.add(hairCrown);

  const darkTempleBand = new THREE.Mesh(
    new THREE.TorusGeometry(R * 0.98, R * 0.14, 8, 18, Math.PI * 1.35),
    darkHairMat
  );
  darkTempleBand.rotation.set(Math.PI * 0.45, 0, -Math.PI * 0.17);
  darkTempleBand.position.set(0, R * 0.18, R * 0.12);
  headGroup.add(darkTempleBand);

  if (cfg.hasFlowingBraid) {
    // Flowing dark hair cascade down the back (+Z) for adult women mentors (Hina, Vaihere, Vaea, Tahia)
    const hairCascade = new THREE.Mesh(
      createLoftedBodyPartGeometry([
        { y: -R * 2.55, rx: R * 0.42, rz: R * 0.24, oz: R * 1.12 },
        { y: -R * 1.35, rx: R * 0.82, rz: R * 0.36, oz: R * 1.05 },
        { y: -R * 0.25, rx: R * 0.96, rz: R * 0.42, oz: R * 0.88 },
        { y: R * 0.35, rx: R * 0.72, rz: R * 0.36, oz: R * 0.62 },
      ]),
      silverHairMat
    );
    hairCascade.castShadow = true;
    headGroup.add(hairCascade);

    const bonePin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0035, R * 1.15, 6), ivoryMat);
    bonePin.position.set(R * 0.56, R * 0.48, R * 0.52);
    bonePin.rotation.z = -0.62;
    headGroup.add(bonePin);
  } else {
    const chignon = new THREE.Mesh(new THREE.SphereGeometry(R * 0.48, 12, 10), silverHairMat);
    chignon.scale.set(0.98, 1.08, 0.92);
    chignon.position.set(0.0, R * 0.44, R * 0.92);
    chignon.castShadow = true;
    headGroup.add(chignon);

    const ivoryHairPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, R * 1.25, 6), ivoryMat);
    ivoryHairPin.position.set(0.0, R * 0.46, R * 0.96);
    ivoryHairPin.rotation.z = 0.55;
    headGroup.add(ivoryHairPin);
  }

  // Braided Ti-Leaf & Blossom Lei Po'o Circlet
  const leiBase = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, R * 0.14, 8, 24), tiLeafMat);
  leiBase.rotation.x = Math.PI * 0.5 - 0.12;
  leiBase.position.y = R * 0.34;
  headGroup.add(leiBase);

  for (let b = 0; b < 10; b += 1) {
    const ang = (b / 10) * Math.PI * 2.0;
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.019, 7, 6), blossomMat);
    flower.scale.set(1.0, 0.65, 1.0);
    flower.position.set(
      Math.cos(ang) * R * 1.12,
      R * 0.36 - Math.sin(ang) * R * 0.12,
      Math.sin(ang) * R * 1.12
    );
    headGroup.add(flower);
  }

  const rig = {
    root,
    difficulty: spec.id,
    spec,
    pelvisGroup,
    torsoGroup,
    headGroup,
    arms,
    legs,
    cloakData: null,
    cloakMesh: null,
  };

  optimizeArticulatedCharacterRig(rig, [
    root,
    pelvisGroup,
    torsoGroup,
    headGroup,
    arms.left.shoulderPivot,
    arms.left.elbowPivot,
    arms.right.shoulderPivot,
    arms.right.elbowPivot,
    legs.left.hipPivot,
    legs.left.kneePivot,
    legs.left.footGrp,
    legs.right.hipPivot,
    legs.right.kneePivot,
    legs.right.footGrp,
  ]);

  return rig;
}

/**
 * Merges rigid static sub-meshes within each articulated character joint (`animatedPivots`)
 * by baking untextured `MeshStandardMaterial` colors into linear vertex colors and sharing
 * quantized PBR materials across the rig.
 *
 * Preserves exact joint animation hierarchy, dynamic meshes (e.g., billowing cloak),
 * castShadow flags, backface culling (`side`), emissive tints, and `setPlayerCharacterOpacity`.
 */
export function optimizeArticulatedCharacterRig(
  rig,
  animatedPivots = [],
  dynamicNodes = []
) {
  if (!rig?.root || animatedPivots.length === 0) return;

  const pivotSet = new Set(animatedPivots.filter(Boolean));
  const dynamicSet = new Set(dynamicNodes.filter(Boolean));

  rig.root.updateMatrixWorld(true);

  const sharedMats = new Map();
  const getSharedBucketMaterial = (tierKey, side, flatShading, emissiveHex, emissiveIntensity) => {
    const mKey = `${tierKey}|${side}|${flatShading ? 1 : 0}|${emissiveHex}|${emissiveIntensity.toFixed(2)}`;
    let mat = sharedMats.get(mKey);
    if (!mat) {
      let roughness = 0.76;
      let metalness = 0.02;
      if (tierKey === 'glossy') {
        roughness = 0.24;
        metalness = 0.18;
      } else if (tierKey === 'satin') {
        roughness = 0.54;
        metalness = 0.04;
      }
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness,
        metalness,
        side,
        flatShading,
        emissive: emissiveHex,
        emissiveIntensity,
      });
      sharedMats.set(mKey, mat);
    }
    return mat;
  };

  const vPos = new THREE.Vector3();
  const vNrm = new THREE.Vector3();
  const nrmMat = new THREE.Matrix3();
  const invPivot = new THREE.Matrix4();
  const keptGeos = new Set();
  const replacedGeos = [];
  const replacedMats = new Set();

  for (const pivot of pivotSet) {
    invPivot.copy(pivot.matrixWorld).invert();
    const owned = [];

    const walkOwned = (node) => {
      if (!node || dynamicSet.has(node)) return;
      if (node !== pivot && pivotSet.has(node)) return;

      if (node.isMesh) {
        const g = node.geometry;
        const m = node.material;
        const canBake =
          node.visible &&
          !node.isInstancedMesh &&
          !node.isSkinnedMesh &&
          g &&
          g.getAttribute('position') &&
          m &&
          !Array.isArray(m) &&
          m.isMeshStandardMaterial &&
          !m.map &&
          !m.transparent;

        if (canBake) {
          const relMatrix = new THREE.Matrix4().multiplyMatrices(
            invPivot,
            node.matrixWorld
          );
          owned.push({ mesh: node, geo: g, mat: m, relMatrix });
        } else if (g) {
          keptGeos.add(g);
        }
      }

      if (node.children) {
        for (let i = 0; i < node.children.length; i += 1) {
          walkOwned(node.children[i]);
        }
      }
    };

    walkOwned(pivot);
    if (owned.length === 0) continue;

    // Group owned rigid meshes by quantized PBR tier + side + flatShading + emissive
    const buckets = new Map();
    for (let i = 0; i < owned.length; i += 1) {
      const item = owned[i];
      const m = item.mat;
      const r = m.roughness ?? 0.75;
      const met = m.metalness ?? 0.02;
      const tier =
        r < 0.42 || met > 0.14 ? 'glossy' : r < 0.62 ? 'satin' : 'matte';
      const emissiveHex = m.emissive ? m.emissive.getHex() : 0x000000;
      const emissiveInt = emissiveHex !== 0 ? (m.emissiveIntensity ?? 1.0) : 0.0;
      const side = m.side ?? THREE.FrontSide;
      const flat = Boolean(m.flatShading);
      const key = `${tier}|${side}|${flat ? 1 : 0}|${emissiveHex}|${emissiveInt.toFixed(2)}`;
      let list = buckets.get(key);
      if (!list) {
        list = { tier, side, flat, emissiveHex, emissiveInt, items: [] };
        buckets.set(key, list);
      }
      list.items.push(item);
    }

    for (const bucket of buckets.values()) {
      const items = bucket.items;
      if (items.length < 2) {
        keptGeos.add(items[0].geo);
        continue;
      }

      let totalVerts = 0;
      let totalIndices = 0;
      let anyCastShadow = false;
      let anyReceiveShadow = false;

      for (let i = 0; i < items.length; i += 1) {
        const g = items[i].geo;
        const pAttr = g.getAttribute('position');
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        totalVerts += pAttr.count;
        totalIndices += g.index ? g.index.count : pAttr.count;
        if (items[i].mesh.castShadow) anyCastShadow = true;
        if (items[i].mesh.receiveShadow) anyReceiveShadow = true;
      }

      const outPos = new Float32Array(totalVerts * 3);
      const outNrm = new Float32Array(totalVerts * 3);
      const outCol = new Float32Array(totalVerts * 3);
      const outIdx =
        totalVerts > 65535
          ? new Uint32Array(totalIndices)
          : new Uint16Array(totalIndices);

      let vOffset = 0;
      let iOffset = 0;

      for (let b = 0; b < items.length; b += 1) {
        const { mesh, geo, mat, relMatrix } = items[b];
        const pAttr = geo.getAttribute('position');
        const nAttr = geo.getAttribute('normal');
        const cAttr = mat.vertexColors ? geo.getAttribute('color') : null;
        const vCount = pAttr.count;

        const mr = mat.color ? mat.color.r : 1.0;
        const mg = mat.color ? mat.color.g : 1.0;
        const mb = mat.color ? mat.color.b : 1.0;

        nrmMat.getNormalMatrix(relMatrix);
        const flipWinding = relMatrix.determinant() < 0;

        for (let i = 0; i < vCount; i += 1) {
          vPos.fromBufferAttribute(pAttr, i).applyMatrix4(relMatrix);
          const dst3 = (vOffset + i) * 3;
          outPos[dst3] = vPos.x;
          outPos[dst3 + 1] = vPos.y;
          outPos[dst3 + 2] = vPos.z;

          vNrm.fromBufferAttribute(nAttr, i).applyMatrix3(nrmMat).normalize();
          outNrm[dst3] = vNrm.x;
          outNrm[dst3 + 1] = vNrm.y;
          outNrm[dst3 + 2] = vNrm.z;

          if (cAttr) {
            outCol[dst3] = cAttr.getX(i) * mr;
            outCol[dst3 + 1] = cAttr.getY(i) * mg;
            outCol[dst3 + 2] = cAttr.getZ(i) * mb;
          } else {
            outCol[dst3] = mr;
            outCol[dst3 + 1] = mg;
            outCol[dst3 + 2] = mb;
          }
        }

        if (geo.index) {
          const srcIdx = geo.index.array;
          for (let t = 0; t + 2 < srcIdx.length; t += 3) {
            if (flipWinding) {
              outIdx[iOffset] = srcIdx[t] + vOffset;
              outIdx[iOffset + 1] = srcIdx[t + 2] + vOffset;
              outIdx[iOffset + 2] = srcIdx[t + 1] + vOffset;
            } else {
              outIdx[iOffset] = srcIdx[t] + vOffset;
              outIdx[iOffset + 1] = srcIdx[t + 1] + vOffset;
              outIdx[iOffset + 2] = srcIdx[t + 2] + vOffset;
            }
            iOffset += 3;
          }
        } else {
          for (let t = 0; t + 2 < vCount; t += 3) {
            if (flipWinding) {
              outIdx[iOffset] = vOffset + t;
              outIdx[iOffset + 1] = vOffset + t + 2;
              outIdx[iOffset + 2] = vOffset + t + 1;
            } else {
              outIdx[iOffset] = vOffset + t;
              outIdx[iOffset + 1] = vOffset + t + 1;
              outIdx[iOffset + 2] = vOffset + t + 2;
            }
            iOffset += 3;
          }
        }

        vOffset += vCount;
        // Preserve any non-merged child objects nested inside this mesh before detaching it
        while (mesh.children && mesh.children.length > 0) {
          pivot.attach(mesh.children[0]);
        }
        mesh.parent?.remove(mesh);
        replacedGeos.push(geo);
        replacedMats.add(mat);
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
      mergedGeo.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
      mergedGeo.setIndex(new THREE.BufferAttribute(outIdx, 1));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();

      const sharedMat = getSharedBucketMaterial(
        bucket.tier,
        bucket.side,
        bucket.flat,
        bucket.emissiveHex,
        bucket.emissiveInt
      );
      const mergedMesh = new THREE.Mesh(mergedGeo, sharedMat);
      mergedMesh.castShadow = anyCastShadow;
      mergedMesh.receiveShadow = anyReceiveShadow;
      mergedMesh.name = 'char_rig_batch';
      pivot.add(mergedMesh);
    }
  }

  // Prune empty non-pivot intermediate Group wrappers
  const pruneEmpty = (node) => {
    if (!node.children) return;
    for (let i = node.children.length - 1; i >= 0; i -= 1) {
      const ch = node.children[i];
      pruneEmpty(ch);
      if (
        ch.type === 'Group' &&
        ch.children.length === 0 &&
        !pivotSet.has(ch) &&
        !dynamicSet.has(ch)
      ) {
        node.remove(ch);
      }
    }
  };
  pruneEmpty(rig.root);

  // Dispose only replaced geometries & materials no longer referenced anywhere in the rig
  const activeMats = new Set();
  rig.root.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) if (m) activeMats.add(m);
      } else {
        activeMats.add(obj.material);
      }
    }
  });
  for (let i = 0; i < replacedGeos.length; i += 1) {
    if (!keptGeos.has(replacedGeos[i])) {
      replacedGeos[i].dispose();
    }
  }
  for (const m of replacedMats) {
    if (!activeMats.has(m)) {
      m.dispose();
    }
  }
}

/**
 * Animates the standing player character on the canoe deck in response to swell motion,
 * steering sweep input (`steerNorm` in [-1..1]), wind speed, and camera yaw.
 */
export function animatePlayerCharacterRig(
  rig,
  elapsedSec,
  {
    steerNorm = 0.0,
    hullState = null,
    fastForward = false,
    windStrength = null,
    lookYawDeg = 0.0,
  } = {}
) {
  if (!rig) return;

  const breath = Math.sin(elapsedSec * 2.1);
  const roll = hullState ? hullState.rollRad : 0.0;
  const pitch = hullState ? hullState.pitchRad : 0.0;

  // Natural sea-legs counter-balance against ocean roll + subtle breathing poise
  rig.pelvisGroup.rotation.z = roll * 0.28;
  rig.pelvisGroup.position.y =
    rig.spec.totalHeightM * 0.525 + breath * 0.004;

  // Torso turns subtly as navigator leans on the Hoe Uli steering sweep
  rig.torsoGroup.rotation.y = -0.14 - steerNorm * 0.18;
  rig.torsoGroup.rotation.x = 0.03 - pitch * 0.22 + breath * 0.012;
  rig.torsoGroup.rotation.z = -roll * 0.16 + steerNorm * 0.05;

  // Head gazes dead ahead toward the star horizon (turning subtly with steering / look orbit)
  const clampedLook = Math.max(-0.55, Math.min(0.55, (lookYawDeg * Math.PI) / 180.0 * 0.3));
  rig.headGroup.rotation.y = 0.14 + steerNorm * 0.12 + clampedLook;
  rig.headGroup.rotation.x = -0.06 + Math.sin(elapsedSec * 1.35) * 0.02;

  // Right arm (+X) tracks the Hoe Uli steering sweep tiller as steerNorm shifts [-1..+1]
  rig.arms.right.shoulderPivot.rotation.set(
    -0.22 - Math.abs(steerNorm) * 0.06,
    -steerNorm * 0.12,
    0.18 + steerNorm * 0.24
  );
  rig.arms.right.elbowPivot.rotation.set(
    0.36 + steerNorm * 0.06,
    0.0,
    -0.08 + steerNorm * 0.08
  );

  // Left arm (-X) balances naturally outboard with the ocean swell
  rig.arms.left.shoulderPivot.rotation.set(
    0.16 + Math.sin(elapsedSec * 1.7) * 0.035,
    0.0,
    -0.16 - Math.abs(roll) * 0.25
  );

  // Master Navigator's ceremonial Kahu Tapa cloak billows in the trade wind & wraps gently around his body
  if (rig.cloakData) {
    const breeze =
      windStrength !== null ? windStrength : fastForward ? 1.25 : 0.65;
    updateKahuTapaCloak(rig, elapsedSec, {
      windStrength: breeze,
      walkAmount: 0.0,
      steerNorm,
    });
  }
}

/**
 * Animates the character on solid island ground (smoothly blending between an ashore
 * idle stance and a barefoot walking stride with bent knees & counter-swinging arms).
 */
export function animatePlayerCharacterAshore(
  rig,
  elapsedSec,
  {
    walkAmount = 0.0, // [0..1] blend between idle and brisk walk
    stridePhase = 0.0, // continuous radians driven by distance walked
    windStrength = 0.5,
    gestureWave = 0.0, // [0..1] optional welcoming hand gesture for ashore elders/artisans
    holdsStaffRight = false,
  } = {}
) {
  if (!rig) return;

  const w = Math.max(0.0, Math.min(1.0, walkAmount));
  const breath = Math.sin(elapsedSec * 2.0);

  // Double-frequency vertical stride bounce while walking + gentle breathing when idle
  const strideBounce = Math.abs(Math.sin(stridePhase)) * 0.036 * w;
  const hipSwayZ = Math.sin(stridePhase) * 0.035 * w;

  rig.pelvisGroup.position.y =
    rig.spec.totalHeightM * 0.525 + breath * 0.004 * (1.0 - 0.5 * w) + strideBounce;
  rig.pelvisGroup.rotation.z = hipSwayZ;
  rig.pelvisGroup.rotation.y = Math.sin(stridePhase) * 0.06 * w;

  // Natural leg stride: +rotation.x swings thigh forward (-Z); -rotation.x bends knee backward (+Z)
  const leftSwing = Math.sin(stridePhase);
  const rightSwing = -leftSwing;
  const leftLift = Math.max(0.0, Math.cos(stridePhase));
  const rightLift = Math.max(0.0, -Math.cos(stridePhase));

  if (rig.legs?.left && rig.legs?.right) {
    rig.legs.left.hipPivot.position.z = rig.legs.left.baseZ * (1.0 - w);
    rig.legs.right.hipPivot.position.z = rig.legs.right.baseZ * (1.0 - w);

    rig.legs.left.hipPivot.rotation.x = leftSwing * 0.52 * w;
    rig.legs.right.hipPivot.rotation.x = rightSwing * 0.52 * w;

    rig.legs.left.kneePivot.rotation.x = -(0.08 + leftLift * 0.62) * w;
    rig.legs.right.kneePivot.rotation.x = -(0.08 + rightLift * 0.62) * w;

    rig.legs.left.footGrp.rotation.x = leftSwing * 0.16 * w;
    rig.legs.right.footGrp.rotation.x = rightSwing * 0.16 * w;
  }

  // Torso leans slightly forward into the walk and counter-rotates against hips
  rig.torsoGroup.rotation.x = 0.02 + 0.065 * w + breath * 0.01;
  rig.torsoGroup.rotation.y = -Math.sin(stridePhase) * 0.095 * w;
  rig.torsoGroup.rotation.z = -hipSwayZ * 0.65;

  // Head stays level, scanning gently when idle
  rig.headGroup.rotation.y =
    Math.sin(elapsedSec * 0.65) * 0.09 * (1.0 - w) +
    Math.sin(stridePhase) * 0.03 * w;
  rig.headGroup.rotation.x = -0.03 + Math.sin(elapsedSec * 1.25) * 0.018;

  // Counter-swinging arms (left arm swings forward with right leg; right arm with left leg)
  const leftArmSwing = rightSwing * 0.44 * w;
  const rightArmSwing = leftSwing * 0.44 * w;

  rig.arms.left.shoulderPivot.rotation.set(
    0.04 * (1.0 - w) + leftArmSwing + gestureWave * (0.55 + Math.sin(elapsedSec * 3.4) * 0.14),
    0.0,
    -0.11 - 0.03 * w - gestureWave * 0.22
  );
  rig.arms.left.elbowPivot.rotation.set(
    0.14 + Math.max(0.0, leftArmSwing) * 0.48 + gestureWave * 0.52,
    0.0,
    0.04
  );

  if (holdsStaffRight) {
    rig.arms.right.shoulderPivot.rotation.set(
      0.42 + breath * 0.015,
      -0.08,
      0.16
    );
    rig.arms.right.elbowPivot.rotation.set(0.62, 0.0, -0.1);
  } else {
    rig.arms.right.shoulderPivot.rotation.set(
      0.04 * (1.0 - w) + rightArmSwing,
      0.0,
      0.11 + 0.03 * w
    );
    rig.arms.right.elbowPivot.rotation.set(
      0.14 + Math.max(0.0, rightArmSwing) * 0.48,
      0.0,
      -0.04
    );
  }

  // Ceremonial Kahu Tapa cloak billows when striding and gently wraps around body when settling
  if (rig.cloakData) {
    updateKahuTapaCloak(rig, elapsedSec, {
      windStrength,
      walkAmount: w,
      steerNorm: 0.0,
    });
  }
}

/**
 * Smoothly sets the opacity of a player character rig (used when the camera settles
 * forward from behind the helm into 1st-person deck view without pop or head clipping).
 */
export function setPlayerCharacterOpacity(rig, opacity = 1.0) {
  if (!rig?.root) return;
  const clamped = Math.max(0.0, Math.min(1.0, opacity));
  if (rig._lastOpacity !== undefined && Math.abs(rig._lastOpacity - clamped) < 0.002) {
    return;
  }
  if (!rig._cachedMaterials) {
    const matSet = new Set();
    rig.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) matSet.add(m);
        }
      } else {
        matSet.add(obj.material);
      }
    });
    rig._cachedMaterials = Array.from(matSet);
  }

  const isTranslucent = clamped < 0.999;
  for (let i = 0; i < rig._cachedMaterials.length; i += 1) {
    const mat = rig._cachedMaterials[i];
    if (mat.transparent !== isTranslucent) {
      mat.transparent = isTranslucent;
      mat.needsUpdate = true;
    }
    mat.depthWrite = true;
    mat.opacity = isTranslucent ? clamped : 1.0;
  }
  rig._lastOpacity = clamped;
}
