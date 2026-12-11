/**
 * Sculpted, animated freshwater features for Kavenga's volcanic islands:
 *  - Shared lit flowing-water shader (`MeshLambertMaterial` + `onBeforeCompile`) bound to
 *    `SHARED_FOLIAGE_WIND_UNIFORMS.uWindTime` (1 shared shader program across all islands).
 *  - Shared rising mist-spray shader for plunge pools (`kavenga-water-mist-v1`).
 *  - `addSteppedRockCascade` (Option 3): handcrafted multi-tier wet basalt rock pools,
 *    parabolic foaming spillways, mossy boulders, ferns, and rocky outflow brook.
 *  - `addTerrainWaterfallAndCreek` (Option 2): terrain-conforming cliff waterfall chutes
 *    with dark wet basalt cliff framing, plunge pools, rising mist, and meandering valley creeks
 *    flowing continuously to the bay shoreline.
 */

import * as THREE from 'three';
import {
  clamp01,
  lerp,
  smoothstep,
} from './IslandSculptToolkit.js';
import { makeStoneRockGeometry } from './IslandPropsBuilder.js';
import {
  SHARED_FOLIAGE_WIND_UNIFORMS,
  applyBasaltMaterialTextures,
} from './ProceduralTextures.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shared lit flowing-water material.
 * Vertex attribute encoding:
 *   - uv.x: 0..1 across stream/cascade width (0.5 = center)
 *   - uv.y: cumulative meters downstream (ensures physically consistent flow speed)
 *   - color.r: turbulence / whitewater aeration (0 = calm jade pool .. 1 = steep foaming plunge)
 *   - color.g: depth richness (0 = clear shallow rim .. 1 = deep emerald basin)
 *   - color.b: flow speed factor (0 = slow pool swirl .. 1 = fast cascade)
 */
export function createFlowingWaterMaterial(trackMat, { baseOpacity = 0.94 } = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  mat.customProgramCacheKey = () => 'kavenga-flowing-water-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = SHARED_FOLIAGE_WIND_UNIFORMS.uWindTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vWUv;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vWUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        varying vec2 vWUv;

        float wHash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wHash21(i), wHash21(i + vec2(1.0, 0.0)), u.x),
            mix(wHash21(i + vec2(0.0, 1.0)), wHash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `
        #ifdef USE_COLOR
          float wTurb = clamp(vColor.r, 0.0, 1.0);
          float wDepth = clamp(vColor.g, 0.0, 1.0);
          float wSpd = 0.55 + clamp(vColor.b, 0.0, 1.0) * 4.2;
        #else
          float wTurb = 0.6;
          float wDepth = 0.5;
          float wSpd = 2.6;
        #endif

        float wt = uWindTime;
        float wu = vWUv.x;
        float ws = vWUv.y;

        // Multi-octave organic value noise stretched vertically along flow direction
        // (eliminates regular sine zig-zags and renders crisp falling water filaments!)
        vec2 uvFast = vec2(wu * 6.8, ws * 0.42 - wt * wSpd * 0.48);
        vec2 uvFine = vec2(wu * 15.5 + 3.1, ws * 0.95 - wt * wSpd * 0.82);
        vec2 uvPool = vec2(wu * 4.2 - wt * 0.12, ws * 0.55 - wt * 0.42);

        float nA = wNoise(uvFast);
        float nB = wNoise(uvFine + vec2((nA - 0.5) * 1.15, 0.0));
        float nC = wNoise(uvPool * 1.4 + vec2(0.0, (nA - 0.5) * 0.6));
        float filaments = nA * 0.46 + nB * 0.38 + nC * 0.16;

        // Organic uneven water edge (ragged spray on falls, gentle wavy bank on creeks)
        float edgeJitter = (nA - 0.5) * (0.14 + 0.18 * wTurb) + (nB - 0.5) * 0.08;
        float edgeDist = abs(wu - 0.5) * 2.0 + edgeJitter;
        float bankMask = 1.0 - smoothstep(0.56 - wTurb * 0.10, 1.02, edgeDist);

        // Lacy bank foam + aerated whitewater curtains on steep drops
        float bankFoam = smoothstep(0.46, 0.84, edgeDist) * smoothstep(0.32, 0.78, nB) * (0.30 + 0.65 * wTurb);
        float fallStreaks = smoothstep(0.62 - wTurb * 0.42, 0.92 - wTurb * 0.22, filaments) * (0.12 + 0.95 * wTurb);
        float fineSpray = smoothstep(0.54, 0.86, nB * nA * 1.55) * wTurb * 0.55;
        float surfaceGlint = smoothstep(0.70, 0.94, nC * nA * 1.35) * (1.0 - wTurb * 0.65) * 0.42;
        float totalFoam = clamp(fallStreaks + fineSpray + bankFoam * 0.58 + surfaceGlint, 0.0, 1.0);

        // Natural Polynesian freshwater palette: deep basalt-teal -> sunlit turquoise -> bright aerated spray
        vec3 colDeepJade = vec3(0.06, 0.30, 0.35);
        vec3 colTurquoise = vec3(0.16, 0.56, 0.55);
        vec3 colFoam = vec3(0.93, 0.98, 1.0);

        vec3 bodyCol = mix(colTurquoise, colDeepJade, clamp(wDepth * 0.74 + (1.0 - nC) * 0.22, 0.0, 1.0));
        bodyCol += vec3(0.08, 0.18, 0.16) * smoothstep(0.48, 0.86, nC) * (1.0 - wTurb * 0.68);
        diffuseColor.rgb = mix(bodyCol, colFoam, totalFoam);

        // Translucent edges & clear creeks, thicker foamy curtains in steep cascades
        float waterAlpha = mix(0.54, 0.93, clamp(wDepth * 0.48 + totalFoam * 0.64 + wTurb * 0.22, 0.0, 1.0));
        diffuseColor.a *= bankMask * waterAlpha;
        `
      );
  };

  return trackMat(mat, baseOpacity);
}

/**
 * Shared animated rising mist-spray material for waterfall plunge basins.
 * Vertex color encodes: r = phase offset (0..1), g = rise height (m), b = speed factor.
 */
export function createWaterMistMaterial(trackMat, { baseOpacity = 0.44 } = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color: 0xeaf8ff,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  mat.customProgramCacheKey = () => 'kavenga-water-mist-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = SHARED_FOLIAGE_WIND_UNIFORMS.uWindTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        varying vec2 vMUv;
        varying float vMLife;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMUv = uv;
        #ifdef USE_COLOR
          float mPhase = color.r;
          float mRise = 0.25 + color.g * 1.85;
          float mSpd = 0.16 + color.b * 0.18;
        #else
          float mPhase = 0.0;
          float mRise = 1.6;
          float mSpd = 0.28;
        #endif
        float mLife = fract(uWindTime * mSpd + mPhase);
        vMLife = mLife;
        transformed.y += mLife * mRise;
        // Drift gently outward/sideways rather than climbing in a narrow upward jet
        transformed.x += sin(mPhase * 6.2831 + uWindTime * 0.65) * 0.45 * mLife;
        transformed.z += cos(mPhase * 6.2831 + uWindTime * 0.55) * 0.45 * mLife;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vMUv;
        varying float vMLife;`
      )
      .replace(
        '#include <color_fragment>',
        `
        vec2 md = (vMUv - 0.5) * 2.0;
        float mr2 = dot(md, md);
        float puff = exp(-mr2 * 3.8) * (1.0 - smoothstep(0.62, 1.0, sqrt(mr2)));
        float lifeFade = sin(clamp(vMLife, 0.0, 1.0) * 3.14159265);
        diffuseColor.rgb = vec3(0.90, 0.97, 1.0);
        diffuseColor.a *= puff * lifeFade;
        `
      );
  };

  return trackMat(mat, baseOpacity);
}

/**
 * Helper: appends a soft crossed-quad mist cluster at (cx, cy, cz) into merged mesh buffers.
 */
function appendMistPuffCluster(
  positions,
  normals,
  uvs,
  colors,
  indices,
  { cx, cy, cz, radius = 1.8, count = 6, rise = 1.8, seed = 17 }
) {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i += 1) {
    const ang = (i / count) * Math.PI * 2.0 + rng() * 0.5;
    const dist = radius * (0.14 + rng() * 0.52);
    const px = cx + Math.cos(ang) * dist;
    const pz = cz + Math.sin(ang) * dist;
    const py = cy + 0.14 + rng() * 0.35;
    const sz = radius * (0.58 + rng() * 0.44);
    const phase = rng();
    const riseNorm = clamp01((rise * (0.72 + rng() * 0.48) - 0.25) / 1.85);
    const spdNorm = rng();

    for (let q = 0; q < 2; q += 1) {
      const yaw = ang + q * (Math.PI * 0.5);
      const rx = Math.cos(yaw) * sz;
      const rz = Math.sin(yaw) * sz;
      const baseV = positions.length / 3;
      const verts = [
        [px - rx, py - sz * 0.35, pz - rz, 0, 0],
        [px + rx, py - sz * 0.35, pz + rz, 1, 0],
        [px + rx, py + sz * 1.15, pz + rz, 1, 1],
        [px - rx, py + sz * 1.15, pz - rz, 0, 1],
      ];
      for (const [vx, vy, vz, u, v] of verts) {
        positions.push(vx, vy, vz);
        normals.push(0, 1, 0);
        uvs.push(u, v);
        colors.push(phase, riseNorm, spdNorm);
      }
      indices.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
    }
  }
}

function buildMistMesh(positions, normals, uvs, colors, indices, mistMat) {
  if (!positions.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, mistMat);
  mesh.userData.isSurfEffect = true;
  mesh.renderOrder = 3;
  return mesh;
}

/**
 * Helper: appends a smooth curved 3D water ribbon (waterfall, spillway, or meandering creek)
 * into shared geometry buffers so an entire waterfall+creek system renders in 1 draw call.
 */
function appendWaterRibbon(
  positions,
  normals,
  uvs,
  colors,
  indices,
  samples,
  { crossSegs = 4 } = {}
) {
  const n = samples.length;
  if (n < 2) return;
  const cols = crossSegs + 1;
  const baseVertex = positions.length / 3;

  let accumS = 0.0;
  for (let i = 0; i < n; i += 1) {
    const cur = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(n - 1, i + 1)];

    if (i > 0) {
      accumS += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    }

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz);
    if (tLen > 1e-4) {
      tx /= tLen;
      tz /= tLen;
    } else {
      tx = 1.0;
      tz = 0.0;
    }
    const rx = -tz;
    const rz = tx;

    const dy = next.y - prev.y;
    const dHoriz = Math.max(0.05, Math.hypot(next.x - prev.x, next.z - prev.z));
    // Normal pointing UP (+Y) and OUTWARD downstream (+T) when flowing downhill (dy < 0)
    const nx0 = tx * Math.max(0.0, -dy);
    const ny0 = dHoriz;
    const nz0 = tz * Math.max(0.0, -dy);
    const nLen = Math.max(1e-4, Math.hypot(nx0, ny0, nz0));
    const baseNx = nx0 / nLen;
    const baseNy = ny0 / nLen;
    const baseNz = nz0 / nLen;

    const halfW = (cur.width || 2.0) * 0.5;
    const archH = cur.archHeight ?? 0.12;
    const edgeDrop = cur.edgeDrop ?? 0.14;
    const isEnd = i === 0 || i === n - 1;

    for (let j = 0; j < cols; j += 1) {
      const u = j / crossSegs;
      const side = (u - 0.5) * 2.0;
      const vx = cur.x + rx * side * halfW;
      const vz = cur.z + rz * side * halfW;

      const crown = (1.0 - side * side) * archH - side * side * edgeDrop;
      let vy = cur.y + crown;
      if (typeof cur.evalGroundY === 'function') {
        const gY = cur.evalGroundY(vx, vz);
        const blend = cur.groundConform ?? 0.0;
        if (blend > 0.0) {
          const targetY = gY + (cur.groundLift ?? 0.28) + crown;
          vy = lerp(vy, targetY, blend);
        }
      }
      if (isEnd && cur.tuckEnds) {
        vy -= 0.1;
      }

      let vxN = baseNx + rx * side * 0.35;
      let vyN = baseNy;
      let vzN = baseNz + rz * side * 0.35;
      const vNLen = Math.max(1e-4, Math.hypot(vxN, vyN, vzN));

      positions.push(vx, vy, vz);
      normals.push(vxN / vNLen, vyN / vNLen, vzN / vNLen);
      uvs.push(u, accumS);
      colors.push(
        clamp01(cur.turb ?? 0.5),
        clamp01((cur.depth ?? 0.6) * (1.0 - side * side * 0.45)),
        clamp01(cur.speed ?? 0.6)
      );
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    for (let j = 0; j < crossSegs; j += 1) {
      const a = baseVertex + i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Front face points UP (+Y) and OUTWARD so Lambert lighting catches sunlight cleanly!
      indices.push(a, b, c, b, d, c);
    }
  }
}

/**
 * Helper: appends a sculpted circular animated pool surface into the shared water buffers.
 */
function appendWaterPoolDisc(
  positions,
  normals,
  uvs,
  colors,
  indices,
  { cx, cy, cz, radiusX, radiusZ = radiusX, impactDirX = -1, impactDirZ = 0, radialSegs = 22, rings = 5 }
) {
  const baseV = positions.length / 3;
  // Impact point sits on the upstream rim where the incoming waterfall enters.
  // UV.y measures distance downstream away from the impact so ripples ALWAYS travel
  // downstream across the entire pool (never backward uphill!).
  const impactX = cx + impactDirX * radiusX * 0.88;
  const impactZ = cz + impactDirZ * radiusZ * 0.88;
  const downX = -impactDirX;
  const downZ = -impactDirZ;
  const sideX = -downZ;
  const sideZ = downX;
  const maxR = Math.max(radiusX, radiusZ);

  const poolUv = (px, pz) => {
    const dx = px - impactX;
    const dz = pz - impactZ;
    // Across-pool coordinate centered at 0.5 (staying inside 0.18..0.82 so bankMask stays solid)
    const across = (dx * sideX + dz * sideZ) / Math.max(0.5, maxR * 2.0);
    const u = 0.5 + across * 0.64;
    // Strictly increasing downstream distance from the waterfall impact point
    const distFromImpact = Math.hypot(dx, dz);
    const along = Math.max(0.0, dx * downX + dz * downZ);
    const v = (distFromImpact * 0.65 + along * 0.35) * 1.15;
    return [u, v];
  };

  const [cU, cV] = poolUv(cx, cz);
  positions.push(cx, cy + 0.03, cz);
  normals.push(0, 1, 0);
  uvs.push(cU, cV);
  colors.push(0.24, 0.95, 0.24);

  for (let r = 1; r <= rings; r += 1) {
    const t = r / rings;
    for (let s = 0; s < radialSegs; s += 1) {
      const ang = (s / radialSegs) * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = cx + ca * radiusX * t;
      const pz = cz + sa * radiusZ * t;
      const py = cy + (1.0 - t * t) * 0.03;

      const impactDot = ca * impactDirX + sa * impactDirZ;
      const impactChurn =
        smoothstep(0.12, 0.95, impactDot) *
        smoothstep(0.08, 0.78, t) *
        (1.0 - smoothstep(0.84, 1.0, t));
      const turb = clamp01(0.12 + impactChurn * 0.76 + (t > 0.8 ? 0.14 : 0.0));
      const depth = clamp01(1.0 - t * t * 0.76);

      const [pu, pv] = poolUv(px, pz);
      positions.push(px, py, pz);
      normals.push(0, 1, 0);
      uvs.push(pu, pv);
      colors.push(turb, depth, 0.26 + impactChurn * 0.48);
    }
  }

  for (let s = 0; s < radialSegs; s += 1) {
    const next = (s + 1) % radialSegs;
    indices.push(baseV, baseV + 1 + next, baseV + 1 + s);
  }
  for (let r = 1; r < rings; r += 1) {
    const ringA = baseV + 1 + (r - 1) * radialSegs;
    const ringB = baseV + 1 + r * radialSegs;
    for (let s = 0; s < radialSegs; s += 1) {
      const next = (s + 1) % radialSegs;
      indices.push(ringA + s, ringA + next, ringB + s);
      indices.push(ringA + next, ringB + next, ringB + s);
    }
  }
}

/**
 * Helper: natural weathered volcanic basalt + mossy slate rock + lush tropical fern materials.
 * Matches the island's volcanic grey basalt palette instead of harsh pitch-black rock.
 */
function createWetBasaltAndMossMaterials(trackMat) {
  const wetBasaltMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x5c6268,
        roughness: 0.72,
        metalness: 0.04,
      }),
      { bumpScale: 0.26 }
    )
  );
  const mossyBasaltMat = trackMat(
    applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x4b5949,
        roughness: 0.78,
        metalness: 0.02,
      }),
      { bumpScale: 0.24 }
    )
  );
  const darkBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x263536,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const mossFernMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a6627,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  return { wetBasaltMat, mossyBasaltMat, darkBedMat, mossFernMat };
}

/**
 * Helper: adds a lush tropical fern clump (5 arched blades) at (x, y, z).
 */
function addFernClump(group, fernMat, x, y, z, scale = 1.0, seed = 1) {
  const rng = mulberry32(seed);
  const baseGeo = new THREE.ConeGeometry(0.32 * scale, 1.15 * scale, 4, 1);
  baseGeo.translate(0, 0.52 * scale, 0);
  const blades = 6;
  for (let i = 0; i < blades; i += 1) {
    const ang = (i / blades) * Math.PI * 2.0 + rng() * 0.4;
    const frond = new THREE.Mesh(baseGeo, fernMat);
    frond.position.set(x, y - 0.08, z);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = ang;
    frond.rotation.x = 0.74 + rng() * 0.36;
    frond.scale.set(1.05, 0.8 + rng() * 0.35, 0.26);
    group.add(frond);
  }
}

/**
 * OPTION 3 PROTOTYPE — Sculpted Multi-Tier Basalt Rock Cascade + Rocky Outflow Brook.
 *
 * Builds a cohesive terraced stone cascade stepping down a mossy ravine into a clear
 * animated outflow brook, framed with weathered volcanic slate, mossy outcrops, ferns,
 * curved 3D parabolic spillways, and rising mist puffs.
 */
export function addSteppedRockCascade(
  group,
  trackMat,
  {
    evalGroundY,
    tiers,
    outflowPath = [],
    steppingStoneCrossing = null,
    seed = 42,
  }
) {
  const rng = mulberry32(seed);
  const { wetBasaltMat, mossyBasaltMat, darkBedMat, mossFernMat } =
    createWetBasaltAndMossMaterials(trackMat);
  const waterMat = createFlowingWaterMaterial(trackMat, { baseOpacity: 0.94 });
  const mistMat = createWaterMistMaterial(trackMat, { baseOpacity: 0.26 });

  const rockGeoA = makeStoneRockGeometry(1.0, 11);
  const rockGeoB = makeStoneRockGeometry(1.0, 29);

  const wPos = [];
  const wNorm = [];
  const wUv = [];
  const wCol = [];
  const wIdx = [];

  const mPos = [];
  const mNorm = [];
  const mUv = [];
  const mCol = [];
  const mIdx = [];

  if (!Array.isArray(group.userData.waterExclusionZones)) {
    group.userData.waterExclusionZones = [];
  }
  const waterZones = group.userData.waterExclusionZones;
  const addWaterZone = (zx, zz, zr) => {
    waterZones.push({ x: zx, z: zz, r: zr });
  };

  // 1. Sculpted mossy basalt spring grotto headwall behind Tier 0
  if (tiers.length > 0) {
    const t0 = tiers[0];
    const t1 = tiers[1] || { x: t0.x + 4, z: t0.z };
    const downAng = Math.atan2(t1.z - t0.z, t1.x - t0.x);
    const backAng = downAng + Math.PI;
    for (let i = -3; i <= 3; i += 1) {
      const a = backAng + i * 0.36;
      const dist = t0.radius * (0.92 + Math.abs(i) * 0.09);
      const bx = t0.x + Math.cos(a) * dist;
      const bz = t0.z + Math.sin(a) * dist;
      const gY = evalGroundY(bx, bz);
      const h = (3.6 - Math.abs(i) * 0.42) * (0.9 + rng() * 0.22);
      const r = (1.65 - Math.abs(i) * 0.1) * (0.9 + rng() * 0.25);
      const mat = Math.abs(i) >= 2 ? mossyBasaltMat : wetBasaltMat;
      const rock = new THREE.Mesh(i % 2 === 0 ? rockGeoA : rockGeoB, mat);
      rock.position.set(bx, Math.min(gY, t0.y) + h * 0.18, bz);
      rock.scale.set(r * 1.15, h, r * 0.95);
      rock.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
      group.add(rock);

      if (Math.abs(i) <= 3) {
        addFernClump(
          group,
          mossFernMat,
          bx + Math.cos(a) * 0.35,
          Math.min(gY, t0.y) + h * 0.58,
          bz + Math.sin(a) * 0.35,
          1.05 + rng() * 0.38,
          seed + i * 13
        );
      }
    }
    // Spring spout pouring out of the back rock cleft into Pool 0
    const spX = t0.x + Math.cos(backAng) * (t0.radius * 0.76);
    const spZ = t0.z + Math.sin(backAng) * (t0.radius * 0.76);
    const spoutSamples = [];
    for (let k = 0; k <= 8; k += 1) {
      const f = k / 8;
      const sx = lerp(spX, t0.x + Math.cos(backAng) * (t0.radius * 0.18), f);
      const sz = lerp(spZ, t0.z + Math.sin(backAng) * (t0.radius * 0.18), f);
      const sy = lerp(t0.y + 1.95, t0.y - 0.04, Math.pow(f, 1.75));
      spoutSamples.push({
        x: sx,
        y: sy,
        z: sz,
        width: lerp(0.95, 1.48, f),
        turb: 0.92,
        depth: 0.65,
        speed: 0.95,
        archHeight: 0.18,
        edgeDrop: 0.12,
      });
    }
    appendWaterRibbon(wPos, wNorm, wUv, wCol, wIdx, spoutSamples, { crossSegs: 4 });
  }

  // 2. Continuous stepped stone basins + curved 3D parabolic foaming spillways
  for (let i = 0; i < tiers.length; i += 1) {
    const tier = tiers[i];
    const prev = tiers[i - 1] || null;
    const next = tiers[i + 1] || (outflowPath.length ? { x: outflowPath[0][0], z: outflowPath[0][1] } : null);

    const outAng = next
      ? Math.atan2(next.z - tier.z, next.x - tier.x)
      : prev
        ? Math.atan2(tier.z - prev.z, tier.x - prev.x)
        : 0.0;
    const inAng = prev
      ? Math.atan2(prev.z - tier.z, prev.x - tier.x)
      : outAng + Math.PI;

    // Shallow recessed dark basalt pool floor (tapers inward like a real bowl so it never blocks spillways!)
    const basinDepth = 0.55;
    const basinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(tier.radius * 0.96, tier.radius * 0.82, basinDepth, 14),
      darkBedMat
    );
    basinMesh.position.set(tier.x, tier.y - basinDepth * 0.5 - 0.14, tier.z);
    group.add(basinMesh);

    // Sculpted interlocking wet/mossy basalt rim rocks (with open spill lip facing next pool)
    const boulderCount = Math.max(11, Math.round(tier.radius * 4.4));
    for (let b = 0; b < boulderCount; b += 1) {
      const ang = (b / boulderCount) * Math.PI * 2.0 + (rng() - 0.5) * 0.12;
      const dOut = Math.abs(Math.atan2(Math.sin(ang - outAng), Math.cos(ang - outAng)));
      const dIn = Math.abs(Math.atan2(Math.sin(ang - inAng), Math.cos(ang - inAng)));
      const isSpillNotch = dOut < 0.42;
      const isInNotch = dIn < 0.44;
      // Keep the outflow spill notch open so the arching foaming spillway pours cleanly unobstructed!
      if (isSpillNotch) continue;

      const dist = tier.radius * (isSpillNotch ? 0.92 : 0.96 + rng() * 0.18);
      const bx = tier.x + Math.cos(ang) * dist;
      const bz = tier.z + Math.sin(ang) * dist;
      const gY = evalGroundY(bx, bz);
      const dropToGround = Math.max(1.2, tier.y - gY + 1.0);
      const rockR = (0.76 + rng() * 0.58) * (tier.radius / 2.8);
      const rockH = isSpillNotch
        ? Math.max(0.7, dropToGround * 0.65)
        : isInNotch
          ? Math.max(0.85, dropToGround * 0.72)
          : dropToGround * (0.76 + rng() * 0.34) + 0.35;

      const rockMat = b % 3 === 0 ? mossyBasaltMat : wetBasaltMat;
      const rock = new THREE.Mesh(b % 2 === 0 ? rockGeoA : rockGeoB, rockMat);
      const topY = isSpillNotch ? tier.y - 0.08 : tier.y + 0.22 + rng() * 0.52;
      rock.position.set(bx, topY - rockH * 0.52, bz);
      rock.scale.set(rockR * (1.0 + rng() * 0.35), rockH, rockR * (0.9 + rng() * 0.35));
      rock.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
      group.add(rock);

      // Lush flanking boulders & fern clusters on outer ravine banks so the tiers merge into the hill
      if (!isSpillNotch && !isInNotch && b % 2 === 0) {
        const fx = bx + Math.cos(ang) * 0.65;
        const fz = bz + Math.sin(ang) * 0.65;
        const fgY = evalGroundY(fx, fz);
        addFernClump(
          group,
          mossFernMat,
          fx,
          Math.max(fgY, topY - 0.32),
          fz,
          0.82 + rng() * 0.45,
          seed + i * 97 + b * 17
        );
      }
    }

    // Animated pool water surface disc
    appendWaterPoolDisc(wPos, wNorm, wUv, wCol, wIdx, {
      cx: tier.x,
      cy: tier.y,
      cz: tier.z,
      radiusX: tier.radius * 0.98,
      radiusZ: tier.radius * 0.94,
      impactDirX: Math.cos(inAng),
      impactDirZ: Math.sin(inAng),
    });

    // Parabolic 3D curved spillway pouring cleanly over the basalt lip into Tier `i + 1`
    if (i < tiers.length - 1) {
      const nxt = tiers[i + 1];
      const dx = nxt.x - tier.x;
      const dz = nxt.z - tier.z;
      const dist = Math.max(0.1, Math.hypot(dx, dz));
      const ux = dx / dist;
      const uz = dz / dist;

      const lipX = tier.x + ux * (tier.radius * 0.86);
      const lipZ = tier.z + uz * (tier.radius * 0.86);
      const landX = nxt.x - ux * (nxt.radius * 0.22);
      const landZ = nxt.z - uz * (nxt.radius * 0.22);

      const spillSegs = 12;
      const spillW = tier.spillWidth || 1.85;
      const spillSamples = [];
      for (let k = 0; k <= spillSegs; k += 1) {
        const f = k / spillSegs;
        const sx = lerp(lipX, landX, f);
        const sz = lerp(lipZ, landZ, f);
        // Pure strictly-monotonic gravity parabola arcing cleanly in front of the basalt ledge
        const dropFrac = Math.pow(f, 1.85);
        const sy = lerp(tier.y - 0.1, nxt.y - 0.08, dropFrac);
        spillSamples.push({
          x: sx,
          y: sy,
          z: sz,
          width: spillW * lerp(0.88, 1.28, f),
          turb: lerp(0.58, 1.0, smoothstep(0.08, 0.82, f)),
          depth: lerp(0.75, 0.52, f),
          speed: lerp(0.75, 1.0, f),
          archHeight: 0.16,
          edgeDrop: 0.14,
        });
      }
      appendWaterRibbon(wPos, wNorm, wUv, wCol, wIdx, spillSamples, { crossSegs: 4 });

      // Low, gentle splash mist hugging the plunge waterline (never tall vertical upward jets)
      appendMistPuffCluster(mPos, mNorm, mUv, mCol, mIdx, {
        cx: landX,
        cy: nxt.y,
        cz: landZ,
        radius: spillW * 0.62,
        count: i === tiers.length - 2 ? 5 : 4,
        rise: 0.48,
        seed: seed + i * 131,
      });
    }
  }

  // 3. Clearly visible animated rocky outflow brook meandering from the final basin into the harbor
  if (outflowPath.length >= 2) {
    const brookSamples = [];
    const subSteps = 6;
    const rawPts = [];
    for (let i = 0; i < outflowPath.length - 1; i += 1) {
      const [x0, z0, w0] = outflowPath[i];
      const [x1, z1, w1] = outflowPath[i + 1];
      const steps = i === outflowPath.length - 2 ? subSteps + 1 : subSteps;
      for (let k = 0; k < steps; k += 1) {
        const f = k / subSteps;
        rawPts.push({
          x: lerp(x0, x1, f),
          z: lerp(z0, z1, f),
          width: lerp(w0, w1, f),
        });
      }
    }

    // Compute smooth, strictly monotonic downhill brook elevation from final pool to harbor
    const lastTierY = tiers.length ? tiers[tiers.length - 1].y : 3.8;
    const rawWaterY = new Float32Array(rawPts.length);
    for (let i = 0; i < rawPts.length; i += 1) {
      const p = rawPts[i];
      const prev = rawPts[Math.max(0, i - 1)];
      const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const rx = -dz / len;
      const rz = dx / len;

      const gC = evalGroundY(p.x, p.z);
      const gL = evalGroundY(p.x - rx * p.width * 0.32, p.z - rz * p.width * 0.32);
      const gR = evalGroundY(p.x + rx * p.width * 0.32, p.z + rz * p.width * 0.32);
      const meshSafeY = Math.max(0.32, gC + 0.42, (gL + gR) * 0.5 + 0.1);
      if (i === 0) {
        rawWaterY[0] = lastTierY - 0.1;
      } else {
        rawWaterY[i] = Math.min(rawWaterY[i - 1] - 0.03, meshSafeY);
      }
    }
    // 1-pass smoothing while preserving strictly monotonic downhill flow (no sudden stairs or uphill bends)
    const smoothWaterY = new Float32Array(rawWaterY);
    for (let i = 1; i < rawPts.length - 1; i += 1) {
      const avg = (rawWaterY[i - 1] + rawWaterY[i] * 2.0 + rawWaterY[i + 1]) * 0.25;
      smoothWaterY[i] = Math.min(smoothWaterY[i - 1] - 0.025, Math.max(rawWaterY[i], avg));
    }

    for (let i = 0; i < rawPts.length; i += 1) {
      const p = rawPts[i];
      const prev = rawPts[Math.max(0, i - 1)];
      const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
      const frac = i / Math.max(1, rawPts.length - 1);
      const horiz = Math.max(0.25, Math.hypot(next.x - prev.x, next.z - prev.z));
      const slope =
        Math.max(0, smoothWaterY[Math.max(0, i - 1)] - smoothWaterY[Math.min(rawPts.length - 1, i + 1)]) / horiz;
      brookSamples.push({
        x: p.x,
        y: smoothWaterY[i],
        z: p.z,
        width: p.width,
        turb: clamp01(0.22 + slope * 0.95 + (1.0 - frac) * 0.1),
        depth: lerp(0.72, 0.36, frac),
        speed: clamp01(0.46 + slope * 0.65),
        archHeight: 0.08,
        edgeDrop: 0.16,
      });
    }
    appendWaterRibbon(wPos, wNorm, wUv, wCol, wIdx, brookSamples, { crossSegs: 4 });

    // Natural clustered river stones & creekside ferns along bends (NOT uniform marching dots!)
    for (let i = 2; i < brookSamples.length - 2; i += 3) {
      const s = brookSamples[i];
      const nxt = brookSamples[Math.min(brookSamples.length - 1, i + 1)];
      const dx = nxt.x - s.x;
      const dz = nxt.z - s.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const rx = -dz / len;
      const rz = dx / len;

      const side = (i % 6 === 2 ? 1 : -1) * (rng() < 0.78 ? 1 : -1);
      const clusterN = 2 + (rng() < 0.45 ? 1 : 0);
      for (let c = 0; c < clusterN; c += 1) {
        const offset = s.width * 0.5 + 0.1 + rng() * 0.55;
        const along = (rng() - 0.5) * 1.1;
        const bx = s.x + rx * side * offset + (dx / len) * along;
        const bz = s.z + rz * side * offset + (dz / len) * along;
        const gY = evalGroundY(bx, bz);
        if (gY < 0.25) continue;
        const rad = 0.35 + rng() * 0.48;
        const stone = new THREE.Mesh(c % 2 === 0 ? rockGeoA : rockGeoB, c === 0 ? wetBasaltMat : mossyBasaltMat);
        stone.position.set(bx, Math.max(gY, s.y - 0.15) + rad * 0.08, bz);
        stone.scale.set(rad * 1.25, rad * 0.55, rad * 0.95);
        stone.rotation.y = rng() * Math.PI * 2;
        group.add(stone);
      }
      if (s.y > 1.2 && rng() < 0.65) {
        const fx = s.x - rx * side * (s.width * 0.62 + 0.35);
        const fz = s.z - rz * side * (s.width * 0.62 + 0.35);
        addFernClump(group, mossFernMat, fx, evalGroundY(fx, fz), fz, 0.72 + rng() * 0.3, seed + i * 29);
      }
    }

    if (steppingStoneCrossing) {
      const [cx, cz, ux, uz, width] = steppingStoneCrossing;
      const rx = -uz;
      const rz = ux;
      for (let s = 0; s < 4; s += 1) {
        const f = ((s + 0.5) / 4 - 0.5) * 2.0;
        const sx = cx + rx * f * (width * 0.42) + ux * ((s % 2) * 0.2 - 0.1);
        const sz = cz + rz * f * (width * 0.42) + uz * ((s % 2) * 0.2 - 0.1);
        const sy = Math.max(0.4, evalGroundY(sx, sz) + 0.38);
        const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 7), wetBasaltMat);
        slab.position.set(sx, sy, sz);
        slab.scale.set(1.18, 1.0, 0.88);
        slab.rotation.y = rng() * Math.PI;
        group.add(slab);
      }
    }
  }

  // Final unified animated water mesh (1 draw call!)
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  waterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wNorm, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
  waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
  waterGeo.setIndex(wIdx);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.userData.isSurfEffect = true;
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  const mistMesh = buildMistMesh(mPos, mNorm, mUv, mCol, mIdx, mistMat);
  if (mistMesh) group.add(mistMesh);
}

/**
 * OPTION 2 PROTOTYPE — Terrain-Hugging Animated Waterfalls + Meandering Mountain Creek.
 *
 * Uses terrain-painted wet basalt chutes on sheer cliffs (no floating dots of rocks on cliffs!),
 * natural basalt outcrops at cliff lips & plunge basins, rising mist wisps, and a brightly visible
 * meandering valley creek flowing continuously to the bay shoreline.
 */
export function addTerrainWaterfallAndCreek(
  group,
  trackMat,
  {
    evalGroundY,
    falls = [],
    springHead = null,
    creek = null,
    creeks = null,
    calmness = 0.0,
    boulderScale = 1.0,
    seed = 77,
  }
) {
  const rng = mulberry32(seed);
  const { wetBasaltMat, mossyBasaltMat, darkBedMat, mossFernMat } =
    createWetBasaltAndMossMaterials(trackMat);
  const waterMat = createFlowingWaterMaterial(trackMat, { baseOpacity: 0.94 });
  const mistMat = createWaterMistMaterial(trackMat, { baseOpacity: 0.48 });

  const rockGeoA = makeStoneRockGeometry(1.0, 13);
  const rockGeoB = makeStoneRockGeometry(1.0, 31);

  const wPos = [];
  const wNorm = [];
  const wUv = [];
  const wCol = [];
  const wIdx = [];

  const mPos = [];
  const mNorm = [];
  const mUv = [];
  const mCol = [];
  const mIdx = [];

  if (!Array.isArray(group.userData.waterExclusionZones)) {
    group.userData.waterExclusionZones = [];
  }
  const waterZones = group.userData.waterExclusionZones;
  const addWaterZone = (zx, zz, zr) => {
    waterZones.push({ x: zx, z: zz, r: zr });
  };

  const densifyPath = (waypoints, stepMeters = 1.05) => {
    const pts = [];
    const n = waypoints.length;
    if (n < 2) return pts;
    const catmull = (p0, p1, p2, p3, t) => {
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        0.5 *
        (2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
      );
    };
    for (let i = 0; i < n - 1; i += 1) {
      const p0 = waypoints[Math.max(0, i - 1)];
      const p1 = waypoints[i];
      const p2 = waypoints[i + 1];
      const p3 = waypoints[Math.min(n - 1, i + 2)];
      const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(2, Math.ceil(segLen / stepMeters));
      const count = i === n - 2 ? steps + 1 : steps;
      for (let k = 0; k < count; k += 1) {
        const t = k / steps;
        pts.push({
          x: catmull(p0[0], p1[0], p2[0], p3[0], t),
          z: catmull(p0[1], p1[1], p2[1], p3[1], t),
          width: lerp(p1[2], p2[2], t),
        });
      }
    }
    return pts;
  };

  // 1. Terrain-conforming cliff waterfalls + natural lip/basin rockwork + rising mist
  falls.forEach((fall, fIdx) => {
    const dense = densifyPath(fall.waypoints, 0.9);
    if (dense.length < 3) return;

    const rawH = dense.map((p) => evalGroundY(p.x, p.z));
    const waterH = new Float32Array(dense.length);
    waterH[0] = rawH[0] + 0.12;
    for (let i = 1; i < dense.length; i += 1) {
      waterH[i] = Math.min(waterH[i - 1] - 0.04, rawH[i] + 0.34);
    }

    let maxDropSlope = 0;
    let lipIdx = 0;
    let impactIdx = dense.length - 1;
    const samples = [];

    for (let i = 0; i < dense.length; i += 1) {
      const cur = dense[i];
      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      const horiz = Math.max(0.2, Math.hypot(next.x - prev.x, next.z - prev.z));
      const drop = Math.max(0.0, waterH[Math.max(0, i - 1)] - waterH[Math.min(dense.length - 1, i + 1)]);
      const slope = drop / horiz;
      if (slope > maxDropSlope && i > 1) {
        maxDropSlope = slope;
        lipIdx = Math.max(1, i - 2);
        impactIdx = Math.min(dense.length - 2, i + 2);
      }

      const steepT = smoothstep(0.28, 1.3, slope);
      const isHead = i === 0;
      samples.push({
        x: cur.x,
        y: isHead ? rawH[0] - 0.16 : waterH[i],
        z: cur.z,
        width: cur.width * (1.0 + steepT * 0.24),
        turb: clamp01(0.32 + steepT * 0.68),
        depth: clamp01(0.74 - steepT * 0.22),
        speed: clamp01(0.55 + steepT * 0.45),
        archHeight: lerp(0.12, 0.34, steepT),
        edgeDrop: lerp(0.14, 0.22, steepT),
        evalGroundY,
        groundConform: isHead ? 0.0 : lerp(0.35, 0.78, steepT),
        groundLift: lerp(0.26, 0.46, steepT),
      });
    }

    appendWaterRibbon(wPos, wNorm, wUv, wCol, wIdx, samples, { crossSegs: 4 });

    // Place natural rocky outcrops ONLY where the upper cleft / lip sits on gentler rock (never floating on sheer cliffs!)
    for (const anchorIdx of [0, lipIdx]) {
      const cur = dense[anchorIdx];
      const nxt = dense[Math.min(dense.length - 1, anchorIdx + 1)];
      const dx = nxt.x - cur.x;
      const dz = nxt.z - cur.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const localSlope = Math.abs(evalGroundY(cur.x, cur.z) - evalGroundY(nxt.x, nxt.z)) / len;
      if (localSlope > 0.72) continue;
      const rx = -dz / len;
      const rz = dx / len;
      for (const side of [-1, 1]) {
        const bx = cur.x + rx * side * (cur.width * 0.58 + 0.35);
        const bz = cur.z + rz * side * (cur.width * 0.58 + 0.35);
        const gY = evalGroundY(bx, bz);
        if (Math.abs(gY - evalGroundY(cur.x, cur.z)) > 1.8) continue;
        const rad = 1.05 + rng() * 0.45;
        const rock = new THREE.Mesh((anchorIdx + fIdx) % 2 === 0 ? rockGeoA : rockGeoB, mossyBasaltMat);
        rock.position.set(bx, gY - 0.18, bz);
        rock.scale.set(rad * 1.35, rad * 0.85, rad * 1.1);
        rock.rotation.y = rng() * Math.PI * 2;
        rock.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.72 }];
        group.add(rock);

        addFernClump(
          group,
          mossFernMat,
          bx + rx * side * 0.45,
          gY + rad * 0.25,
          bz + rz * side * 0.45,
          0.9 + rng() * 0.35,
          seed + fIdx * 197 + anchorIdx * 13 + side
        );
      }
    }

    // Plunge pool basin + clustered mossy boulders + rising mist spray at foot of the fall
    const poolPt = fall.poolCenter
      ? { x: fall.poolCenter[0], z: fall.poolCenter[1] }
      : dense[Math.min(dense.length - 1, impactIdx)];
    const poolRadius = fall.poolRadius || 3.6;
    addWaterZone(poolPt.x, poolPt.z, poolRadius + 2.4);
    for (let i = 0; i < dense.length; i += 2) {
      addWaterZone(dense[i].x, dense[i].z, dense[i].width * 0.5 + 2.0);
    }
    const poolY = Math.max(0.5, evalGroundY(poolPt.x, poolPt.z) + 0.44);

    const prevPt = dense[Math.max(0, impactIdx - 2)];
    const inDx = prevPt.x - poolPt.x;
    const inDz = prevPt.z - poolPt.z;
    const inLen = Math.max(0.01, Math.hypot(inDx, inDz));

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(poolRadius * 0.92, poolRadius * 0.76, 0.52, 14),
      darkBedMat
    );
    basin.position.set(poolPt.x, poolY - 0.42, poolPt.z);
    group.add(basin);

    appendWaterPoolDisc(wPos, wNorm, wUv, wCol, wIdx, {
      cx: poolPt.x,
      cy: poolY,
      cz: poolPt.z,
      radiusX: poolRadius,
      radiusZ: poolRadius * 0.92,
      impactDirX: inDx / inLen,
      impactDirZ: inDz / inLen,
    });

    // Organic clusters of mossy boulders around plunge pool perimeter (skipping steep cliff back-wall & outflow!)
    const outAng = Math.atan2(-inDz, -inDx);
    for (let b = 0; b < 11; b += 1) {
      const a = (b / 11) * Math.PI * 2.0 + rng() * 0.22;
      const dOut = Math.abs(Math.atan2(Math.sin(a - outAng), Math.cos(a - outAng)));
      if (dOut < 0.72) continue;
      const bx = poolPt.x + Math.cos(a) * (poolRadius * (0.94 + rng() * 0.22));
      const bz = poolPt.z + Math.sin(a) * (poolRadius * (0.94 + rng() * 0.22));
      const gY = evalGroundY(bx, bz);
      // Skip boulders that land high up on the steep cliff wall behind the plunge pool!
      if (gY > poolY + 1.35) continue;
      const rad = 0.78 + rng() * 0.68;
      const rock = new THREE.Mesh(b % 2 === 0 ? rockGeoA : rockGeoB, b % 3 === 0 ? mossyBasaltMat : wetBasaltMat);
      rock.position.set(bx, Math.max(gY, poolY - 0.25) + rad * 0.06, bz);
      rock.scale.set(rad * 1.3, rad * 0.76, rad * 1.05);
      rock.rotation.y = rng() * Math.PI * 2;
      rock.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.72 }];
      group.add(rock);

      if (b % 3 === 0) {
        addFernClump(
          group,
          mossFernMat,
          bx + Math.cos(a) * 0.55,
          Math.max(gY, poolY) + 0.08,
          bz + Math.sin(a) * 0.55,
          0.92 + rng() * 0.38,
          seed + fIdx * 241 + b * 17
        );
      }
    }

    appendMistPuffCluster(mPos, mNorm, mUv, mCol, mIdx, {
      cx: poolPt.x + (inDx / inLen) * (poolRadius * 0.28),
      cy: poolY,
      cz: poolPt.z + (inDz / inLen) * (poolRadius * 0.28),
      radius: fall.mistRadius || poolRadius * 0.85,
      count: 8,
      rise: 2.6,
      seed: seed + fIdx * 317,
    });
  });

    // 1b. Optional modest mossy hillside springhead grotto (no waterfall drop — e.g. Maupiti)
    if (springHead) {
      const { x: sx, z: sz, radius: sr = 2.0, outDirX = 1.0, outDirZ = 0.0 } = springHead;
      addWaterZone(sx, sz, sr + 2.4);
      const sOutLen = Math.max(0.01, Math.hypot(outDirX, outDirZ));
      const ux = outDirX / sOutLen;
      const uz = outDirZ / sOutLen;
      const outAng = Math.atan2(uz, ux);
      const sy = Math.max(0.5, evalGroundY(sx, sz) + 0.36);

      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(sr * 0.88, sr * 0.72, 0.45, 14),
        darkBedMat
      );
      basin.position.set(sx, sy - 0.48, sz);
      group.add(basin);

      appendWaterPoolDisc(wPos, wNorm, wUv, wCol, wIdx, {
        cx: sx,
        cy: sy,
        cz: sz,
        radiusX: sr,
        radiusZ: sr * 0.9,
        impactDirX: -ux,
        impactDirZ: -uz,
      });

      // Mossy basalt outcrop crescent framing the springhead + lush ferns
      for (let b = 0; b < 9; b += 1) {
        const a = (b / 9) * Math.PI * 2.0 + rng() * 0.18;
        const dOut = Math.abs(Math.atan2(Math.sin(a - outAng), Math.cos(a - outAng)));
        if (dOut < 0.78) continue;
        const isBack = dOut > 2.1;
        const bx = sx + Math.cos(a) * (sr * (0.94 + rng() * 0.18));
        const bz = sz + Math.sin(a) * (sr * (0.94 + rng() * 0.18));
        const gY = evalGroundY(bx, bz);
        const rad = (isBack ? 0.95 : 0.62) * boulderScale * (0.85 + rng() * 0.35);
        const rock = new THREE.Mesh(b % 2 === 0 ? rockGeoA : rockGeoB, b % 2 === 0 ? mossyBasaltMat : wetBasaltMat);
        rock.position.set(bx, Math.max(gY, sy - 0.18) + rad * (isBack ? 0.25 : 0.08), bz);
        rock.scale.set(rad * 1.25, rad * (isBack ? 1.15 : 0.68), rad);
        rock.rotation.y = rng() * Math.PI * 2;
        rock.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.72 }];
        group.add(rock);

        if (b % 2 === 0) {
          addFernClump(
            group,
            mossFernMat,
            bx + Math.cos(a) * 0.42,
            Math.max(gY, sy) + 0.08,
            bz + Math.sin(a) * 0.42,
            0.78 + rng() * 0.35,
            seed + b * 41
          );
        }
      }
    }

  // 2. Brightly visible meandering mountain creeks (supports single `creek` or multiple braided/tributary `creeks`)
  const creekList = [];
  if (creek && creek.waypoints?.length >= 2) creekList.push(creek);
  if (Array.isArray(creeks)) {
    for (const c of creeks) {
      if (c && c.waypoints?.length >= 2) creekList.push(c);
    }
  }

  for (let cIdx = 0; cIdx < creekList.length; cIdx += 1) {
    const ck = creekList[cIdx];
    const dense = densifyPath(ck.waypoints, 1.15);
    for (let i = 0; i < dense.length; i += 2) {
      addWaterZone(dense[i].x, dense[i].z, dense[i].width * 0.5 + 2.2);
    }
    const rawCreekH = new Float32Array(dense.length);

    // Lift creek cleanly above coarse polar terrain triangles while enforcing strictly monotonic downhill descent
    for (let i = 0; i < dense.length; i += 1) {
      const cur = dense[i];
      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const rx = -dz / len;
      const rz = dx / len;

      const gC = evalGroundY(cur.x, cur.z);
      const gL = evalGroundY(cur.x - rx * cur.width * 0.34, cur.z - rz * cur.width * 0.34);
      const gR = evalGroundY(cur.x + rx * cur.width * 0.34, cur.z + rz * cur.width * 0.34);
      const safeY = Math.max(0.3, gC + 0.46, (gL + gR) * 0.5 + 0.14);
      rawCreekH[i] = i === 0 ? safeY : Math.min(rawCreekH[i - 1] - 0.015, safeY);
    }
    const creekH = new Float32Array(rawCreekH);
    for (let i = 1; i < dense.length - 1; i += 1) {
      const avg = (rawCreekH[i - 1] + rawCreekH[i] * 2.0 + rawCreekH[i + 1]) * 0.25;
      creekH[i] = Math.min(creekH[i - 1] - 0.012, Math.max(rawCreekH[i], avg));
    }

    const isTributary = Boolean(ck.isTributary);
    const creekSamples = [];
    for (let i = 0; i < dense.length; i += 1) {
      const cur = dense[i];
      const prev = dense[Math.max(0, i - 1)];
      const next = dense[Math.min(dense.length - 1, i + 1)];
      const horiz = Math.max(0.25, Math.hypot(next.x - prev.x, next.z - prev.z));
      const slope = Math.max(0, creekH[Math.max(0, i - 1)] - creekH[Math.min(dense.length - 1, i + 1)]) / horiz;
      const mouthFade = isTributary ? 0.0 : smoothstep(dense.length - 6, dense.length - 1, i);
      const baseTurb = lerp(0.18, 0.08, calmness);
      const baseSpd = lerp(0.42, 0.26, calmness);
      creekSamples.push({
        x: cur.x,
        y: creekH[i],
        z: cur.z,
        width: cur.width,
        turb: clamp01(baseTurb + slope * lerp(1.15, 0.72, calmness) + mouthFade * 0.18),
        depth: lerp(lerp(0.72, 0.84, calmness), 0.32, mouthFade),
        speed: clamp01(baseSpd + slope * 0.72),
        archHeight: lerp(0.11, 0.07, calmness),
        edgeDrop: 0.18,
      });
    }
    appendWaterRibbon(wPos, wNorm, wUv, wCol, wIdx, creekSamples, { crossSegs: 4 });

    // Natural irregular clusters of wet volcanic stones & riverside ferns along creek bends
    const stoneStep = ck.stoneStep || 4;
    for (let i = 2; i < dense.length - 3; i += stoneStep) {
      const cur = dense[i];
      const nxt = dense[Math.min(dense.length - 1, i + 1)];
      const dx = nxt.x - cur.x;
      const dz = nxt.z - cur.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const rx = -dz / len;
      const rz = dx / len;

      const side = ((i + cIdx * 3) % (stoneStep * 2) < stoneStep ? 1 : -1) * (rng() < 0.8 ? 1 : -1);
      const clusterCount = 2 + (rng() < 0.45 ? 1 : 0);
      for (let c = 0; c < clusterCount; c += 1) {
        const bankDist = cur.width * 0.5 + 0.12 + rng() * 0.6;
        const along = (rng() - 0.5) * 1.4;
        const bx = cur.x + rx * side * bankDist + (dx / len) * along;
        const bz = cur.z + rz * side * bankDist + (dz / len) * along;
        const gY = evalGroundY(bx, bz);
        if (gY < 0.25) continue;
        const rad = (0.38 + rng() * 0.48) * boulderScale;
        const cobble = new THREE.Mesh(c % 2 === 0 ? rockGeoA : rockGeoB, c === 0 ? wetBasaltMat : mossyBasaltMat);
        cobble.position.set(bx, Math.max(gY, creekH[i] - 0.18) + rad * 0.07, bz);
        cobble.scale.set(rad * 1.32, rad * 0.52, rad * 0.96);
        cobble.rotation.y = rng() * Math.PI * 2;
        if (rad >= 0.3) {
          cobble.userData.solidColliders = [{ shape: 'circle', x: 0.0, z: 0.0, r: 0.68 }];
        }
        group.add(cobble);
      }

      if (creekH[i] > 0.9 && rng() < 0.75) {
        const fx = cur.x - rx * side * (cur.width * 0.56 + 0.42);
        const fz = cur.z - rz * side * (cur.width * 0.56 + 0.42);
        const fgY = evalGroundY(fx, fz);
        if (fgY > 0.55) {
          addFernClump(group, mossFernMat, fx, fgY + 0.04, fz, (0.8 + rng() * 0.4) * Math.min(1.1, boulderScale + 0.15), seed + cIdx * 313 + i * 53 + side * 7);
        }
      }
    }

    const crossing = ck.steppingStoneCrossing;
    if (crossing) {
      const [cx, cz, ux, uz, width] = crossing;
      const rx = -uz;
      const rz = ux;
      const count = width > 4.0 ? 5 : width < 2.2 ? 3 : 4;
      for (let s = 0; s < count; s += 1) {
        const f = ((s + 0.5) / count - 0.5) * 2.0;
        const sx = cx + rx * f * (width * 0.43) + ux * ((s % 2) * 0.22 - 0.11);
        const sz = cz + rz * f * (width * 0.43) + uz * ((s % 2) * 0.22 - 0.11);
        const sy = Math.max(0.45, evalGroundY(sx, sz) + 0.44);
        const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.5, 0.24, 7), wetBasaltMat);
        slab.position.set(sx, sy, sz);
        slab.scale.set(1.18, 1.0, 0.88);
        slab.rotation.y = rng() * Math.PI;
        group.add(slab);
      }
    }
  }

  // Final unified animated water mesh (1 draw call for BOTH falls + plunge pools + entire creek!)
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  waterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wNorm, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
  waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
  waterGeo.setIndex(wIdx);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.userData.isSurfEffect = true;
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  const mistMesh = buildMistMesh(mPos, mNorm, mUv, mCol, mIdx, mistMat);
  if (mistMesh) group.add(mistMesh);
}
