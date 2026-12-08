/**
 * Walk-Only Living Island Layer for `WalkableIslandScene` (Phases 1, 2 & 3).
 *
 * Mounts exclusively in Walk Shore mode (zero cost in `map.html`, Shore Diorama, or
 * Open-Sea Sailing) using `THREE.InstancedMesh` + GPU vertex-shader animation:
 *  - Phase 1: Lush instanced vegetation (sword-ferns, tropical/steppe grass tufts,
 *             banana/taro clusters, flowering hibiscus/tiare shrubs) with GPU wind sway.
 *  - Phase 2: Regional walk-only village expansion (textured huts, woven lauhala mats,
 *             fish-drying racks, umu fire rings) on all 15 inhabited islands.
 *  - Phase 3: GPU-animated instanced wildlife (seabird flocks with soar/perch lifecycle,
 *             lagoon reef fish schools, green sea turtles, scurrying beach crabs,
 *             fluttering butterflies, and inhabited village chickens & pigs).
 */

import * as THREE from 'three';
import {
  applyBasaltMaterialTextures,
  applyCoralSandMaterialTextures,
  applyThatchMaterialTextures,
  applyTimberMaterialTextures,
  applyWovenPandanusMaterialTextures,
  enhanceFoliageMaterialWithWind,
  updateSharedFoliageWindTime,
} from './ProceduralTextures.js';

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG & Small Math Utilities
// ---------------------------------------------------------------------------

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = (seed || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296.0;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mergeSimpleGeometries(items) {
  // items: [{ geo, matrix, colorRgb }]
  let totalVerts = 0;
  let totalIdx = 0;
  let hasColor = false;
  for (const it of items) {
    const p = it.geo.getAttribute('position');
    if (!it.geo.getAttribute('normal')) it.geo.computeVertexNormals();
    totalVerts += p.count;
    totalIdx += it.geo.index ? it.geo.index.count : p.count;
    if (it.colorRgb || it.geo.getAttribute('color')) hasColor = true;
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNrm = new Float32Array(totalVerts * 3);
  const outUv = new Float32Array(totalVerts * 2);
  const outCol = hasColor ? new Float32Array(totalVerts * 3) : null;
  const outIdx =
    totalVerts > 65535
      ? new Uint32Array(totalIdx)
      : new Uint16Array(totalIdx);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  const tmpCol = new THREE.Color();
  let vOff = 0;
  let iOff = 0;

  for (const it of items) {
    const { geo, matrix, colorRgb } = it;
    const pAttr = geo.getAttribute('position');
    const nAttr = geo.getAttribute('normal');
    const uvAttr = geo.getAttribute('uv');
    const cAttr = geo.getAttribute('color');
    const count = pAttr.count;

    if (matrix) nMat.getNormalMatrix(matrix);
    const flip = matrix ? matrix.determinant() < 0 : false;
    let cr = 1.0;
    let cg = 1.0;
    let cb = 1.0;
    if (colorRgb !== undefined && colorRgb !== null) {
      if (typeof colorRgb === 'number') {
        tmpCol.setHex(colorRgb);
        cr = tmpCol.r;
        cg = tmpCol.g;
        cb = tmpCol.b;
      } else {
        cr = colorRgb[0];
        cg = colorRgb[1];
        cb = colorRgb[2];
      }
    }

    for (let i = 0; i < count; i += 1) {
      v.fromBufferAttribute(pAttr, i);
      if (matrix) v.applyMatrix4(matrix);
      const d3 = (vOff + i) * 3;
      outPos[d3] = v.x;
      outPos[d3 + 1] = v.y;
      outPos[d3 + 2] = v.z;

      n.fromBufferAttribute(nAttr, i);
      if (matrix) n.applyMatrix3(nMat).normalize();
      outNrm[d3] = n.x;
      outNrm[d3 + 1] = n.y;
      outNrm[d3 + 2] = n.z;

      const d2 = (vOff + i) * 2;
      if (uvAttr) {
        outUv[d2] = uvAttr.getX(i);
        outUv[d2 + 1] = uvAttr.getY(i);
      }

      if (outCol) {
        if (cAttr) {
          outCol[d3] = cAttr.getX(i) * cr;
          outCol[d3 + 1] = cAttr.getY(i) * cg;
          outCol[d3 + 2] = cAttr.getZ(i) * cb;
        } else {
          outCol[d3] = cr;
          outCol[d3 + 1] = cg;
          outCol[d3 + 2] = cb;
        }
      }
    }

    if (geo.index) {
      const idx = geo.index.array;
      for (let t = 0; t + 2 < idx.length; t += 3) {
        if (flip) {
          outIdx[iOff] = idx[t] + vOff;
          outIdx[iOff + 1] = idx[t + 2] + vOff;
          outIdx[iOff + 2] = idx[t + 1] + vOff;
        } else {
          outIdx[iOff] = idx[t] + vOff;
          outIdx[iOff + 1] = idx[t + 1] + vOff;
          outIdx[iOff + 2] = idx[t + 2] + vOff;
        }
        iOff += 3;
      }
    } else {
      for (let t = 0; t + 2 < count; t += 3) {
        if (flip) {
          outIdx[iOff] = vOff + t;
          outIdx[iOff + 1] = vOff + t + 2;
          outIdx[iOff + 2] = vOff + t + 1;
        } else {
          outIdx[iOff] = vOff + t;
          outIdx[iOff + 1] = vOff + t + 1;
          outIdx[iOff + 2] = vOff + t + 2;
        }
        iOff += 3;
      }
    }
    vOff += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  if (outCol) {
    merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  }
  merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------------------
// Shared Cached Prototype Geometries (Zero Duplication Across Island Loads!)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Procedural 256x256 Tropical Butterfly Wing Atlas (RGB = Pattern, A = TintMask)
// ---------------------------------------------------------------------------

let sharedButterflyTex = null;

function getButterflyWingTexture() {
  if (sharedButterflyTex) return sharedButterflyTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  };

  // Forewing veins: curved radial ribs from wing root/cell to outer margin
  const fwVeins = [
    (u) => 0.86 + 0.04 * u,
    (u) => 0.72 + 0.08 * Math.sin(u * Math.PI * 0.55),
    (u) => 0.58 + 0.05 * Math.sin(u * Math.PI * 0.6),
    (u) => 0.44 - 0.02 * u,
    (u) => 0.29 - 0.05 * u,
    (u) => 0.15 - 0.04 * u,
  ];
  const fwPearls = [
    [0.91, 0.13, 0.032],
    [0.91, 0.28, 0.034],
    [0.90, 0.43, 0.035],
    [0.89, 0.58, 0.036],
    [0.87, 0.73, 0.035],
    [0.83, 0.86, 0.031],
    // Larger sub-apical white wingtip markings (Monarch / Great Eggfly signature)
    [0.74, 0.81, 0.052],
    [0.77, 0.67, 0.046],
    [0.79, 0.51, 0.038],
    [0.65, 0.86, 0.040],
  ];

  // Hindwing veins & scalloped marginal pearls
  const hwVeins = [
    (u) => 0.84 + 0.04 * u,
    (u) => 0.68 + 0.02 * Math.sin(u * Math.PI * 0.5),
    (u) => 0.52 - 0.03 * u,
    (u) => 0.35 - 0.06 * u,
    (u) => 0.18 - 0.05 * u,
  ];
  const hwPearls = [
    [0.90, 0.15, 0.035],
    [0.91, 0.32, 0.038],
    [0.91, 0.50, 0.038],
    [0.90, 0.68, 0.036],
    [0.88, 0.84, 0.033],
  ];
  const hwEyespots = [
    [0.59, 0.37, 0.115],
    [0.55, 0.67, 0.082],
  ];

  for (let iy = 0; iy < size; iy += 1) {
    const v = (iy + 0.5) / size;
    for (let ix = 0; ix < size; ix += 1) {
      const u = (ix + 0.5) / size;
      const idx = (iy * size + ix) * 4;

      // Bottom-left swatch reserved for rigid insect body, head & clubbed antennae
      if (u < 0.048 && v < 0.048) {
        data[idx] = 34;
        data[idx + 1] = 27;
        data[idx + 2] = 24;
        data[idx + 3] = 0; // 0 = no instanceColor tinting
        continue;
      }

      let r = 0.96;
      let g = 0.95;
      let b = 0.92;
      let tintMask = 1.0;

      if (v >= 0.48) {
        // --- FOREWING ATLAS (v in [0.50, 0.96], u in [0.06, 0.96]) ---
        const fu = clamp((u - 0.06) / 0.90, 0.0, 1.0);
        const ft = clamp((v - 0.50) / 0.46, 0.0, 1.0);

        // Luminous warm-center to rich-base wing gradient
        const radialGlow = 0.78 + 0.24 * smoothstep(0.05, 0.45, fu) * (1.0 - 0.14 * smoothstep(0.62, 0.95, fu));
        r = radialGlow * 1.0;
        g = radialGlow * 0.985;
        b = radialGlow * 0.955;

        // Subtle mid-wing bright iridescent sheen band
        const sheen = Math.exp(-Math.pow((fu - 0.48) / 0.19, 2.0)) * 0.09;
        r = Math.min(1.0, r + sheen);
        g = Math.min(1.0, g + sheen);
        b = Math.min(1.0, b + sheen);

        // Dark velvety outer margin (widens gracefully at apex) + leading costal bar
        const apexWiden = 0.15 * smoothstep(0.45, 0.95, ft) * smoothstep(0.45, 0.88, fu);
        const borderStart = 0.80 - apexWiden;
        let darkMask = smoothstep(borderStart - 0.035, borderStart + 0.035, fu);
        darkMask = Math.max(darkMask, smoothstep(0.89, 0.95, ft)); // leading edge costa
        darkMask = Math.max(darkMask, (1.0 - smoothstep(0.0, 0.16, fu)) * 0.82); // thorax wing-root

        // Discal cross-vein & 6 radiating wing veins
        const veinHalfW = 0.0145 - fu * 0.004;
        let veinMask = 0.0;
        for (let k = 0; k < fwVeins.length; k += 1) {
          const dv = Math.abs(ft - fwVeins[k](fu));
          veinMask = Math.max(veinMask, 1.0 - smoothstep(veinHalfW * 0.45, veinHalfW * 1.4, dv));
        }
        // Cross-bar closing the discal cell around fu = 0.45
        if (ft > 0.38 && ft < 0.74) {
          const dCell = Math.abs(fu - (0.44 + (ft - 0.56) * 0.18));
          veinMask = Math.max(veinMask, (1.0 - smoothstep(0.008, 0.022, dCell)) * 0.9);
        }
        darkMask = Math.max(darkMask, veinMask * 0.88);

        // Apply velvety charcoal border & veins
        r = r * (1.0 - darkMask) + 0.075 * darkMask;
        g = g * (1.0 - darkMask) + 0.068 * darkMask;
        b = b * (1.0 - darkMask) + 0.072 * darkMask;
        tintMask = 1.0 - darkMask * 0.72;

        // Crisp ivory-white marginal pearls & apical flecks
        let pearlMask = 0.0;
        for (let k = 0; k < fwPearls.length; k += 1) {
          const [pu, pt, pr] = fwPearls[k];
          const d = Math.hypot((fu - pu) * 1.15, ft - pt);
          pearlMask = Math.max(pearlMask, 1.0 - smoothstep(pr * 0.45, pr, d));
        }
        if (pearlMask > 0.001) {
          r = r * (1.0 - pearlMask) + 0.99 * pearlMask;
          g = g * (1.0 - pearlMask) + 0.97 * pearlMask;
          b = b * (1.0 - pearlMask) + 0.91 * pearlMask;
          tintMask = tintMask * (1.0 - pearlMask) + 0.12 * pearlMask;
        }
      } else {
        // --- HINDWING ATLAS (v in [0.04, 0.46], u in [0.06, 0.96]) ---
        const hu = clamp((u - 0.06) / 0.90, 0.0, 1.0);
        const ht = clamp((v - 0.04) / 0.42, 0.0, 1.0);

        const radialGlow = 0.76 + 0.24 * smoothstep(0.06, 0.44, hu);
        r = radialGlow * 0.99;
        g = radialGlow * 0.97;
        b = radialGlow * 0.93;

        // Scalloped dark outer border + inner body margin + wing root
        const scallop = 0.028 * Math.sin(ht * Math.PI * 5.0);
        let darkMask = smoothstep(0.77 + scallop, 0.84 + scallop, hu);
        darkMask = Math.max(darkMask, (1.0 - smoothstep(0.0, 0.16, hu)) * 0.8);
        darkMask = Math.max(darkMask, (1.0 - smoothstep(0.0, 0.09, ht)) * 0.55);

        // 5 radial veins
        const veinHalfW = 0.015 - hu * 0.004;
        let veinMask = 0.0;
        for (let k = 0; k < hwVeins.length; k += 1) {
          const dv = Math.abs(ht - hwVeins[k](hu));
          veinMask = Math.max(veinMask, 1.0 - smoothstep(veinHalfW * 0.45, veinHalfW * 1.4, dv));
        }
        darkMask = Math.max(darkMask, veinMask * 0.85);

        r = r * (1.0 - darkMask) + 0.078 * darkMask;
        g = g * (1.0 - darkMask) + 0.070 * darkMask;
        b = b * (1.0 - darkMask) + 0.074 * darkMask;
        tintMask = 1.0 - darkMask * 0.72;

        // Hindwing tropical eyespots (ocelli: dark ring -> warm cream iris -> dark pupil -> white glint)
        for (let k = 0; k < hwEyespots.length; k += 1) {
          const [eu, et, er] = hwEyespots[k];
          const d = Math.hypot((hu - eu) * 1.08, ht - et);
          if (d < er * 1.15) {
            const outerRing = 1.0 - smoothstep(er * 0.82, er * 1.08, d);
            const irisRing = 1.0 - smoothstep(er * 0.52, er * 0.72, d);
            const pupil = 1.0 - smoothstep(er * 0.28, er * 0.44, d);
            const glint = 1.0 - smoothstep(er * 0.06, er * 0.18, Math.hypot(hu - (eu - er * 0.14), ht - (et + er * 0.14)));

            // Dark outer ring
            r = r * (1.0 - outerRing) + 0.09 * outerRing;
            g = g * (1.0 - outerRing) + 0.08 * outerRing;
            b = b * (1.0 - outerRing) + 0.09 * outerRing;
            tintMask = tintMask * (1.0 - outerRing) + 0.25 * outerRing;

            // Warm ivory-gold iris ring
            r = r * (1.0 - irisRing) + 0.97 * irisRing;
            g = g * (1.0 - irisRing) + 0.92 * irisRing;
            b = b * (1.0 - irisRing) + 0.76 * irisRing;
            tintMask = tintMask * (1.0 - irisRing) + 0.35 * irisRing;

            // Velvety dark pupil
            r = r * (1.0 - pupil) + 0.06 * pupil;
            g = g * (1.0 - pupil) + 0.06 * pupil;
            b = b * (1.0 - pupil) + 0.08 * pupil;
            tintMask = tintMask * (1.0 - pupil) + 0.15 * pupil;

            // Crisp white highlight dot
            r = r * (1.0 - glint) + 1.0 * glint;
            g = g * (1.0 - glint) + 0.99 * glint;
            b = b * (1.0 - glint) + 0.96 * glint;
            tintMask = tintMask * (1.0 - glint) + 0.05 * glint;
          }
        }

        // Crisp ivory scalloped marginal lunules
        let pearlMask = 0.0;
        for (let k = 0; k < hwPearls.length; k += 1) {
          const [pu, pt, pr] = hwPearls[k];
          const d = Math.hypot((hu - pu) * 1.2, ht - pt);
          pearlMask = Math.max(pearlMask, 1.0 - smoothstep(pr * 0.45, pr, d));
        }
        if (pearlMask > 0.001) {
          r = r * (1.0 - pearlMask) + 0.99 * pearlMask;
          g = g * (1.0 - pearlMask) + 0.97 * pearlMask;
          b = b * (1.0 - pearlMask) + 0.91 * pearlMask;
          tintMask = tintMask * (1.0 - pearlMask) + 0.12 * pearlMask;
        }
      }

      data[idx] = Math.round(clamp(r, 0, 1) * 255);
      data[idx + 1] = Math.round(clamp(g, 0, 1) * 255);
      data[idx + 2] = Math.round(clamp(b, 0, 1) * 255);
      data[idx + 3] = Math.round(clamp(tintMask, 0, 1) * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  sharedButterflyTex = tex;
  return tex;
}

function buildParametricWingGrid(segU, segT, evalPoint, uvMinV, uvMaxV) {
  const cols = segU + 1;
  const rows = segT + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let jt = 0; jt <= segT; jt += 1) {
    const t = jt / segT;
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU;
      const vi = jt * cols + iu;
      const [x, y, z] = evalPoint(u, t);
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = z;
      uvs[vi * 2] = 0.06 + u * 0.90;
      uvs[vi * 2 + 1] = uvMinV + t * (uvMaxV - uvMinV);
    }
  }

  for (let jt = 0; jt < segT; jt += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = jt * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Upward-facing (+Y) winding for right-side XZ wing (+X right, -Z forward)
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function setConstantUv(geo, u, v) {
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 1) {
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function buildButterflyGeometry() {
  // Parametric right forewing (swept falcate tropical silhouette, facing -Z)
  const rightForewing = buildParametricWingGrid(
    6,
    6,
    (u, t) => {
      const tipRound =
        t > 0.80 ? 1.0 - 0.11 * Math.pow((t - 0.80) / 0.20, 2.0) : 1.0;
      const scallop = 0.0032 * Math.sin(t * Math.PI * 5.0) * u * u;
      const maxSpan =
        (0.098 + 0.052 * Math.sin(t * Math.PI * 0.74)) * tipRound + scallop;
      const x = 0.011 + u * (maxSpan - 0.011);

      const zLead = -0.036 - 0.058 * Math.sin(u * Math.PI * 0.56);
      const zTrail = 0.015 + 0.005 * Math.sin(u * Math.PI * 0.78);
      const archBias = -0.010 * Math.sin(t * Math.PI) * u;
      const z = zTrail + (zLead - zTrail) * t + archBias;
      const y = 0.003 + 0.0075 * Math.sin(u * Math.PI) * Math.sin(t * Math.PI);
      return [x, y, z];
    },
    0.50,
    0.96
  );

  // Parametric right hindwing (rounded scalloped lower lobe with subtle swallowtail curve)
  const rightHindwing = buildParametricWingGrid(
    5,
    6,
    (u, t) => {
      const scallop = 0.0045 * Math.sin(t * Math.PI * 5.0) * u * u;
      const tailLobe = 0.014 * Math.exp(-Math.pow((t - 0.14) / 0.14, 2.0)) * u * u;
      const maxSpan = 0.032 + 0.072 * Math.sin(t * Math.PI * 0.76) + scallop;
      const x = 0.010 + u * (maxSpan - 0.010);

      const zFront = 0.002 + 0.012 * u;
      const zBack = 0.044 + 0.046 * Math.pow(u, 0.85) + tailLobe;
      const bulge = 0.012 * Math.sin(t * Math.PI) * u;
      const z = zBack + (zFront - zBack) * t + bulge;
      const y = -0.002 + 0.0045 * Math.sin(u * Math.PI) * Math.sin(t * Math.PI);
      return [x, y, z];
    },
    0.04,
    0.46
  );

  // Sculpted velvety insect body: thorax, tapered abdomen, head & curved clubbed antennae
  const thorax = setConstantUv(new THREE.SphereGeometry(0.013, 7, 6), 0.015, 0.015);
  thorax.scale(0.95, 0.92, 2.05);

  const abdomen = setConstantUv(new THREE.SphereGeometry(0.0098, 7, 6), 0.015, 0.015);
  abdomen.scale(0.88, 0.85, 3.85);

  const head = setConstantUv(new THREE.SphereGeometry(0.0105, 6, 5), 0.015, 0.015);
  head.scale(1.08, 0.95, 0.95);

  const antStalk = setConstantUv(new THREE.CylinderGeometry(0.0014, 0.0020, 0.048, 4), 0.015, 0.015);
  const antClub = setConstantUv(new THREE.SphereGeometry(0.0034, 5, 4), 0.015, 0.015);
  antClub.scale(0.85, 0.85, 1.45);

  const mirrorX = new THREE.Matrix4().makeScale(-1, 1, 1);
  const parts = [
    { geo: rightForewing, matrix: new THREE.Matrix4(), colorRgb: 0xffffff },
    { geo: rightForewing, matrix: mirrorX, colorRgb: 0xffffff },
    { geo: rightHindwing, matrix: new THREE.Matrix4(), colorRgb: 0xffffff },
    { geo: rightHindwing, matrix: mirrorX, colorRgb: 0xffffff },
    {
      geo: thorax,
      matrix: new THREE.Matrix4().makeTranslation(0, 0.001, -0.011),
      colorRgb: 0xffffff,
    },
    {
      geo: abdomen,
      matrix: new THREE.Matrix4().makeTranslation(0, -0.001, 0.038),
      colorRgb: 0xffffff,
    },
    {
      geo: head,
      matrix: new THREE.Matrix4().makeTranslation(0, 0.003, -0.043),
      colorRgb: 0xffffff,
    },
  ];

  for (const side of [-1, 1]) {
    parts.push({
      geo: antStalk,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.013, 0.014, -0.064),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-1.12, side * -0.44, side * -0.18, 'YXZ')
        ),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0xffffff,
    });
    parts.push({
      geo: antClub,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.023, 0.024, -0.084),
      colorRgb: 0xffffff,
    });
  }

  const bfGeo = mergeSimpleGeometries(parts);
  rightForewing.dispose();
  rightHindwing.dispose();
  thorax.dispose();
  abdomen.dispose();
  head.dispose();
  antStalk.dispose();
  antClub.dispose();
  return bfGeo;
}

function buildSeaTurtleGeometry() {
  const parts = [];
  const tmpCol = new THREE.Color();

  // 1. Sculpted heart/teardrop carapace dome with vertex-colored hexagonal scute plates & golden rim
  const shell = new THREE.SphereGeometry(0.46, 18, 12);
  const sPos = shell.attributes.position;
  const sCol = new Float32Array(sPos.count * 3);
  const scuteCenters = [
    // 4 central vertebral scutes along spine (x = 0)
    [0.0, -0.30, 0.13],
    [0.0, -0.09, 0.14],
    [0.0, 0.13, 0.14],
    [0.0, 0.34, 0.12],
    // 4 pairs of costal lateral scutes
    [-0.19, -0.22, 0.14],
    [0.19, -0.22, 0.14],
    [-0.23, 0.0, 0.15],
    [0.23, 0.0, 0.15],
    [-0.20, 0.22, 0.14],
    [0.20, 0.22, 0.14],
    [-0.12, 0.40, 0.11],
    [0.12, 0.40, 0.11],
  ];

  for (let i = 0; i < sPos.count; i += 1) {
    let x = sPos.getX(i);
    let y = sPos.getY(i);
    let z = sPos.getZ(i);

    // Taper width posteriorly (+Z) for authentic heart-shaped Chelonia mydas silhouette
    const zNorm = z / 0.46; // -1 front .. +1 rear
    const widthProfile = 0.89 - 0.17 * Math.max(0, zNorm) + 0.07 * Math.exp(-Math.pow((zNorm + 0.25) / 0.55, 2.0));
    x *= widthProfile;
    z *= 1.22;

    if (y >= 0) {
      // Gently arched dorsal dome with subtle median keel & flared marginal rim
      const rEdge = Math.hypot(x / 0.42, z / 0.56);
      const keel = 0.022 * Math.exp(-Math.pow(x / 0.09, 2.0)) * (1.0 - Math.min(1.0, rEdge));
      y = y * 0.36 + keel + 0.015;
    } else {
      // Flattened creamy plastron belly tucked neatly beneath the rim
      y = y * 0.14 + 0.015;
    }
    sPos.setXYZ(i, x, y, z);

    // Vertex colors: scute mosaic on top, pale golden rim around edge, warm ivory plastron underneath
    const rNorm = Math.hypot(x / 0.40, z / 0.55);
    if (y < 0.018 && rNorm < 0.90) {
      // Warm golden-ivory plastron
      tmpCol.setHex(0xd4c38e);
    } else if (rNorm > 0.86) {
      // Marginal rim bezel plates (warm amber-olive with dark notch joints)
      const notch = Math.abs(Math.sin(Math.atan2(x, z) * 11.0));
      tmpCol.setHex(notch > 0.22 ? 0x998752 : 0x2c3b28);
    } else {
      // Distance to nearest and second-nearest scute center creates crisp Voronoi/hexagonal sutures!
      let d1 = 99.0;
      let d2 = 99.0;
      for (let k = 0; k < scuteCenters.length; k += 1) {
        const [cx, cz] = scuteCenters[k];
        const d = Math.hypot((x - cx) * 1.05, z - cz);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
      const seamGap = d2 - d1;
      if (seamGap < 0.024) {
        // Dark olive-charcoal suture line between scutes
        tmpCol.setHex(0x1f2e20);
      } else if (d1 < 0.075) {
        // Warm amber-chestnut sunburst center inside each scute
        tmpCol.setHex(0x7c6032);
      } else {
        // Deep sea-moss & olive-jade plate body
        tmpCol.setHex(0x3d5c3b);
      }
    }
    sCol[i * 3] = tmpCol.r;
    sCol[i * 3 + 1] = tmpCol.g;
    sCol[i * 3 + 2] = tmpCol.b;
  }
  shell.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  shell.computeVertexNormals();
  parts.push({ geo: shell, matrix: new THREE.Matrix4() });

  // 2. Sculpted muscular neck & contoured reptilian head with glossy eyes
  const neck = new THREE.CylinderGeometry(0.088, 0.115, 0.18, 8);
  neck.rotateX(Math.PI * 0.5);
  neck.scale(1.0, 0.78, 1.0);
  parts.push({
    geo: neck,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.032, -0.53),
    colorRgb: 0x5c7249,
  });

  const head = new THREE.SphereGeometry(0.118, 10, 8);
  const hPos = head.attributes.position;
  const hCol = new Float32Array(hPos.count * 3);
  for (let i = 0; i < hPos.count; i += 1) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);
    // Taper gently toward hooked front beak (-Z)
    const front = clamp(-z / 0.118, 0, 1);
    x *= 0.86 - front * 0.24;
    y *= 0.74 - front * 0.16;
    z *= 1.32;
    if (front > 0.65 && y < 0) y -= 0.014 * (front - 0.65); // subtle hooked beak tip
    hPos.setXYZ(i, x, y, z);
    tmpCol.setHex(y < -0.02 ? 0x9aa476 : front > 0.55 ? 0x677c4f : 0x566b43);
    hCol[i * 3] = tmpCol.r;
    hCol[i * 3 + 1] = tmpCol.g;
    hCol[i * 3 + 2] = tmpCol.b;
  }
  head.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
  head.computeVertexNormals();
  parts.push({
    geo: head,
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.048, -0.66),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    ),
  });

  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 5);
  const eyeRingGeo = new THREE.SphereGeometry(0.027, 6, 5);
  for (const side of [-1, 1]) {
    parts.push({
      geo: eyeRingGeo,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.072, 0.064, -0.705),
      colorRgb: 0x8ea073,
    });
    parts.push({
      geo: eyeGeo,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.079, 0.066, -0.712),
      colorRgb: 0x111518,
    });
  }

  // 3. Swept Hydrofoil Front Flippers (curved wing-blade profile, |x| > 0.24 for GPU swimming stroke!)
  for (const side of [-1, 1]) {
    const fGeo = new THREE.BoxGeometry(0.62, 0.048, 0.22, 6, 1, 2);
    const fPos = fGeo.attributes.position;
    const fCol = new Float32Array(fPos.count * 3);
    for (let i = 0; i < fPos.count; i += 1) {
      const lx = fPos.getX(i); // -0.31 .. +0.31
      const ly = fPos.getY(i);
      const lz = fPos.getZ(i); // -0.11 .. +0.11
      const spanT = clamp((lx + 0.31) / 0.62, 0.0, 1.0); // 0 = shoulder, 1 = paddle tip
      const chordScale = 0.72 + 0.36 * Math.sin(spanT * Math.PI * 0.82) - spanT * spanT * 0.56;
      const thickScale = 1.0 - spanT * 0.68;
      // Graceful crescent sweep backward along +Z toward the tip
      const sweepZ = -0.26 + Math.pow(spanT, 1.35) * 0.34 - Math.sin(spanT * Math.PI) * 0.05;
      const archY = -0.012 + Math.sin(spanT * Math.PI * 0.75) * 0.022 - spanT * 0.028;
      const wx = side * (0.21 + spanT * 0.64);
      const wz = sweepZ + lz * chordScale;
      const wy = archY + ly * thickScale;
      fPos.setXYZ(i, wx, wy, wz);

      // Scaled leading edge in pale olive-gold, darker mottled top blade, cream underside
      const isLead = lz < -0.04;
      const isUnder = ly < 0;
      const spot = Math.sin(spanT * 14.0 + lz * 20.0) > 0.35;
      tmpCol.setHex(
        isUnder ? 0xbcb688 : isLead ? 0x8f9664 : spot ? 0x3b4f34 : 0x566d46
      );
      fCol[i * 3] = tmpCol.r;
      fCol[i * 3 + 1] = tmpCol.g;
      fCol[i * 3 + 2] = tmpCol.b;
    }
    fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
    fGeo.computeVertexNormals();
    parts.push({ geo: fGeo, matrix: new THREE.Matrix4() });
  }

  // 4. Fan-Shaped Rear Rudder Flippers + Short Tapered Tail (+Z)
  for (const side of [-1, 1]) {
    const rGeo = new THREE.BoxGeometry(0.24, 0.036, 0.28, 3, 1, 3);
    const rPos = rGeo.attributes.position;
    const rCol = new Float32Array(rPos.count * 3);
    for (let i = 0; i < rPos.count; i += 1) {
      const lx = rPos.getX(i);
      const ly = rPos.getY(i);
      const lz = rPos.getZ(i);
      const backT = clamp((lz + 0.14) / 0.28, 0.0, 1.0); // 0 = hip, 1 = paddle rear tip
      const fanW = 0.58 + 0.65 * Math.sin(backT * Math.PI * 0.85);
      const wx = side * (0.19 + backT * 0.11) + lx * fanW;
      const wy = -0.024 + ly * (1.0 - backT * 0.55);
      const wz = 0.42 + backT * 0.28;
      rPos.setXYZ(i, wx, wy, wz);
      tmpCol.setHex(ly < 0 ? 0xb4ae80 : backT > 0.72 ? 0x6b7c54 : 0x49603e);
      rCol[i * 3] = tmpCol.r;
      rCol[i * 3 + 1] = tmpCol.g;
      rCol[i * 3 + 2] = tmpCol.b;
    }
    rGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
    rGeo.computeVertexNormals();
    parts.push({ geo: rGeo, matrix: new THREE.Matrix4() });
  }

  const tail = new THREE.ConeGeometry(0.038, 0.16, 6);
  tail.rotateX(Math.PI * 0.5);
  parts.push({
    geo: tail,
    matrix: new THREE.Matrix4().makeTranslation(0, -0.015, 0.60),
    colorRgb: 0x4b613f,
  });

  const turtleGeo = mergeSimpleGeometries(parts);
  for (const pt of parts) pt.geo.dispose();
  return turtleGeo;
}

function buildBeachCrabGeometry() {
  const parts = [];
  const tmpCol = new THREE.Color();

  // 1. Sculpted Trapezoidal Domed Carapace (wider in front, dappled coral-terracotta with pale rim)
  const shell = new THREE.SphereGeometry(0.118, 12, 8);
  const sPos = shell.attributes.position;
  const sCol = new Float32Array(sPos.count * 3);
  for (let i = 0; i < sPos.count; i += 1) {
    let x = sPos.getX(i);
    let y = sPos.getY(i);
    let z = sPos.getZ(i);
    const frontFactor = 1.0 - (z / 0.118) * 0.22; // wider toward front (-Z)
    x *= 1.32 * frontFactor;
    z *= 0.96;
    if (y > 0) {
      // Subtle sculpted branchial/cardiac carapace lobes
      const lobe = 0.008 * Math.cos(x * 26.0) * Math.cos(z * 24.0);
      y = y * 0.50 + lobe;
    } else {
      y *= 0.24;
    }
    sPos.setXYZ(i, x, y, z);

    const r = Math.hypot(x / 0.15, z / 0.11);
    if (y < -0.006) {
      tmpCol.setHex(0xe8c7a3); // pale sandy-cream sternum underside
    } else if (r > 0.84) {
      tmpCol.setHex(0xea9a69); // lighter coral-peach rim
    } else if (r < 0.45 && z < 0.03) {
      tmpCol.setHex(0xa8381d); // deep vermilion-terracotta dorsal saddle
    } else {
      tmpCol.setHex(0xd95e32); // vibrant shore-crab terracotta
    }
    sCol[i * 3] = tmpCol.r;
    sCol[i * 3 + 1] = tmpCol.g;
    sCol[i * 3 + 2] = tmpCol.b;
  }
  shell.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  shell.computeVertexNormals();
  parts.push({
    geo: shell,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.072, 0),
  });

  // 2. Raised Articulated Eyestalks + Glossy Black Eyes (iconic Pacific ghost/shore crab look!)
  const stalk = new THREE.CylinderGeometry(0.0085, 0.011, 0.052, 5);
  const eyeBall = new THREE.SphereGeometry(0.0155, 6, 5);
  for (const side of [-1, 1]) {
    parts.push({
      geo: stalk,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.048, 0.108, -0.095),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0, side * -0.22)),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0xe6aa7a,
    });
    parts.push({
      geo: eyeBall,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.055, 0.132, -0.104),
      colorRgb: 0x111316,
    });
  }

  // Helper: place a Y-aligned cylinder/cone seamlessly from 3D point A to point B (tip at B if cone)
  const upAxis = new THREE.Vector3(0, 1, 0);
  const makeSegmentMatrix = (ax, ay, az, bx, by, bz) => {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = new THREE.Vector3().subVectors(b, a);
    const dist = Math.max(0.001, dir.length());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(upAxis, dir.normalize());
    return new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, dist, 1));
  };

  // 3. Heavy Articulated Chelipeds (shoulder -> elbow -> swollen palm -> open 2-finger pincers!)
  const armUnit = new THREE.CylinderGeometry(0.017, 0.021, 1.0, 6);
  const clawPalm = new THREE.SphereGeometry(0.044, 8, 6);
  clawPalm.scale(0.88, 0.76, 1.38);
  const pincerUpper = new THREE.ConeGeometry(0.018, 0.072, 5);
  pincerUpper.rotateX(-Math.PI * 0.5);
  const pincerLower = new THREE.ConeGeometry(0.015, 0.066, 5);
  pincerLower.rotateX(-Math.PI * 0.5);

  for (const side of [-1, 1]) {
    // Upper arm (merus): carapace shoulder -> elbow
    parts.push({
      geo: armUnit,
      matrix: makeSegmentMatrix(
        side * 0.112, 0.064, -0.052,
        side * 0.168, 0.070, -0.104
      ),
      colorRgb: 0xc24822,
    });
    // Forearm (carpus): elbow -> claw palm
    parts.push({
      geo: armUnit,
      matrix: makeSegmentMatrix(
        side * 0.168, 0.070, -0.104,
        side * 0.132, 0.074, -0.148
      ),
      colorRgb: 0xd65d2d,
    });
    // Swollen curved claw palm angled inward in front
    parts.push({
      geo: clawPalm,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.128, 0.074, -0.154),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10, side * 0.52, side * 0.16, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0xe8733b,
    });
    // Upper movable pincer finger (slightly raised for alert open claw silhouette!)
    parts.push({
      geo: pincerUpper,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.090, 0.088, -0.200),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, side * 0.74, 0, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0xf4dec4,
    });
    // Lower fixed pincer finger
    parts.push({
      geo: pincerLower,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.092, 0.063, -0.200),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, side * 0.74, 0, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0xf0cfa8,
    });
  }

  // 4. Eight Seamlessly Jointed 2-Segment Walking Legs (hip -> raised knee -> pointed foot at y = 0)
  const femurUnit = new THREE.CylinderGeometry(0.0125, 0.016, 1.0, 5);
  const kneeJoint = new THREE.SphereGeometry(0.014, 5, 4);
  // Cone tip points along +Y, so makeSegmentMatrix(knee -> foot) puts the pointed claw tip right on the sand!
  const tibiaUnit = new THREE.ConeGeometry(0.013, 1.0, 5);
  const legSpecs = [
    { zHip: -0.036, zSweep: -0.055, reach: 0.98, kneeH: 0.092 },
    { zHip: -0.004, zSweep: -0.012, reach: 1.08, kneeH: 0.098 },
    { zHip: 0.028, zSweep: 0.034, reach: 1.04, kneeH: 0.094 },
    { zHip: 0.056, zSweep: 0.082, reach: 0.88, kneeH: 0.084 },
  ];

  for (const side of [-1, 1]) {
    for (let l = 0; l < legSpecs.length; l += 1) {
      const ls = legSpecs[l];
      const hipX = side * 0.118;
      const hipY = 0.056;
      const hipZ = ls.zHip;

      const kneeX = side * (0.202 * ls.reach);
      const kneeY = ls.kneeH;
      const kneeZ = ls.zHip + ls.zSweep * 0.55;

      const footX = side * (0.252 * ls.reach);
      const footY = 0.002;
      const footZ = ls.zHip + ls.zSweep;

      parts.push({
        geo: femurUnit,
        matrix: makeSegmentMatrix(hipX, hipY, hipZ, kneeX, kneeY, kneeZ),
        colorRgb: 0xc24b25,
      });
      parts.push({
        geo: kneeJoint,
        matrix: new THREE.Matrix4().makeTranslation(kneeX, kneeY, kneeZ),
        colorRgb: 0xd15c31,
      });
      parts.push({
        geo: tibiaUnit,
        matrix: makeSegmentMatrix(kneeX, kneeY, kneeZ, footX, footY, footZ),
        colorRgb: 0xe29f6e,
      });
    }
  }

  const crabGeo = mergeSimpleGeometries(parts);
  for (const pt of parts) pt.geo.dispose();
  return crabGeo;
}

function buildChickenGeometry() {
  const parts = [];
  const tmpCol = new THREE.Color();

  // 1. Plump sculpted Polynesian Junglefowl (Moa) body with rich chestnut-to-umber shading
  const body = new THREE.SphereGeometry(0.155, 11, 8);
  const bPos = body.attributes.position;
  const bCol = new Float32Array(bPos.count * 3);
  for (let i = 0; i < bPos.count; i += 1) {
    let x = bPos.getX(i);
    let y = bPos.getY(i);
    let z = bPos.getZ(i);
    // Full rounded breast in front (-Z), tapered slightly upward toward tail rump (+Z)
    const rear = clamp(z / 0.155, 0, 1);
    const front = clamp(-z / 0.155, 0, 1);
    x *= 0.78 - rear * 0.22;
    y *= 0.86 - rear * 0.18 + front * 0.08;
    z *= 1.32;
    y += rear * 0.035;
    bPos.setXYZ(i, x, y, z);

    tmpCol.setHex(
      y < -0.04 ? 0x5c2a14 : front > 0.3 ? 0xb84a1e : y > 0.06 ? 0xcd6226 : 0x9c3d19
    );
    bCol[i * 3] = tmpCol.r;
    bCol[i * 3 + 1] = tmpCol.g;
    bCol[i * 3 + 2] = tmpCol.b;
  }
  body.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  body.computeVertexNormals();
  parts.push({
    geo: body,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.245, 0.01),
  });

  // 2. Layered folded wing shells on both flanks (mahogany coverts + golden wingbar + dark flight tips)
  for (const side of [-1, 1]) {
    const wing = new THREE.SphereGeometry(0.115, 8, 6);
    const wPos = wing.attributes.position;
    const wCol = new Float32Array(wPos.count * 3);
    for (let i = 0; i < wPos.count; i += 1) {
      let x = wPos.getX(i) * 0.34;
      let y = wPos.getY(i) * 0.68;
      let z = wPos.getZ(i) * 1.36;
      const rearT = (z + 0.156) / 0.312;
      y -= rearT * 0.025;
      wPos.setXYZ(i, x, y, z);
      tmpCol.setHex(
        rearT > 0.74 ? 0x22272c : rearT > 0.45 && y > -0.01 ? 0xd99232 : 0x8f3315
      );
      wCol[i * 3] = tmpCol.r;
      wCol[i * 3 + 1] = tmpCol.g;
      wCol[i * 3 + 2] = tmpCol.b;
    }
    wing.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
    wing.computeVertexNormals();
    parts.push({
      geo: wing,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.102, 0.255, 0.02),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, side * -0.12, side * 0.12, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
    });
  }

  // 3. Arched golden hackle neck ruff + sculpted head + sharp beak + scalloped crimson comb + wattles + eyes
  const hackle = new THREE.ConeGeometry(0.095, 0.16, 8);
  parts.push({
    geo: hackle,
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.335, -0.125),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0, 0)),
      new THREE.Vector3(0.92, 1.0, 1.05)
    ),
    colorRgb: 0xe39e32,
  });

  const neckUpper = new THREE.CylinderGeometry(0.044, 0.068, 0.11, 7);
  parts.push({
    geo: neckUpper,
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.39, -0.155),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    ),
    colorRgb: 0xdc8c2c,
  });

  const head = new THREE.SphereGeometry(0.062, 8, 6);
  head.scale(0.86, 0.94, 1.14);
  parts.push({
    geo: head,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.445, -0.175),
    colorRgb: 0xd47d28,
  });

  // Curved sharp beak (upper + lower mandible)
  const beakUpper = new THREE.ConeGeometry(0.022, 0.082, 5);
  beakUpper.rotateX(-Math.PI * 0.5 + 0.18);
  parts.push({
    geo: beakUpper,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.438, -0.258),
    colorRgb: 0xe5b84b,
  });
  const beakLower = new THREE.ConeGeometry(0.015, 0.058, 5);
  beakLower.rotateX(-Math.PI * 0.5 - 0.12);
  parts.push({
    geo: beakLower,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.422, -0.245),
    colorRgb: 0xc99c38,
  });

  // Scalloped 4-lobe scarlet rooster comb along crown
  const combLobe = new THREE.SphereGeometry(0.023, 6, 5);
  combLobe.scale(0.45, 1.25, 0.85);
  [
    [0, 0.495, -0.205, 0.85],
    [0, 0.508, -0.184, 1.05],
    [0, 0.506, -0.160, 1.0],
    [0, 0.492, -0.138, 0.82],
  ].forEach(([cx, cy, cz, sc]) => {
    parts.push({
      geo: combLobe,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(cx, cy, cz),
        new THREE.Quaternion(),
        new THREE.Vector3(sc, sc, sc)
      ),
      colorRgb: 0xd42620,
    });
  });

  // Twin hanging crimson wattles + glossy dark eyes + small white ear patches
  const wattle = new THREE.SphereGeometry(0.018, 5, 4);
  wattle.scale(0.65, 1.38, 0.8);
  const eye = new THREE.SphereGeometry(0.012, 5, 4);
  const earPatch = new THREE.SphereGeometry(0.014, 5, 4);
  earPatch.scale(0.45, 0.85, 0.85);
  for (const side of [-1, 1]) {
    parts.push({
      geo: wattle,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.016, 0.398, -0.214),
      colorRgb: 0xc9221d,
    });
    parts.push({
      geo: eye,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.046, 0.454, -0.202),
      colorRgb: 0x111214,
    });
    parts.push({
      geo: earPatch,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.052, 0.435, -0.162),
      colorRgb: 0xf2ece0,
    });
  }

  // 4. Sweeping Iridescent Green-Black Sickle Tail Plumes (fan of 5 curved plumes!)
  const makePlume = (len, width, arch) => {
    const g = new THREE.BoxGeometry(width, len, 0.016, 1, 5, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const lx = p.getX(i);
      const ly = p.getY(i); // -len/2 .. +len/2
      const lz = p.getZ(i);
      const t = (ly + len * 0.5) / len; // 0 = base, 1 = tip
      const taper = Math.sin(Math.min(1.0, t * 1.15) * Math.PI * 0.85) * (1.0 - t * 0.55) + 0.15;
      const py = t * len * 0.82 - t * t * arch * 0.42;
      const pz = t * len * 0.46 + t * t * arch;
      p.setXYZ(i, lx * taper, py, lz + pz);
    }
    g.computeVertexNormals();
    return g;
  };
  const tailSpecs = [
    { x: 0.0, yaw: 0.0, roll: 0.0, len: 0.31, w: 0.052, arch: 0.16, col: 0x15352e },
    { x: -0.022, yaw: -0.22, roll: 0.16, len: 0.27, w: 0.046, arch: 0.12, col: 0x1b3f36 },
    { x: 0.022, yaw: 0.22, roll: -0.16, len: 0.27, w: 0.046, arch: 0.12, col: 0x1b3f36 },
    { x: -0.04, yaw: -0.4, roll: 0.28, len: 0.20, w: 0.042, arch: 0.07, col: 0x26382f },
    { x: 0.04, yaw: 0.4, roll: -0.28, len: 0.20, w: 0.042, arch: 0.07, col: 0x26382f },
  ];
  for (const ts of tailSpecs) {
    const pg = makePlume(ts.len, ts.w, ts.arch);
    parts.push({
      geo: pg,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(ts.x, 0.285, 0.165),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ts.yaw, ts.roll, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: ts.col,
    });
  }

  // 5. Feathered drumsticks + yellow tarsus shanks + 3-toe splayed feet on y = 0
  const thigh = new THREE.ConeGeometry(0.048, 0.095, 6);
  thigh.rotateX(Math.PI);
  const shank = new THREE.CylinderGeometry(0.011, 0.013, 0.145, 5);
  const toe = new THREE.CylinderGeometry(0.006, 0.0085, 0.068, 4);
  toe.rotateX(Math.PI * 0.5);
  for (const side of [-1, 1]) {
    parts.push({
      geo: thigh,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.052, 0.155, 0.01),
      colorRgb: 0x873a19,
    });
    parts.push({
      geo: shank,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.052, 0.074, 0.012),
      colorRgb: 0xd9a841,
    });
    // 3 forward toes + 1 rear spur resting flat on y = 0.008
    for (const [ang, zOff, scZ] of [
      [-0.42, -0.028, 0.88],
      [0.0, -0.034, 1.05],
      [0.42, -0.028, 0.88],
      [0.0, 0.024, 0.52],
    ]) {
      parts.push({
        geo: toe,
        matrix: new THREE.Matrix4().compose(
          new THREE.Vector3(side * 0.052 + Math.sin(ang) * 0.025, 0.008, 0.012 + zOff),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang, 0)),
          new THREE.Vector3(1, 1, scZ)
        ),
        colorRgb: 0xc99636,
      });
    }
  }

  const chickenGeo = mergeSimpleGeometries(parts);
  for (const pt of parts) pt.geo.dispose();
  return chickenGeo;
}

function buildPigGeometry() {
  const parts = [];
  const tmpCol = new THREE.Color();

  // 1. Sculpted barrel torso with dark charcoal-bristle dorsal saddle & dusty-taupe belly/flanks
  const body = new THREE.SphereGeometry(0.285, 13, 9);
  const bPos = body.attributes.position;
  const bCol = new Float32Array(bPos.count * 3);
  for (let i = 0; i < bPos.count; i += 1) {
    let x = bPos.getX(i);
    let y = bPos.getY(i);
    let z = bPos.getZ(i);
    const front = clamp(-z / 0.285, 0, 1);
    const rear = clamp(z / 0.285, 0, 1);
    // Broad sturdy shoulders, rounded mid-belly, compact curved haunches
    x *= 0.84 + front * 0.06 - rear * 0.04;
    y *= 0.82 + (1.0 - Math.abs(z / 0.285)) * 0.07;
    z *= 1.44;
    if (y > 0.14 && Math.abs(x) < 0.06) {
      y += 0.018 * (1.0 - Math.abs(x) / 0.06); // subtle bristled spine ridge
    }
    bPos.setXYZ(i, x, y, z);

    tmpCol.setHex(
      y > 0.12 && Math.abs(x) < 0.09
        ? 0x2d2521 // dark dorsal bristles
        : y < -0.10
          ? 0x745d52 // warm dusty-taupe belly
          : Math.abs(z) < 0.18 && y < 0.05
            ? 0x614e45 // warm earthy saddle flank
            : 0x4b3d36 // Polynesian warm charcoal-brown hide
    );
    bCol[i * 3] = tmpCol.r;
    bCol[i * 3 + 1] = tmpCol.g;
    bCol[i * 3 + 2] = tmpCol.b;
  }
  body.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  body.computeVertexNormals();
  parts.push({
    geo: body,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.365, 0.02),
  });

  // 2. Thick muscular neck & sculpted porcine head + jowls
  const neck = new THREE.CylinderGeometry(0.145, 0.185, 0.18, 8);
  neck.rotateX(Math.PI * 0.5);
  neck.scale(0.95, 0.92, 1.0);
  parts.push({
    geo: neck,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.385, -0.30),
    colorRgb: 0x3b312c,
  });

  const head = new THREE.SphereGeometry(0.165, 10, 8);
  const hPos = head.attributes.position;
  const hCol = new Float32Array(hPos.count * 3);
  for (let i = 0; i < hPos.count; i += 1) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);
    const front = clamp(-z / 0.165, 0, 1);
    x *= 0.88 - front * 0.30; // tapers forward toward snout bridge
    y *= 0.86 - front * 0.22;
    z *= 1.18;
    // Slight upturned snout-bridge curve
    if (front > 0.35 && y > 0) y -= (front - 0.35) * 0.045;
    hPos.setXYZ(i, x, y, z);
    tmpCol.setHex(y < -0.04 ? 0x69544a : front > 0.55 ? 0x5a4840 : 0x4d3e37);
    hCol[i * 3] = tmpCol.r;
    hCol[i * 3 + 1] = tmpCol.g;
    hCol[i * 3 + 2] = tmpCol.b;
  }
  head.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
  head.computeVertexNormals();
  parts.push({
    geo: head,
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.375, -0.415),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    ),
  });

  // 3. Snout bridge + flat dusty-rose snout disc + twin dark nostrils
  const snoutBridge = new THREE.CylinderGeometry(0.056, 0.082, 0.125, 8);
  snoutBridge.rotateX(Math.PI * 0.5);
  snoutBridge.scale(1.12, 0.88, 1.0);
  parts.push({
    geo: snoutBridge,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.338, -0.56),
    colorRgb: 0x614b43,
  });

  const snoutDisc = new THREE.CylinderGeometry(0.058, 0.056, 0.026, 9);
  snoutDisc.rotateX(Math.PI * 0.5);
  snoutDisc.scale(1.18, 0.86, 1.0);
  parts.push({
    geo: snoutDisc,
    matrix: new THREE.Matrix4().makeTranslation(0, 0.336, -0.625),
    colorRgb: 0x94685c,
  });

  const nostril = new THREE.SphereGeometry(0.013, 5, 4);
  nostril.scale(0.85, 1.15, 0.6);
  for (const side of [-1, 1]) {
    parts.push({
      geo: nostril,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.026, 0.340, -0.638),
      colorRgb: 0x261917,
    });
  }

  // 4. Sculpted forward-tilted pointed ears (dark outer + dusty-pink inner) + glossy dark eyes
  const earOuter = new THREE.ConeGeometry(0.055, 0.135, 5);
  earOuter.scale(1.0, 1.0, 0.38);
  const earInner = new THREE.ConeGeometry(0.038, 0.095, 4);
  earInner.scale(1.0, 1.0, 0.32);
  const eye = new THREE.SphereGeometry(0.017, 6, 5);
  for (const side of [-1, 1]) {
    parts.push({
      geo: earOuter,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.105, 0.492, -0.378),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, side * -0.32, side * -0.48, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0x352b26,
    });
    parts.push({
      geo: earInner,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.106, 0.486, -0.392),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, side * -0.32, side * -0.48, 'YXZ')),
        new THREE.Vector3(1, 1, 1)
      ),
      colorRgb: 0x855e53,
    });
    parts.push({
      geo: eye,
      matrix: new THREE.Matrix4().makeTranslation(side * 0.104, 0.415, -0.482),
      colorRgb: 0x111214,
    });
  }

  // 5. Cute curled corkscrew pig tail (+Z)
  const tailSeg = new THREE.TorusGeometry(0.036, 0.011, 5, 9, Math.PI * 1.55);
  parts.push({
    geo: tailSeg,
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.435, 0.425),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, Math.PI * 0.42, 0.2, 'YXZ')),
      new THREE.Vector3(1, 1, 1)
    ),
    colorRgb: 0x4b3d36,
  });

  // 6. Four muscular upper legs + tapered lower shanks + dark cloven hooves on y = 0
  const upperLeg = new THREE.CylinderGeometry(0.068, 0.048, 0.16, 7);
  const lowerLeg = new THREE.CylinderGeometry(0.042, 0.033, 0.14, 6);
  const hoof = new THREE.CylinderGeometry(0.034, 0.038, 0.048, 6);
  for (const [lx, lz] of [
    [-0.135, -0.195],
    [0.135, -0.195],
    [-0.135, 0.215],
    [0.135, 0.215],
  ]) {
    parts.push({
      geo: upperLeg,
      matrix: new THREE.Matrix4().makeTranslation(lx, 0.225, lz),
      colorRgb: 0x3b312b,
    });
    parts.push({
      geo: lowerLeg,
      matrix: new THREE.Matrix4().makeTranslation(lx, 0.105, lz),
      colorRgb: 0x322925,
    });
    parts.push({
      geo: hoof,
      matrix: new THREE.Matrix4().makeTranslation(lx, 0.024, lz - 0.004),
      colorRgb: 0x191513,
    });
  }

  const pigGeo = mergeSimpleGeometries(parts);
  for (const pt of parts) pt.geo.dispose();
  return pigGeo;
}

let sharedGeos = null;

function createArchedBladeGeo(width, length, droop, segsY = 4) {
  const g = new THREE.PlaneGeometry(width, length, 2, segsY);
  g.translate(0, length * 0.5, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp(y / length, 0.0, 1.0);
    // Taper to pointed leaf tip, V-fold cross section, graceful outward arch
    const widthCurve = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92 + 0.12);
    const nx = x * Math.max(0.06, widthCurve);
    const archZ = t * t * droop;
    const vFoldY = Math.abs(nx) * 0.22;
    const ny = y * (1.0 - 0.14 * t * t) - vFoldY;
    pos.setXYZ(i, nx, Math.max(0.0, ny), archZ);
  }
  g.computeVertexNormals();
  return g;
}

function getSharedLifeGeometries() {
  if (sharedGeos) return sharedGeos;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);

  // 1. Sword-Fern Rosette (8 arching pinnate-profile fronds)
  const fernFrond = createArchedBladeGeo(0.28, 1.05, 0.56, 4);
  const fernParts = [];
  for (let i = 0; i < 8; i += 1) {
    const yaw = (i / 8) * Math.PI * 2.0 + (i % 2) * 0.18;
    const tilt = i % 2 === 0 ? 0.55 : 0.34;
    const sc = i % 2 === 0 ? 1.0 : 0.78;
    e.set(tilt, yaw, 0, 'YXZ');
    q.setFromEuler(e);
    p.set(0, 0.02, 0);
    s.set(sc, sc, sc);
    const mat = new THREE.Matrix4().compose(p, q, s);
    fernParts.push({ geo: fernFrond, matrix: mat });
  }
  const fernGeo = mergeSimpleGeometries(fernParts);
  fernFrond.dispose();

  // 2. Tropical Grass / Coastal Tussock Clump (7 flared blades)
  const grassBlade = createArchedBladeGeo(0.11, 0.68, 0.34, 3);
  const grassParts = [];
  for (let i = 0; i < 7; i += 1) {
    const yaw = (i / 7) * Math.PI * 2.0 + (i % 3) * 0.21;
    const tilt = 0.22 + (i % 3) * 0.16;
    const sc = 0.78 + (i % 3) * 0.16;
    e.set(tilt, yaw, 0, 'YXZ');
    q.setFromEuler(e);
    p.set(Math.cos(yaw) * 0.07, 0.0, Math.sin(yaw) * 0.07);
    s.set(sc, sc, sc);
    grassParts.push({ geo: grassBlade, matrix: new THREE.Matrix4().compose(p, q, s) });
  }
  const grassGeo = mergeSimpleGeometries(grassParts);
  grassBlade.dispose();

  // 3. Banana / Taro Broadleaf Paddle Cluster (5 broad arching leaves + short stalks)
  const bananaLeaf = createArchedBladeGeo(0.56, 1.85, 0.88, 4);
  const bananaParts = [];
  for (let i = 0; i < 5; i += 1) {
    const yaw = (i / 5) * Math.PI * 2.0 + 0.2;
    const tilt = 0.28 + (i % 2) * 0.2;
    const sc = 0.84 + (i % 3) * 0.12;
    e.set(tilt, yaw, 0, 'YXZ');
    q.setFromEuler(e);
    p.set(Math.cos(yaw) * 0.06, 0.04, Math.sin(yaw) * 0.06);
    s.set(sc, sc, sc);
    bananaParts.push({ geo: bananaLeaf, matrix: new THREE.Matrix4().compose(p, q, s) });
  }
  const bananaGeo = mergeSimpleGeometries(bananaParts);
  bananaLeaf.dispose();

  // 4. Hibiscus / Tiare Flowering Shrub (3-lobe leafy bush + 6 blossom clusters)
  const bushLobe = new THREE.IcosahedronGeometry(0.54, 1);
  const bPos = bushLobe.attributes.position;
  for (let i = 0; i < bPos.count; i += 1) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const d = 0.88 + 0.2 * Math.sin(x * 5.1 + z * 3.7) * Math.cos(y * 4.3);
    bPos.setXYZ(i, x * d, y * d * 0.78, z * d);
  }
  bushLobe.computeVertexNormals();
  const shrubParts = [
    [0.0, 0.42, 0.0, 1.05],
    [0.4, 0.32, 0.22, 0.74],
    [-0.36, 0.34, -0.24, 0.78],
  ].map(([lx, ly, lz, lsc]) => {
    m.compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion(),
      new THREE.Vector3(lsc, lsc, lsc)
    );
    return { geo: bushLobe, matrix: m.clone() };
  });
  const shrubGeo = mergeSimpleGeometries(shrubParts);
  bushLobe.dispose();

  const blossomSingle = new THREE.DodecahedronGeometry(0.11, 0);
  const blossomParts = [
    [0.24, 0.76, 0.28],
    [-0.32, 0.68, 0.18],
    [0.44, 0.56, -0.14],
    [-0.14, 0.82, -0.28],
    [0.06, 0.64, 0.46],
    [-0.46, 0.52, -0.24],
  ].map(([bx, by, bz]) => {
    m.compose(
      new THREE.Vector3(bx, by, bz),
      new THREE.Quaternion(),
      new THREE.Vector3(1.1, 0.65, 1.1)
    );
    return { geo: blossomSingle, matrix: m.clone() };
  });
  const blossomGeo = mergeSimpleGeometries(blossomParts);
  blossomSingle.dispose();

  // 5. Walk-Only Village Expansion Shared Prop Geometries
  const matGeo = new THREE.BoxGeometry(2.35, 0.035, 1.65);
  matGeo.translate(0, 0.02, 0);

  // Fish-drying / net timber rack (2 A-frame end posts + crossbar + hanging fish/net strip)
  const rackPost = new THREE.CylinderGeometry(0.055, 0.07, 1.78, 6);
  const rackBar = new THREE.CylinderGeometry(0.045, 0.045, 2.45, 6);
  rackBar.rotateZ(Math.PI * 0.5);
  const rackParts = [
    { geo: rackPost, matrix: new THREE.Matrix4().makeTranslation(-1.05, 0.86, 0) },
    { geo: rackPost, matrix: new THREE.Matrix4().makeTranslation(1.05, 0.86, 0) },
    { geo: rackBar, matrix: new THREE.Matrix4().makeTranslation(0, 1.56, 0) },
    { geo: rackBar, matrix: new THREE.Matrix4().makeTranslation(0, 0.96, 0) },
  ];
  const dryingRackGeo = mergeSimpleGeometries(rackParts);
  rackPost.dispose();
  rackBar.dispose();

  // Stone Umu cooking fire-pit ring (10 basalt cobblestones)
  const stoneUnit = new THREE.DodecahedronGeometry(0.24, 0);
  const umuParts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2.0;
    const rad = 0.72 + (i % 2) * 0.05;
    e.set(0.2, a, 0.15, 'YXZ');
    q.setFromEuler(e);
    p.set(Math.cos(a) * rad, 0.14, Math.sin(a) * rad);
    s.set(1.15, 0.72, 0.95);
    umuParts.push({ geo: stoneUnit, matrix: new THREE.Matrix4().compose(p, q, s) });
  }
  const umuRingGeo = mergeSimpleGeometries(umuParts);
  stoneUnit.dispose();

  // 6. GPU-Flapping Sculpted Seabird Prototype (wings extend along +-X; facing -Z)
  // Wing vertices have |x| > 0.16 so vertex shader cleanly bends wings while keeping body rigid!
  const birdGeoBySpecies = {};
  const speciesPalettes = {
    white_tern: { body: 0xf6f9fc, wingTip: 0xe4eef7, beak: 0x24313f, belly: 0xedf4fa },
    brown_booby: { body: 0x4c3726, wingTip: 0x2f2116, beak: 0xc9b458, belly: 0xf3f5f7 },
    red_kura: { body: 0xcf2b22, wingTip: 0x991914, beak: 0xe8b63a, belly: 0xe64632 },
    sooty_tern: { body: 0x1d232b, wingTip: 0x12161c, beak: 0x1a1c20, belly: 0xf4f7fb },
  };
  for (const [spKey, pal] of Object.entries(speciesPalettes)) {
    const parts = [];
    // Streamlined fuselage body along Z
    const body = new THREE.SphereGeometry(0.14, 8, 6);
    body.scale(0.82, 0.68, 2.35);
    parts.push({ geo: body, matrix: new THREE.Matrix4(), colorRgb: pal.body });

    // Pale chest/belly keel
    const belly = new THREE.SphereGeometry(0.11, 7, 5);
    belly.scale(0.84, 0.55, 1.85);
    parts.push({
      geo: belly,
      matrix: new THREE.Matrix4().makeTranslation(0, -0.045, -0.02),
      colorRgb: pal.belly,
    });

    // Tapered beak (-Z)
    const beak = new THREE.ConeGeometry(0.032, 0.22, 5);
    beak.rotateX(-Math.PI * 0.5);
    parts.push({
      geo: beak,
      matrix: new THREE.Matrix4().makeTranslation(0, 0.015, -0.38),
      colorRgb: pal.beak,
    });

    // Forked tail (+Z)
    const tail = new THREE.ConeGeometry(0.14, 0.34, 4);
    tail.scale(1.2, 0.18, 1.0);
    tail.rotateX(Math.PI * 0.5);
    parts.push({
      geo: tail,
      matrix: new THREE.Matrix4().makeTranslation(0, 0.01, 0.38),
      colorRgb: pal.body,
    });

    // Swept inner + outer wings along +-X (multi-segment plane for smooth GPU arc!)
    for (const side of [-1, 1]) {
      const wing = new THREE.BoxGeometry(0.76, 0.024, 0.24, 4, 1, 1);
      const wPos = wing.attributes.position;
      for (let i = 0; i < wPos.count; i += 1) {
        const lx = wPos.getX(i); // -0.38 .. +0.38
        const ly = wPos.getY(i);
        const lz = wPos.getZ(i);
        const spanT = (lx + 0.38) / 0.76; // 0 = shoulder, 1 = wingtip
        const wx = side * (0.09 + spanT * 0.78);
        const sweepZ = spanT * 0.16 + spanT * spanT * 0.08;
        const chordScale = 1.0 - spanT * 0.62;
        const dihedralY = Math.sin(spanT * Math.PI * 0.85) * 0.05;
        wPos.setXYZ(i, wx, ly * (1.0 - 0.5 * spanT) + dihedralY, lz * chordScale + sweepZ);
      }
      wing.computeVertexNormals();
      parts.push({ geo: wing, matrix: new THREE.Matrix4(), colorRgb: pal.wingTip });
    }

    birdGeoBySpecies[spKey] = mergeSimpleGeometries(parts);
    for (const pt of parts) pt.geo.dispose();
  }

  // 7. Shallow Lagoon Tropical Reef Fish Prototype (facing -Z, tail at +Z)
  const fishBody = new THREE.SphereGeometry(0.11, 8, 6);
  fishBody.scale(0.38, 0.85, 2.1);
  const fishTail = new THREE.ConeGeometry(0.095, 0.16, 4);
  fishTail.scale(0.22, 1.2, 1.0);
  fishTail.rotateX(-Math.PI * 0.5);
  const fishDorsal = new THREE.ConeGeometry(0.05, 0.14, 4);
  fishDorsal.scale(0.25, 1.0, 1.6);
  const fishGeo = mergeSimpleGeometries([
    { geo: fishBody, matrix: new THREE.Matrix4(), colorRgb: 0xffffff },
    { geo: fishTail, matrix: new THREE.Matrix4().makeTranslation(0, 0, 0.24), colorRgb: 0xffe478 },
    { geo: fishDorsal, matrix: new THREE.Matrix4().makeTranslation(0, 0.09, 0.02), colorRgb: 0xfff0aa },
  ]);
  fishBody.dispose();
  fishTail.dispose();
  fishDorsal.dispose();

  // 8. Gliding Green Sea Turtle (Honu) Prototype (scuted heart-carapace, hydrofoil flippers, facing -Z)
  const turtleGeo = buildSeaTurtleGeometry();

  // 9. Scurrying Beach Crab Prototype (domed carapace, stalked eyes, open pincers, 8 bent legs)
  const crabGeo = buildBeachCrabGeometry();

  // 10. Sculpted 4-Wing Tropical Butterfly Prototype (forewings, scalloped hindwings,
  //     thorax/abdomen/head & clubbed antennae, facing -Z)
  const bfGeo = buildButterflyGeometry();

  // 11. Village Polynesian Junglefowl Chicken (Moa) Prototype (hackle ruff, comb, sickle tail, feet)
  const chickenGeo = buildChickenGeometry();

  // 12. Polynesian Village Pig (Pua'a) Prototype (barrel torso, snout disc, ears, curly tail, hooves)
  const pigGeo = buildPigGeometry();

  // Regional hut part prototypes (cached once!)
  const hutStyles = {};
  for (const style of ['society', 'atoll', 'marquesan', 'hawaiian']) {
    const isMarq = style === 'marquesan';
    const isHaw = style === 'hawaiian';
    const isAtoll = style === 'atoll';
    const plinthH = isMarq ? 0.92 : isHaw ? 0.42 : 0.34;
    const wallH = isHaw ? 0.78 : isAtoll ? 1.18 : 1.35;
    const roofH = isMarq ? 2.45 : isHaw ? 2.38 : 1.85;

    const plinthGeo = new THREE.BoxGeometry(3.35, plinthH + 1.1, 4.25);
    plinthGeo.translate(0, plinthH * 0.5 - 0.55, 0);

    const wallGeo = new THREE.BoxGeometry(2.48, wallH, 3.22);
    wallGeo.translate(0, plinthH + wallH * 0.5, 0);

    const postSingle = new THREE.CylinderGeometry(0.068, 0.082, wallH + 0.22, 6);
    const postItems = [
      [-1.34, -1.72],
      [1.34, -1.72],
      [-1.34, 0.0],
      [1.34, 0.0],
      [-1.34, 1.72],
      [1.34, 1.72],
    ].map(([px, pz]) => ({
      geo: postSingle,
      matrix: new THREE.Matrix4().makeTranslation(px, plinthH + (wallH + 0.22) * 0.5, pz),
    }));
    const postsGeo = mergeSimpleGeometries(postItems);
    postSingle.dispose();

    const roofCone = new THREE.ConeGeometry(2.62, roofH, 4);
    roofCone.rotateY(Math.PI * 0.25);
    roofCone.scale(0.95, 1.0, 1.24);
    roofCone.translate(0, plinthH + wallH + roofH * 0.46, 0);

    const ridge = new THREE.BoxGeometry(0.18, 0.18, 3.4);
    ridge.translate(0, plinthH + wallH + roofH * 0.92, 0);
    const roofGeo = mergeSimpleGeometries([
      { geo: roofCone, matrix: new THREE.Matrix4() },
      { geo: ridge, matrix: new THREE.Matrix4() },
    ]);
    roofCone.dispose();
    ridge.dispose();

    hutStyles[style] = { plinthGeo, postsGeo, wallGeo, roofGeo };
  }

  sharedGeos = {
    fernGeo,
    grassGeo,
    bananaGeo,
    shrubGeo,
    blossomGeo,
    matGeo,
    dryingRackGeo,
    umuRingGeo,
    birdGeoBySpecies,
    fishGeo,
    turtleGeo,
    crabGeo,
    bfGeo,
    chickenGeo,
    pigGeo,
    hutStyles,
  };
  return sharedGeos;
}

// ---------------------------------------------------------------------------
// GPU Vertex-Shader Wildlife Materials (Flap / Swim / Flutter / Bob)
// ---------------------------------------------------------------------------

function createGpuAnimatedWildlifeMaterial({
  mode, // 'bird' | 'fish' | 'turtle' | 'butterfly' | 'bob'
  timeUniform,
  roughness = 0.72,
  side = THREE.FrontSide,
}) {
  const isButterfly = mode === 'butterfly';
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: isButterfly ? getButterflyWingTexture() : null,
    roughness: isButterfly ? 0.42 : roughness,
    metalness: isButterfly ? 0.12 : 0.04,
    side,
  });
  mat.customProgramCacheKey = () =>
    isButterfly ? 'kavenga_wildlife_butterfly_v2' : `kavenga_wildlife_${mode}_v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWildTime = timeUniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      /* glsl */ `
        #include <common>
        uniform float uWildTime;
        attribute vec3 aAnim;
        ${
          isButterfly
            ? /* glsl */ `
        vec3 kavengaButterflyFlapState(vec3 pos, vec2 vUv, vec3 anim) {
          float phase = anim.x;
          float freq = anim.y;
          float amp = anim.z;
          float wingU = clamp((vUv.x - 0.06) / 0.90, 0.0, 1.0);
          // Organic intermittent flutter-and-glide cadence (~70% rapid strokes, ~30% open V-glide)
          float glideWave = sin(uWildTime * 1.35 + phase * 1.9);
          float flutterMix = smoothstep(-0.46, 0.20, glideWave);
          // Spanwise & hindwing phase lag for supple gossamer wing flex
          float wingLag = wingU * 0.52 + max(0.0, pos.z) * 3.0;
          float beat = sin(uWildTime * freq + phase - wingLag);
          float activeAngle = 0.24 + beat * 0.94 * amp;
          float glideAngle = 0.42 + sin(uWildTime * 2.1 + phase) * 0.08;
          float flapAngle = mix(glideAngle, activeAngle, flutterMix);
          return vec3(flapAngle, flutterMix, wingU);
        }
        `
            : ''
        }
        `
    );

    if (isButterfly) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #include <beginnormal_vertex>
        {
          float isWingN = step(0.04, uv.x);
          if (isWingN > 0.5) {
            float sideSignN = position.x < 0.0 ? -1.0 : 1.0;
            vec3 bfStN = kavengaButterflyFlapState(position, uv, aAnim);
            float cN = cos(bfStN.x);
            float sN = sin(bfStN.x);
            float nx = objectNormal.x;
            float ny = objectNormal.y;
            objectNormal.x = nx * cN - sideSignN * ny * sN;
            objectNormal.y = sideSignN * nx * sN + ny * cN;
          }
        }
        `
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
        #if defined( USE_COLOR_ALPHA )
          float bfTintMask = diffuseColor.a;
          diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, bfTintMask);
          diffuseColor.a = 1.0;
        #elif defined( USE_COLOR )
          float bfTintMask = diffuseColor.a;
          diffuseColor.rgb *= mix(vec3(1.0), vColor, bfTintMask);
          diffuseColor.a = 1.0;
        #endif
        `
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
        #include <begin_vertex>
        {
          float phase = aAnim.x;
          float freq = aAnim.y;
          float amp = aAnim.z;
          ${
            mode === 'bird'
              ? /* glsl */ `
          float wingSpan = max(0.0, abs(position.x) - 0.14);
          if (wingSpan > 0.001 && amp > 0.001) {
            float beat = sin(uWildTime * freq + phase);
            float bend = beat * amp * wingSpan * 0.92;
            transformed.y += bend;
            transformed.x -= sign(position.x) * abs(bend) * 0.22;
          }
          `
              : mode === 'fish'
                ? /* glsl */ `
          float tailMask = clamp((position.z + 0.12) / 0.42, 0.0, 1.0);
          transformed.x += sin(uWildTime * freq + phase - position.z * 9.5) * amp * tailMask * tailMask;
          `
                : mode === 'turtle'
                  ? /* glsl */ `
          float flipSpan = max(0.0, abs(position.x) - 0.24);
          if (flipSpan > 0.001) {
            float stroke = sin(uWildTime * freq + phase);
            transformed.y += stroke * amp * flipSpan;
            transformed.z += cos(uWildTime * freq + phase) * amp * flipSpan * 0.45;
          }
          `
                  : mode === 'butterfly'
                    ? /* glsl */ `
          float isWing = step(0.04, uv.x);
          vec3 bfSt = kavengaButterflyFlapState(position, uv, aAnim);
          float flapAngle = bfSt.x;
          float flutterMix = bfSt.y;
          float wingU = bfSt.z;
          if (isWing > 0.5) {
            float sideSign = position.x < 0.0 ? -1.0 : 1.0;
            float hingeX = 0.011;
            float spanX = max(0.0, abs(position.x) - hingeX);
            float cF = cos(flapAngle);
            float sF = sin(flapAngle);
            float localY = transformed.y;
            transformed.x = sideSign * (hingeX + spanX * cF - localY * sF);
            transformed.y = spanX * sF + localY * cF;
            transformed.z += sin(uWildTime * freq + phase - wingU * 0.52 + 1.2) * 0.0075 * wingU * flutterMix;
          } else {
            // Subtle aerodynamic body counter-bob opposite each wing downstroke
            float bodyBeat = sin(uWildTime * freq + phase);
            transformed.y -= bodyBeat * 0.013 * amp * flutterMix;
          }
          `
                    : /* glsl */ `
          // Gentle head-peck / foraging bob on ground animals
          float headMask = clamp((-position.z - 0.06) / 0.35, 0.0, 1.0);
          float peck = max(0.0, sin(uWildTime * freq + phase));
          transformed.y -= peck * peck * amp * headMask;
          `
          }
        }
        `
    );
  };
  return mat;
}

// ---------------------------------------------------------------------------
// Island Regional Style & Biome Classifier
// ---------------------------------------------------------------------------

function resolveIslandBiomeProfile(islandId, islDef) {
  const isAtoll = islDef?.archetype === 'coral_atoll';
  const isRapaNui = islandId === 'rapa_nui';
  const basin = islDef?.basinId || 'act1_raiatea';
  let hutStyle = 'society';
  if (isAtoll) hutStyle = 'atoll';
  else if (basin === 'act2_nuku_hiva') hutStyle = 'marquesan';
  else if (basin === 'act3_mist_isles') hutStyle = 'hawaiian';

  return {
    inhabited: Boolean(islDef?.inhabited),
    isAtoll,
    isRapaNui,
    hutStyle,
    lush: !isAtoll && !isRapaNui,
    grassColors: isRapaNui
      ? [0x9e9548, 0xb2a14c, 0x80873c, 0xc0aa58]
      : isAtoll
        ? [0x6e8c3e, 0x849e48, 0x5c7c34, 0x9ca652]
        : [0x3c7d2c, 0x4f9134, 0x2f6c25, 0x629e3b],
    fernColors: isRapaNui
      ? [0x587634, 0x68843c, 0x48662c]
      : [0x2c7829, 0x3b8c32, 0x236624, 0x4a9b38],
    blossomColors:
      hutStyle === 'hawaiian'
        ? [0xd92525, 0xf24438, 0xf5b731, 0xf7f2e8]
        : hutStyle === 'marquesan'
          ? [0xf4f0e4, 0xe84b3c, 0xf0a630, 0xeb6786]
          : [0xf7f5ed, 0xe83b5c, 0xf57438, 0xf6c942],
  };
}

// ---------------------------------------------------------------------------
// Main Builder: Builds Phases 1, 2 & 3 Walk-Only Layer for Any Island
// ---------------------------------------------------------------------------

export function buildWalkableIslandLife({
  islandId,
  islDef,
  spec,
  detailedAssembly,
  getGroundHeight,
  obstacles,
  birdPerchSpots = [],
  trailSamples = [],
}) {
  const rng = makeRng(hashString(`kavenga_life_${islandId}`));
  const geos = getSharedLifeGeometries();
  const biome = resolveIslandBiomeProfile(islandId, islDef);

  const group = new THREE.Group();
  group.name = `walkable_life_${islandId}`;
  // All geometries come from cached sharedGeos — prevent WalkableIslandScene from disposing them!
  group.userData.sharedGeometries = true;

  const wildTimeUniform = { value: 0.0 };
  const ownedMaterials = [];
  const trackOwnedMat = (mat) => {
    ownedMaterials.push(mat);
    return mat;
  };

  // --- Spatial Clearance Helper (never blocks spawns, POIs, trails, or canonical props!) ---
  const blockedCircles = [];
  const addBlocked = (x, z, r) => blockedCircles.push({ x, z, r });

  if (spec?.initialSpawn) addBlocked(spec.initialSpawn.x, spec.initialSpawn.z, 8.2);
  if (spec?.vigilExitSpawn) addBlocked(spec.vigilExitSpawn.x, spec.vigilExitSpawn.z, 7.6);
  if (spec?.mooredCanoe) addBlocked(spec.mooredCanoe.x, spec.mooredCanoe.z, 8.5);
  if (Array.isArray(spec?.pois)) {
    for (const poi of spec.pois) {
      const r =
        poi.kind === 'circle'
          ? 11.8
          : Math.max(6.8, (poi.triggerRadiusM || 3.5) + 3.0);
      addBlocked(poi.x, poi.z, r);
    }
  }
  if (Array.isArray(spec?.extraNpcs)) {
    for (const npc of spec.extraNpcs) addBlocked(npc.x, npc.z, 2.8);
  }
  if (Array.isArray(obstacles)) {
    for (const ob of obstacles) addBlocked(ob.x, ob.z, (ob.r || 1.0) + 1.2);
  }
  for (const pt of trailSamples) {
    addBlocked(pt.x, pt.z, 3.0);
  }

  // Collect canonical prop bounding boxes in WalkableIslandScene space
  const propBoxes = [];
  if (detailedAssembly?.group) {
    detailedAssembly.group.updateMatrixWorld(true);
    let terrainMesh = null;
    let maxVerts = 0;
    detailedAssembly.group.traverse((obj) => {
      if (
        obj.isMesh &&
        !obj.isInstancedMesh &&
        obj.geometry?.index &&
        obj.geometry?.getAttribute('color') &&
        !obj.userData?.isSurfEffect
      ) {
        const c = obj.geometry.getAttribute('position')?.count || 0;
        if (c > maxVerts) {
          maxVerts = c;
          terrainMesh = obj;
        }
      }
    });

    const tBox = new THREE.Box3();
    const tSize = new THREE.Vector3();
    const iMat = new THREE.Matrix4();
    const wMat = new THREE.Matrix4();
    detailedAssembly.group.traverse((obj) => {
      if (!obj.isMesh || obj === terrainMesh) return;
      if (obj.material?.depthWrite === false || obj.userData?.isSurfEffect) return;
      if (Array.isArray(obj.userData?.propBoxes)) {
        for (const b of obj.userData.propBoxes) {
          tBox.min.set(b.minX, b.minY, b.minZ);
          tBox.max.set(b.maxX, b.maxY, b.maxZ);
          tBox.applyMatrix4(obj.matrixWorld);
          propBoxes.push({
            minX: tBox.min.x,
            maxX: tBox.max.x,
            minZ: tBox.min.z,
            maxZ: tBox.max.z,
          });
        }
        return;
      }
      if (!obj.geometry?.boundingBox) obj.geometry?.computeBoundingBox();
      if (!obj.geometry?.boundingBox) return;
      if (obj.isInstancedMesh) {
        for (let i = 0; i < obj.count; i += 1) {
          obj.getMatrixAt(i, iMat);
          wMat.multiplyMatrices(obj.matrixWorld, iMat);
          tBox.copy(obj.geometry.boundingBox).applyMatrix4(wMat);
          tBox.getSize(tSize);
          if (tSize.y < 6.0 && Math.max(tSize.x, tSize.z) > 18.0) continue;
          propBoxes.push({
            minX: tBox.min.x,
            maxX: tBox.max.x,
            minZ: tBox.min.z,
            maxZ: tBox.max.z,
          });
        }
      } else {
        tBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        tBox.getSize(tSize);
        if (tSize.y < 6.0 && Math.max(tSize.x, tSize.z) > 18.0) return;
        propBoxes.push({
          minX: tBox.min.x,
          maxX: tBox.max.x,
          minZ: tBox.min.z,
          maxZ: tBox.max.z,
        });
      }
    });
  }

  const getSlope = (x, z) => {
    const hx = getGroundHeight(x + 0.9, z) - getGroundHeight(x - 0.9, z);
    const hz = getGroundHeight(x, z + 0.9) - getGroundHeight(x, z - 0.9);
    return Math.hypot(hx, hz) / 1.8;
  };

  const isClear = (x, z, radius = 1.0, checkCanonProps = true) => {
    for (let i = 0; i < blockedCircles.length; i += 1) {
      const c = blockedCircles[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const rr = c.r + radius;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    if (checkCanonProps) {
      for (let i = 0; i < propBoxes.length; i += 1) {
        const b = propBoxes[i];
        if (
          x + radius > b.minX &&
          x - radius < b.maxX &&
          z + radius > b.minZ &&
          z - radius < b.maxZ
        ) {
          return false;
        }
      }
    }
    return true;
  };

  const gridHalf = (spec?.gridHalfSpan || 136) - 10.0;
  const maxSampleR = Math.min(gridHalf, 118.0);
  const dummyMat = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyEuler = new THREE.Euler();
  const dummyScale = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  // =========================================================================
  // PHASE 2 (placed first so Phase 1 flora & Phase 3 wildlife respect new huts!)
  // Regional Walk-Only Village Expansion on all 15 Inhabited Islands
  // =========================================================================
  const villageAnchors = [];
  const placedHutCenters = [];

  if (biome.inhabited) {
    const hutPoi = spec?.pois?.find((p) => p.kind === 'hut');
    const elderPoi = spec?.pois?.find((p) => p.kind === 'elder');
    const canoePoi = spec?.pois?.find((p) => p.kind === 'canoe');
    if (hutPoi) villageAnchors.push({ x: hutPoi.x, z: hutPoi.z });
    if (elderPoi) villageAnchors.push({ x: elderPoi.x, z: elderPoi.z });
    if (villageAnchors.length === 0 && spec?.initialSpawn) {
      villageAnchors.push({ x: spec.initialSpawn.x, z: spec.initialSpawn.z });
    }

    const targetHuts = biome.isAtoll ? 4 : 5;
    const hutPlacements = [];

    for (let attempt = 0; attempt < 420 && hutPlacements.length < targetHuts; attempt += 1) {
      let hx;
      let hz;
      const anchor = villageAnchors[attempt % villageAnchors.length];
      if (attempt < 280) {
        const ang = rng() * Math.PI * 2.0;
        const dist = 8.5 + rng() * 48.0;
        hx = anchor.x + Math.cos(ang) * dist;
        hz = anchor.z + Math.sin(ang) * dist;
      } else {
        // Fallback pass: dry coastal flats anywhere around the shoreline
        const r = 12.0 + rng() * (maxSampleR - 18.0);
        const th = rng() * Math.PI * 2.0;
        hx = Math.cos(th) * r;
        hz = Math.sin(th) * r;
      }
      if (Math.hypot(hx, hz) > maxSampleR - 6.0) continue;

      const hy = getGroundHeight(hx, hz);
      if (hy < 0.65 || hy > 18.0) continue;
      if (getSlope(hx, hz) > 0.34) continue;

      // Verify all 4 footprint corners sit cleanly on ground (extended plinth skirt prevents floating)
      const c0 = getGroundHeight(hx - 1.7, hz - 2.0);
      const c1 = getGroundHeight(hx + 1.7, hz - 2.0);
      const c2 = getGroundHeight(hx - 1.7, hz + 2.0);
      const c3 = getGroundHeight(hx + 1.7, hz + 2.0);
      const minC = Math.min(c0, c1, c2, c3);
      const maxC = Math.max(c0, c1, c2, c3);
      if (minC < 0.35 || maxC - minC > 1.05) continue;

      if (!isClear(hx, hz, 3.0, true)) continue;

      // Face roughly toward the village anchor / shoreline
      const yaw =
        Math.atan2(anchor.x - hx, anchor.z - hz) + (rng() - 0.5) * 0.55;
      const sc = 0.88 + rng() * 0.22;
      hutPlacements.push({ x: hx, y: (minC + hy) * 0.5, z: hz, yaw, sc });
      placedHutCenters.push({ x: hx, y: hy, z: hz, yaw });
      addBlocked(hx, hz, 4.4);
      obstacles?.push({ x: hx, z: hz, r: 2.5 * sc });
    }

    if (hutPlacements.length > 0) {
      const styleGeos = geos.hutStyles[biome.hutStyle] || geos.hutStyles.society;
      const isMarq = biome.hutStyle === 'marquesan';
      const isHaw = biome.hutStyle === 'hawaiian';
      const isAtoll = biome.hutStyle === 'atoll';

      const plinthMat = trackOwnedMat(
        (isAtoll ? applyCoralSandMaterialTextures : applyBasaltMaterialTextures)(
          new THREE.MeshStandardMaterial({
            color: isMarq || isHaw ? 0x3b3835 : isAtoll ? 0xded6c1 : 0x8b7e6a,
            roughness: 0.92,
          }),
          { bumpScale: 0.28 }
        )
      );
      const postMat = trackOwnedMat(
        applyTimberMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.86 })
        )
      );
      const wallMat = trackOwnedMat(
        applyWovenPandanusMaterialTextures(
          new THREE.MeshStandardMaterial({
            color: isMarq ? 0x6f4a2c : isHaw ? 0x91734a : 0x9b774c,
            roughness: 0.86,
          })
        )
      );
      const roofMat = trackOwnedMat(
        applyThatchMaterialTextures(
          new THREE.MeshStandardMaterial({
            color: isHaw ? 0xb89658 : isMarq ? 0xa97e46 : 0xc69a5b,
            roughness: 0.88,
          })
        )
      );

      const nH = hutPlacements.length;
      const plinthInst = new THREE.InstancedMesh(styleGeos.plinthGeo, plinthMat, nH);
      const postsInst = new THREE.InstancedMesh(styleGeos.postsGeo, postMat, nH);
      const wallInst = new THREE.InstancedMesh(styleGeos.wallGeo, wallMat, nH);
      const roofInst = new THREE.InstancedMesh(styleGeos.roofGeo, roofMat, nH);

      plinthInst.receiveShadow = true;
      wallInst.receiveShadow = true;
      roofInst.receiveShadow = true;

      for (let i = 0; i < nH; i += 1) {
        const h = hutPlacements[i];
        dummyPos.set(h.x, h.y, h.z);
        dummyEuler.set(0, h.yaw, 0);
        dummyQuat.setFromEuler(dummyEuler);
        dummyScale.setScalar(h.sc);
        dummyMat.compose(dummyPos, dummyQuat, dummyScale);

        plinthInst.setMatrixAt(i, dummyMat);
        postsInst.setMatrixAt(i, dummyMat);
        wallInst.setMatrixAt(i, dummyMat);
        roofInst.setMatrixAt(i, dummyMat);

        // Subtle roof thatch sun-bleach variation per hut
        const shade = 0.92 + rng() * 0.16;
        roofInst.setColorAt(i, tmpColor.setRGB(shade, shade * 0.98, shade * 0.94));
      }
      for (const inst of [plinthInst, postsInst, wallInst, roofInst]) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingBox?.();
        inst.computeBoundingSphere?.();
        group.add(inst);
      }

      // Courtyard woven lauhala mats outside hut doorways
      const matPlacements = [];
      for (const h of hutPlacements) {
        const mx = h.x + Math.sin(h.yaw) * 3.1;
        const mz = h.z + Math.cos(h.yaw) * 3.1;
        const my = getGroundHeight(mx, mz);
        if (my > 0.5 && getSlope(mx, mz) < 0.24) {
          matPlacements.push({ x: mx, y: my + 0.02, z: mz, yaw: h.yaw });
        }
      }
      if (matPlacements.length > 0) {
        const lauhalaMat = trackOwnedMat(
          applyWovenPandanusMaterialTextures(
            new THREE.MeshStandardMaterial({ color: 0xd8be88, roughness: 0.86 })
          )
        );
        const matInst = new THREE.InstancedMesh(geos.matGeo, lauhalaMat, matPlacements.length);
        matInst.receiveShadow = true;
        for (let i = 0; i < matPlacements.length; i += 1) {
          const mp = matPlacements[i];
          dummyMat.compose(
            dummyPos.set(mp.x, mp.y, mp.z),
            dummyQuat.setFromEuler(dummyEuler.set(0, mp.yaw, 0)),
            dummyScale.set(1, 1, 1)
          );
          matInst.setMatrixAt(i, dummyMat);
        }
        matInst.instanceMatrix.needsUpdate = true;
        matInst.computeBoundingBox?.();
        matInst.computeBoundingSphere?.();
        group.add(matInst);
      }

      // Fish-drying timber racks near landing cove & umu stone fire rings near huts
      const rackPlacements = [];
      const rackAnchor = canoePoi || villageAnchors[0];
      for (let a = 0; a < 90 && rackPlacements.length < 3; a += 1) {
        const ang = rng() * Math.PI * 2.0;
        const dist = 8.0 + rng() * 20.0;
        const rx = rackAnchor.x + Math.cos(ang) * dist;
        const rz = rackAnchor.z + Math.sin(ang) * dist;
        const ry = getGroundHeight(rx, rz);
        if (ry < 0.45 || ry > 4.5 || getSlope(rx, rz) > 0.22) continue;
        if (!isClear(rx, rz, 2.2, true)) continue;
        rackPlacements.push({ x: rx, y: ry, z: rz, yaw: rng() * Math.PI });
        addBlocked(rx, rz, 2.4);
        obstacles?.push({ x: rx, z: rz, r: 1.35 });
      }
      if (rackPlacements.length > 0) {
        const rackInst = new THREE.InstancedMesh(geos.dryingRackGeo, postMat, rackPlacements.length);
        for (let i = 0; i < rackPlacements.length; i += 1) {
          const rp = rackPlacements[i];
          dummyMat.compose(
            dummyPos.set(rp.x, rp.y, rp.z),
            dummyQuat.setFromEuler(dummyEuler.set(0, rp.yaw, 0)),
            dummyScale.set(1, 1, 1)
          );
          rackInst.setMatrixAt(i, dummyMat);
        }
        rackInst.instanceMatrix.needsUpdate = true;
        rackInst.computeBoundingBox?.();
        rackInst.computeBoundingSphere?.();
        group.add(rackInst);
      }

      const umuPlacements = [];
      for (let i = 0; i < Math.min(3, hutPlacements.length); i += 1) {
        const h = hutPlacements[i];
        const ux = h.x + Math.cos(h.yaw) * 3.6;
        const uz = h.z - Math.sin(h.yaw) * 3.6;
        const uy = getGroundHeight(ux, uz);
        if (uy > 0.5 && getSlope(ux, uz) < 0.24 && isClear(ux, uz, 1.5, true)) {
          umuPlacements.push({ x: ux, y: uy, z: uz });
          addBlocked(ux, uz, 1.6);
          obstacles?.push({ x: ux, z: uz, r: 0.95 });
        }
      }
      if (umuPlacements.length > 0) {
        const umuMat = trackOwnedMat(
          applyBasaltMaterialTextures(
            new THREE.MeshStandardMaterial({ color: 0x353230, roughness: 0.92 })
          )
        );
        const umuInst = new THREE.InstancedMesh(geos.umuRingGeo, umuMat, umuPlacements.length);
        for (let i = 0; i < umuPlacements.length; i += 1) {
          const up = umuPlacements[i];
          dummyMat.compose(
            dummyPos.set(up.x, up.y, up.z),
            dummyQuat.setFromEuler(dummyEuler.set(0, rng() * Math.PI * 2, 0)),
            dummyScale.set(1, 1, 1)
          );
          umuInst.setMatrixAt(i, dummyMat);
        }
        umuInst.instanceMatrix.needsUpdate = true;
        umuInst.computeBoundingBox?.();
        umuInst.computeBoundingSphere?.();
        group.add(umuInst);
      }
    }
  }

  // =========================================================================
  // PHASE 1: Lush Instanced Vegetation with GPU Vertex-Shader Breeze Sway
  // =========================================================================
  const fernPts = [];
  const grassPts = [];
  const bananaPts = [];
  const shrubPts = [];

  const targetGrass = biome.isRapaNui ? 190 : biome.isAtoll ? 120 : 165;
  const targetFerns = biome.isAtoll ? 26 : biome.isRapaNui ? 34 : 85;
  const targetBananas = biome.lush ? 32 : 0;
  const targetShrubs = biome.isRapaNui ? 14 : biome.isAtoll ? 22 : 34;

  // 1a. Grass & Coastal/Steppe Tussocks
  for (let a = 0; a < targetGrass * 5 && grassPts.length < targetGrass; a += 1) {
    const r = Math.sqrt(rng()) * maxSampleR;
    const th = rng() * Math.PI * 2.0;
    const gx = Math.cos(th) * r;
    const gz = Math.sin(th) * r;
    const gy = getGroundHeight(gx, gz);
    if (gy < (biome.isAtoll ? 0.6 : 1.0) || gy > 46.0) continue;
    if (getSlope(gx, gz) > 0.65) continue;
    if (!isClear(gx, gz, 0.7, false)) continue;
    grassPts.push({
      x: gx,
      y: gy - 0.04,
      z: gz,
      yaw: rng() * Math.PI * 2.0,
      sc: 0.72 + rng() * 0.68,
    });
  }

  // 1b. Coastal Sword-Ferns
  for (let a = 0; a < targetFerns * 6 && fernPts.length < targetFerns; a += 1) {
    const r = Math.sqrt(rng()) * maxSampleR;
    const th = rng() * Math.PI * 2.0;
    const fx = Math.cos(th) * r;
    const fz = Math.sin(th) * r;
    const fy = getGroundHeight(fx, fz);
    if (fy < (biome.isAtoll ? 1.1 : 1.8) || fy > 38.0) continue;
    if (getSlope(fx, fz) > 0.58) continue;
    if (!isClear(fx, fz, 1.0, false)) continue;
    fernPts.push({
      x: fx,
      y: fy - 0.05,
      z: fz,
      yaw: rng() * Math.PI * 2.0,
      sc: 0.75 + rng() * 0.62,
    });
  }

  // 1c. Banana / Taro Broadleaf Clusters (fertile volcanic slopes & near villages)
  for (let a = 0; a < targetBananas * 8 && bananaPts.length < targetBananas; a += 1) {
    const nearVillage = villageAnchors.length > 0 && a % 2 === 0;
    let bx;
    let bz;
    if (nearVillage) {
      const anc = villageAnchors[a % villageAnchors.length];
      const ang = rng() * Math.PI * 2.0;
      const dist = 7.0 + rng() * 32.0;
      bx = anc.x + Math.cos(ang) * dist;
      bz = anc.z + Math.sin(ang) * dist;
    } else {
      const r = Math.sqrt(rng()) * (maxSampleR * 0.82);
      const th = rng() * Math.PI * 2.0;
      bx = Math.cos(th) * r;
      bz = Math.sin(th) * r;
    }
    const by = getGroundHeight(bx, bz);
    if (by < 1.5 || by > 24.0 || getSlope(bx, bz) > 0.42) continue;
    if (!isClear(bx, bz, 1.5, true)) continue;
    bananaPts.push({
      x: bx,
      y: by - 0.08,
      z: bz,
      yaw: rng() * Math.PI * 2.0,
      sc: 0.8 + rng() * 0.55,
    });
    addBlocked(bx, bz, 1.4);
  }

  // 1d. Flowering Hibiscus / Tiare Shrubs
  for (let a = 0; a < targetShrubs * 7 && shrubPts.length < targetShrubs; a += 1) {
    const r = Math.sqrt(rng()) * maxSampleR;
    const th = rng() * Math.PI * 2.0;
    const sx = Math.cos(th) * r;
    const sz = Math.sin(th) * r;
    const sy = getGroundHeight(sx, sz);
    if (sy < 1.2 || sy > 28.0 || getSlope(sx, sz) > 0.48) continue;
    if (!isClear(sx, sz, 1.4, true)) continue;
    shrubPts.push({
      x: sx,
      y: sy - 0.06,
      z: sz,
      yaw: rng() * Math.PI * 2.0,
      sc: 0.72 + rng() * 0.55,
    });
    addBlocked(sx, sz, 1.2);
  }

  const buildWindInstancedFlora = (geo, pts, paletteHexes, matOpts, windOpts) => {
    if (pts.length === 0) return null;
    const mat = trackOwnedMat(
      enhanceFoliageMaterialWithWind(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: matOpts.roughness ?? 0.78,
          side: matOpts.side ?? THREE.DoubleSide,
        }),
        windOpts
      )
    );
    const inst = new THREE.InstancedMesh(geo, mat, pts.length);
    for (let i = 0; i < pts.length; i += 1) {
      const pt = pts[i];
      dummyMat.compose(
        dummyPos.set(pt.x, pt.y, pt.z),
        dummyQuat.setFromEuler(dummyEuler.set(0, pt.yaw, 0)),
        dummyScale.setScalar(pt.sc)
      );
      inst.setMatrixAt(i, dummyMat);
      const hex = paletteHexes[i % paletteHexes.length];
      tmpColor.setHex(hex);
      const vShift = 0.9 + rng() * 0.2;
      tmpColor.multiplyScalar(vShift);
      inst.setColorAt(i, tmpColor);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingBox?.();
    inst.computeBoundingSphere?.();
    group.add(inst);
    return inst;
  };

  buildWindInstancedFlora(
    geos.grassGeo,
    grassPts,
    biome.grassColors,
    { roughness: 0.84, side: THREE.DoubleSide },
    { swayAmp: 0.075, swayFreq: 2.1, maxHeight: 0.7 }
  );
  buildWindInstancedFlora(
    geos.fernGeo,
    fernPts,
    biome.fernColors,
    { roughness: 0.74, side: THREE.DoubleSide },
    { swayAmp: 0.085, swayFreq: 1.7, maxHeight: 1.05 }
  );
  buildWindInstancedFlora(
    geos.bananaGeo,
    bananaPts,
    [0x2e7a28, 0x3f8f32, 0x286b22, 0x4c9a36],
    { roughness: 0.66, side: THREE.DoubleSide },
    { swayAmp: 0.11, swayFreq: 1.45, maxHeight: 1.85 }
  );
  buildWindInstancedFlora(
    geos.shrubGeo,
    shrubPts,
    [0x265e24, 0x326e2a, 0x1f5220],
    { roughness: 0.8, side: THREE.FrontSide },
    { swayAmp: 0.035, swayFreq: 1.6, maxHeight: 0.95 }
  );
  buildWindInstancedFlora(
    geos.blossomGeo,
    shrubPts,
    biome.blossomColors,
    { roughness: 0.6, side: THREE.FrontSide },
    { swayAmp: 0.035, swayFreq: 1.6, maxHeight: 0.95 }
  );

  // =========================================================================
  // PHASE 3: GPU-Animated Instanced Wildlife (Seabirds, Fish, Turtles, Crabs,
  //          Butterflies, and Inhabited Village Chickens & Pigs)
  // =========================================================================

  // --- 3a. Instanced GPU-Flapping Seabird Flocks (replaces 12-mesh-per-bird loop!) ---
  const isManuaeKura = islandId === 'manuae' || islDef?.birdSpecies === 'red_kura';
  const isKiritimatiFlock = islandId === 'kiritimati';
  const isRapaNuiSooty = islandId === 'rapa_nui';
  const useLargeRookery = isManuaeKura || isKiritimatiFlock;
  const totalBirds = isKiritimatiFlock
    ? 22
    : isManuaeKura
      ? 18
      : isRapaNuiSooty
        ? 16
        : 10;
  const birdScale = isManuaeKura
    ? 1.45
    : isKiritimatiFlock
      ? 1.32
      : isRapaNuiSooty
        ? 1.38
        : 1.25;

  const rapaOrbits = [
    { cx: -124.0, cz: 39.0, radius: 18.0, altY: 28.5, speed: 0.34 },
    { cx: -140.0, cz: 41.5, radius: 22.0, altY: 24.0, speed: 0.29 },
    { cx: -114.0, cz: 42.0, radius: 14.0, altY: 31.5, speed: 0.38 },
    { cx: -136.0, cz: 38.0, radius: 24.0, altY: 21.5, speed: 0.31 },
    { cx: -102.0, cz: 26.0, radius: 19.0, altY: 27.5, speed: 0.33 },
    { cx: -8.0, cz: 38.0, radius: 20.0, altY: 18.0, speed: 0.32 },
    { cx: 14.0, cz: 48.0, radius: 18.0, altY: 16.5, speed: 0.35 },
  ];

  const birdsBySpecies = new Map();
  const spawnX = spec?.initialSpawn?.x ?? 0;
  const spawnZ = spec?.initialSpawn?.z ?? 45;
  const canoeZ = spec?.mooredCanoe?.z ?? 65;

  for (let i = 0; i < totalBirds; i += 1) {
    const sp = isKiritimatiFlock
      ? i % 3 === 0
        ? 'red_kura'
        : i % 3 === 1
          ? 'white_tern'
          : 'brown_booby'
      : isManuaeKura
        ? 'red_kura'
        : isRapaNuiSooty
          ? 'sooty_tern'
          : i % 3 === 0
            ? 'brown_booby'
            : 'white_tern';
    if (!birdsBySpecies.has(sp)) birdsBySpecies.set(sp, []);

    const rOrbit = isRapaNuiSooty ? rapaOrbits[i % rapaOrbits.length] : null;
    const slot = i % 4;
    const band = Math.floor(i / 4);
    const cx = rOrbit
      ? rOrbit.cx + (rng() - 0.5) * 14.0
      : useLargeRookery
        ? -26.0 + slot * 18.0 + (band - 1) * 7.0
        : -16.0 + (i % 5) * 11.0;
    const cz = rOrbit
      ? rOrbit.cz + (rng() - 0.5) * 14.0
      : useLargeRookery
        ? canoeZ - 14.0 - band * 24.0
        : canoeZ - 8.0 - (i % 4) * 12.0;
    const radius = rOrbit
      ? rOrbit.radius + rng() * 6.0
      : 14.0 + (i % 5) * 5.0;
    const altY = rOrbit
      ? rOrbit.altY + (rng() - 0.5) * 4.0
      : useLargeRookery
        ? 5.0 + (i % 5) * 1.8
        : 12.0 + (i % 5) * 2.8;
    const speed = (rOrbit ? rOrbit.speed : 0.28 + (i % 5) * 0.045) * (i % 2 === 0 ? 1 : -1);
    const orbitAngle = (i / totalBirds) * Math.PI * 2.0 + rng() * 0.4;

    // Seed up to 4 rookery birds already perched on open sandbars
    let state = 'flying';
    let perchSpot = null;
    let px = cx + Math.cos(orbitAngle) * radius;
    let py = altY;
    let pz = cz + Math.sin(orbitAngle) * radius;
    let yaw = 0;
    let timer = 3.0 + rng() * 6.0;

    if (useLargeRookery && i < 4 && birdPerchSpots.length > 0) {
      const spot = birdPerchSpots.find(
        (s) => !s.occupiedBy && Math.hypot(s.x - spawnX, s.z - spawnZ) > 7.0
      );
      if (spot) {
        spot.occupiedBy = true;
        state = 'standing';
        perchSpot = spot;
        px = spot.x;
        py = spot.y + 0.12;
        pz = spot.z;
        yaw = rng() * Math.PI * 2.0;
        timer = 5.0 + rng() * 5.0;
      }
    }

    birdsBySpecies.get(sp).push({
      cx,
      cz,
      radius,
      altY,
      speed,
      orbitAngle,
      phase: rng() * Math.PI * 2.0,
      flapFreq: 7.4 + rng() * 2.2,
      scale: birdScale * (0.9 + rng() * 0.22),
      state,
      perchSpot,
      x: px,
      y: py,
      z: pz,
      yaw,
      roll: 0,
      pitch: 0,
      timer,
      landT: 0,
      startPos: new THREE.Vector3(),
      flapAmp: state === 'standing' ? 0.0 : 0.65,
    });
  }

  const birdGroups = [];
  const birdMat = trackOwnedMat(
    createGpuAnimatedWildlifeMaterial({
      mode: 'bird',
      timeUniform: wildTimeUniform,
      roughness: 0.68,
    })
  );

  for (const [spKey, list] of birdsBySpecies.entries()) {
    const baseGeo = geos.birdGeoBySpecies[spKey] || geos.birdGeoBySpecies.white_tern;
    // Clone geometry wrapper only (shares underlying position/normal/color/index buffers!)
    const instGeo = baseGeo.clone();
    const animArr = new Float32Array(list.length * 3);
    for (let i = 0; i < list.length; i += 1) {
      animArr[i * 3] = list[i].phase;
      animArr[i * 3 + 1] = list[i].flapFreq;
      animArr[i * 3 + 2] = list[i].flapAmp;
    }
    const animAttr = new THREE.InstancedBufferAttribute(animArr, 3);
    instGeo.setAttribute('aAnim', animAttr);

    const inst = new THREE.InstancedMesh(instGeo, birdMat, list.length);
    inst.name = `life_birds_${spKey}`;
    inst.frustumCulled = false; // Birds orbit widely around the island
    group.add(inst);
    birdGroups.push({ inst, instGeo, animAttr, animArr, list });
  }

  // --- 3b. Shallow Lagoon Tropical Reef Fish Schools (1 InstancedMesh) ---
  // Note: OceanRenderer is opaque at y = 0.0 while translucent lagoon sheets sit at y = 0.16..0.255.
  // Placing fish & sea turtles at y = 0.08..0.16 keeps them visibly gliding through the clear turquoise
  // lagoon surface without being occluded beneath the opaque y = 0.0 ocean plane!
  const lagoonAnchors = [];
  if (spec?.mooredCanoe) {
    // Guaranteed showcase cove school right alongside the moored canoe & landing beach!
    const mcX = spec.mooredCanoe.x;
    const mcZ = spec.mooredCanoe.z;
    for (const [ox, oz] of [
      [7.5, 2.0],
      [-7.5, 3.0],
      [4.0, 9.5],
      [11.0, -3.5],
      [-10.0, -4.0],
    ]) {
      const lx = mcX + ox;
      const lz = mcZ + oz;
      if (getGroundHeight(lx, lz) < -0.05) {
        lagoonAnchors.push({ x: lx, z: lz, radius: 2.8 });
        if (lagoonAnchors.length >= 2) break;
      }
    }
  }
  for (let a = 0; a < 240 && lagoonAnchors.length < 4; a += 1) {
    const r = 18.0 + rng() * (maxSampleR - 22.0);
    const th = rng() * Math.PI * 2.0;
    const lx = Math.cos(th) * r;
    const lz = Math.sin(th) * r;
    const ly = getGroundHeight(lx, lz);
    if (ly < -0.18 && ly > -3.2) {
      lagoonAnchors.push({ x: lx, z: lz, radius: 2.4 + rng() * 2.4 });
    }
  }

  const fishEntries = [];
  let fishInst = null;
  let fishInstGeo = null;
  if (lagoonAnchors.length > 0) {
    const fishCount = biome.isAtoll ? 48 : 36;
    const fishColors = [0x2ee0d0, 0xffd23f, 0x3b86ff, 0xff7b3b, 0x62f2b0];
    fishInstGeo = geos.fishGeo.clone();
    const animArr = new Float32Array(fishCount * 3);
    const fishMat = trackOwnedMat(
      createGpuAnimatedWildlifeMaterial({
        mode: 'fish',
        timeUniform: wildTimeUniform,
        roughness: 0.32,
      })
    );
    fishInst = new THREE.InstancedMesh(fishInstGeo, fishMat, fishCount);
    fishInst.name = 'life_lagoon_fish';
    fishInst.frustumCulled = false;

    for (let i = 0; i < fishCount; i += 1) {
      const school = lagoonAnchors[i % lagoonAnchors.length];
      const ang = rng() * Math.PI * 2.0;
      const rad = 0.8 + rng() * school.radius;
      // Swim right in the crystal-clear shallows between y=0.0 ocean floor and translucent lagoon surface
      const depth = 0.085 + rng() * 0.06;
      const spd = (0.45 + rng() * 0.35) * (i % 2 === 0 ? 1 : -1);
      fishEntries.push({
        cx: school.x,
        cz: school.z,
        rad,
        ang,
        depth,
        spd,
        sc: 1.15 + rng() * 0.55,
      });
      animArr[i * 3] = rng() * Math.PI * 2.0;
      animArr[i * 3 + 1] = 10.5 + rng() * 3.5;
      animArr[i * 3 + 2] = 0.085;
      fishInst.setColorAt(i, tmpColor.setHex(fishColors[i % fishColors.length]));
    }
    fishInstGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    if (fishInst.instanceColor) fishInst.instanceColor.needsUpdate = true;
    group.add(fishInst);
  }

  // --- 3c. Gliding Green Sea Turtles (Honu) in Cove Shallows (1 InstancedMesh) ---
  const turtleEntries = [];
  let turtleInst = null;
  let turtleInstGeo = null;
  if (lagoonAnchors.length > 0) {
    const turtleCount = biome.isAtoll ? 5 : 4;
    turtleInstGeo = geos.turtleGeo.clone();
    const animArr = new Float32Array(turtleCount * 3);
    const turtleMat = trackOwnedMat(
      createGpuAnimatedWildlifeMaterial({
        mode: 'turtle',
        timeUniform: wildTimeUniform,
        roughness: 0.45,
      })
    );
    turtleInst = new THREE.InstancedMesh(turtleInstGeo, turtleMat, turtleCount);
    turtleInst.name = 'life_sea_turtles';
    turtleInst.frustumCulled = false;

    for (let i = 0; i < turtleCount; i += 1) {
      const anc = lagoonAnchors[i % lagoonAnchors.length];
      turtleEntries.push({
        cx: anc.x,
        cz: anc.z,
        rad: 2.8 + rng() * 3.2,
        ang: (i / turtleCount) * Math.PI * 2.0 + rng() * 0.5,
        spd: (0.14 + rng() * 0.08) * (i % 2 === 0 ? 1 : -1),
        // Carapace glides right through the shimmering turquoise lagoon surface
        depth: 0.11 + rng() * 0.05,
        sc: 1.1 + rng() * 0.35,
      });
      animArr[i * 3] = rng() * Math.PI * 2.0;
      animArr[i * 3 + 1] = 2.6 + rng() * 0.8;
      animArr[i * 3 + 2] = 0.45;
    }
    turtleInstGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    group.add(turtleInst);
  }

  // --- 3d. Scurrying Beach Crabs (1 InstancedMesh, proximity-reactive!) ---
  const crabEntries = [];
  let crabInst = null;
  const targetCrabs = biome.isAtoll ? 22 : 16;
  // Pass 1: Seed 6-8 crabs right along the landing beach near initialSpawn & mooredCanoe!
  const beachAnchorX = spec?.initialSpawn?.x ?? 0;
  const beachAnchorZ = spec?.initialSpawn?.z ?? 50;
  for (let a = 0; a < 240 && crabEntries.length < 8; a += 1) {
    const ang = rng() * Math.PI * 2.0;
    const dist = 4.2 + rng() * 20.0;
    const cx = beachAnchorX + Math.cos(ang) * dist;
    const cz = beachAnchorZ + Math.sin(ang) * dist;
    const cy = getGroundHeight(cx, cz);
    if (cy < 0.22 || cy > 2.8 || getSlope(cx, cz) > 0.42) continue;
    crabEntries.push({
      homeX: cx,
      homeZ: cz,
      x: cx,
      y: cy,
      z: cz,
      yaw: rng() * Math.PI * 2.0,
      phase: rng() * Math.PI * 2.0,
      sc: 1.35 + rng() * 0.45,
      vx: 0,
      vz: 0,
    });
  }
  // Pass 2: Scatter remaining crabs around the island's sandy & rocky shoreline
  for (let a = 0; a < 360 && crabEntries.length < targetCrabs; a += 1) {
    const r = 8.0 + rng() * (maxSampleR - 8.0);
    const th = rng() * Math.PI * 2.0;
    const cx = Math.cos(th) * r;
    const cz = Math.sin(th) * r;
    const cy = getGroundHeight(cx, cz);
    if (cy < 0.22 || cy > 2.6 || getSlope(cx, cz) > 0.42) continue;
    crabEntries.push({
      homeX: cx,
      homeZ: cz,
      x: cx,
      y: cy,
      z: cz,
      yaw: rng() * Math.PI * 2.0,
      phase: rng() * Math.PI * 2.0,
      sc: 1.35 + rng() * 0.45,
      vx: 0,
      vz: 0,
    });
  }
  if (crabEntries.length > 0) {
    const crabMat = trackOwnedMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.55,
      })
    );
    crabInst = new THREE.InstancedMesh(geos.crabGeo, crabMat, crabEntries.length);
    crabInst.name = 'life_beach_crabs';
    crabInst.frustumCulled = false;
    for (let i = 0; i < crabEntries.length; i += 1) {
      const c = crabEntries[i];
      dummyMat.compose(
        dummyPos.set(c.x, c.y + 0.02, c.z),
        dummyQuat.setFromEuler(dummyEuler.set(0, c.yaw, 0)),
        dummyScale.setScalar(c.sc)
      );
      crabInst.setMatrixAt(i, dummyMat);
    }
    crabInst.instanceMatrix.needsUpdate = true;
    group.add(crabInst);
  }

  // --- 3e. Fluttering Tropical Butterflies (1 InstancedMesh) ---
  const bfEntries = [];
  let bfInst = null;
  let bfInstGeo = null;
  if (!biome.isRapaNui) {
    const bfHosts = [];
    // Place 2 butterflies near the landing beach / village + up to 6 over flowering shrubs (total 8)
    for (let k = 0; k < 2; k += 1) {
      const ang = k * Math.PI + 0.55;
      const dist = 6.0 + k * 3.5;
      const hx = beachAnchorX + Math.cos(ang) * dist;
      const hz = beachAnchorZ + Math.sin(ang) * dist;
      const hy = Math.max(0.6, getGroundHeight(hx, hz));
      bfHosts.push({ x: hx, y: hy, z: hz });
    }
    for (let k = 0; k < Math.min(6, shrubPts.length); k += 1) {
      bfHosts.push(shrubPts[k]);
    }
    const bfCount = bfHosts.length;
    bfInstGeo = geos.bfGeo.clone();
    const animArr = new Float32Array(bfCount * 3);
    // Authentic Pacific tropical butterfly palette:
    // Kamehameha amber-orange, Blue Moon (Hypolimnas bolina) sapphire, Tahitian Sulphur gold,
    // Coral Pierid warm ivory, Hibiscus Flame coral-red, Emerald Birdwing seafoam
    const bfColors = [0xff8c24, 0x3dbaff, 0xffe14d, 0xf7f2e2, 0xf2523d, 0x46dca2];
    const bfMat = trackOwnedMat(
      createGpuAnimatedWildlifeMaterial({
        mode: 'butterfly',
        timeUniform: wildTimeUniform,
        roughness: 0.42,
        side: THREE.DoubleSide,
      })
    );
    bfInst = new THREE.InstancedMesh(bfInstGeo, bfMat, bfCount);
    bfInst.name = 'life_butterflies';
    bfInst.frustumCulled = false;

    for (let i = 0; i < bfCount; i += 1) {
      const host = bfHosts[i];
      const ang0 = rng() * Math.PI * 2.0;
      const rad0 = 1.2 + rng() * 1.9;
      bfEntries.push({
        cx: host.x,
        cy: host.y + 1.15 + rng() * 0.72,
        cz: host.z,
        rad: rad0,
        ang: ang0,
        spd: (0.62 + rng() * 0.48) * (i % 2 === 0 ? 1 : -1),
        phase: rng() * Math.PI * 2.0,
        freq2: 1.35 + rng() * 0.55,
        sc: 1.05 + rng() * 0.36,
        hoverTimer: 2.0 + rng() * 4.5,
        hovering: false,
        x: host.x + Math.cos(ang0) * rad0,
        y: host.y + 1.2,
        z: host.z + Math.sin(ang0) * rad0,
        yaw: ang0,
        roll: 0,
        pitch: 0.14,
      });
      animArr[i * 3] = rng() * Math.PI * 2.0;
      animArr[i * 3 + 1] = 12.5 + rng() * 4.5;
      animArr[i * 3 + 2] = 0.96;
      bfInst.setColorAt(i, tmpColor.setHex(bfColors[i % bfColors.length]));
    }
    bfInstGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    if (bfInst.instanceColor) bfInst.instanceColor.needsUpdate = true;
    group.add(bfInst);
  }

  // --- 3f. Inhabited Village Animals: Chickens (Moa) & Pigs (Pua'a) (2 InstancedMesh) ---
  const chickenEntries = [];
  const pigEntries = [];
  let chickenInst = null;
  let chickenInstGeo = null;
  let pigInst = null;
  let pigInstGeo = null;

  if (biome.inhabited && (placedHutCenters.length > 0 || villageAnchors.length > 0)) {
    const animalAnchors =
      placedHutCenters.length > 0 ? placedHutCenters : villageAnchors;

    const chickenCount = biome.isAtoll ? 5 : 8;
    for (let i = 0; i < chickenCount; i += 1) {
      const anc = animalAnchors[i % animalAnchors.length];
      const ang = rng() * Math.PI * 2.0;
      const rad = 3.8 + rng() * 4.5;
      const hx = anc.x + Math.cos(ang) * rad;
      const hz = anc.z + Math.sin(ang) * rad;
      const hy = getGroundHeight(hx, hz);
      if (hy < 0.45 || getSlope(hx, hz) > 0.35) continue;
      chickenEntries.push({
        homeX: hx,
        homeZ: hz,
        x: hx,
        y: hy,
        z: hz,
        yaw: rng() * Math.PI * 2.0,
        targetX: hx,
        targetZ: hz,
        pauseTimer: rng() * 3.0,
        sc: 0.92 + rng() * 0.22,
      });
    }

    if (chickenEntries.length > 0) {
      chickenInstGeo = geos.chickenGeo.clone();
      const animArr = new Float32Array(chickenEntries.length * 3);
      for (let i = 0; i < chickenEntries.length; i += 1) {
        animArr[i * 3] = rng() * Math.PI * 2.0;
        animArr[i * 3 + 1] = 3.6 + rng() * 1.4;
        animArr[i * 3 + 2] = 0.11;
      }
      chickenInstGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
      const chickenMat = trackOwnedMat(
        createGpuAnimatedWildlifeMaterial({
          mode: 'bob',
          timeUniform: wildTimeUniform,
          roughness: 0.78,
        })
      );
      chickenInst = new THREE.InstancedMesh(chickenInstGeo, chickenMat, chickenEntries.length);
      chickenInst.frustumCulled = false;
      for (let i = 0; i < chickenEntries.length; i += 1) {
        const ch = chickenEntries[i];
        dummyMat.compose(
          dummyPos.set(ch.x, ch.y, ch.z),
          dummyQuat.setFromEuler(dummyEuler.set(0, ch.yaw, 0)),
          dummyScale.setScalar(ch.sc)
        );
        chickenInst.setMatrixAt(i, dummyMat);
      }
      chickenInst.instanceMatrix.needsUpdate = true;
      group.add(chickenInst);
    }

    if (!biome.isAtoll) {
      const pigCount = 3;
      for (let i = 0; i < pigCount; i += 1) {
        const anc = animalAnchors[(i + 1) % animalAnchors.length];
        const ang = rng() * Math.PI * 2.0;
        const rad = 4.6 + rng() * 5.0;
        const px = anc.x + Math.cos(ang) * rad;
        const pz = anc.z + Math.sin(ang) * rad;
        const py = getGroundHeight(px, pz);
        if (py < 0.5 || getSlope(px, pz) > 0.3) continue;
        pigEntries.push({
          homeX: px,
          homeZ: pz,
          x: px,
          y: py,
          z: pz,
          yaw: rng() * Math.PI * 2.0,
          targetX: px,
          targetZ: pz,
          pauseTimer: 1.0 + rng() * 3.5,
          sc: 0.88 + rng() * 0.24,
        });
      }
      if (pigEntries.length > 0) {
        pigInstGeo = geos.pigGeo.clone();
        const animArr = new Float32Array(pigEntries.length * 3);
        for (let i = 0; i < pigEntries.length; i += 1) {
          animArr[i * 3] = rng() * Math.PI * 2.0;
          animArr[i * 3 + 1] = 2.2 + rng() * 0.8;
          animArr[i * 3 + 2] = 0.08;
        }
        pigInstGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
        const pigMat = trackOwnedMat(
          createGpuAnimatedWildlifeMaterial({
            mode: 'bob',
            timeUniform: wildTimeUniform,
            roughness: 0.84,
          })
        );
        pigInst = new THREE.InstancedMesh(pigInstGeo, pigMat, pigEntries.length);
        pigInst.frustumCulled = false;
        for (let i = 0; i < pigEntries.length; i += 1) {
          const pg = pigEntries[i];
          dummyMat.compose(
            dummyPos.set(pg.x, pg.y, pg.z),
            dummyQuat.setFromEuler(dummyEuler.set(0, pg.yaw, 0)),
            dummyScale.setScalar(pg.sc)
          );
          pigInst.setMatrixAt(i, dummyMat);
        }
        pigInst.instanceMatrix.needsUpdate = true;
        group.add(pigInst);
      }
    }
  }

  // =========================================================================
  // Lightweight Per-Frame Update (GPU handles all flapping/swimming/swaying!)
  // =========================================================================
  let frameCounter = 0;

  const update = (dt, elapsedSec, playerPos) => {
    wildTimeUniform.value = elapsedSec;
    frameCounter += 1;
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;

    // 1. Seabird flocks (orbit + soar/perch/takeoff lifecycle)
    for (let g = 0; g < birdGroups.length; g += 1) {
      const bg = birdGroups[g];
      const { inst, animAttr, animArr, list } = bg;
      let animDirty = false;

      for (let i = 0; i < list.length; i += 1) {
        const b = list[i];
        b.timer -= dt;

        if (b.state === 'flying') {
          b.orbitAngle += b.speed * dt;
          const prevX = b.x;
          const prevZ = b.z;
          b.x = b.cx + Math.cos(b.orbitAngle) * b.radius;
          b.y = b.altY + Math.sin(b.orbitAngle * 2.0 + b.phase) * 0.75;
          b.z = b.cz + Math.sin(b.orbitAngle) * b.radius;
          b.yaw = Math.atan2(prevX - b.x, prevZ - b.z);
          b.roll = b.speed > 0 ? 0.22 : -0.22;
          b.pitch = 0.0;

          // Gentle glide vs active flap modulation
          const wantFlap = Math.sin(elapsedSec * 0.55 + b.phase) > -0.25 ? 0.68 : 0.14;
          if (Math.abs(b.flapAmp - wantFlap) > 0.04) {
            b.flapAmp += (wantFlap - b.flapAmp) * Math.min(1.0, dt * 4.0);
            animArr[i * 3 + 2] = b.flapAmp;
            animDirty = true;
          }

          if (b.timer <= 0 && birdPerchSpots.length > 0 && !isRapaNuiSooty) {
            const spot = birdPerchSpots.find(
              (s) => !s.occupiedBy && Math.hypot(s.x - px, s.z - pz) > 8.0
            );
            if (spot) {
              spot.occupiedBy = true;
              b.perchSpot = spot;
              b.state = 'landing';
              b.landT = 0;
              b.startPos.set(b.x, b.y, b.z);
            } else {
              b.timer = 4.0 + (i % 4) * 1.5;
            }
          }
        } else if (b.state === 'landing') {
          b.landT = Math.min(1.0, b.landT + dt * 0.36);
          const u = b.landT * b.landT * (3.0 - 2.0 * b.landT);
          const tx = b.perchSpot.x;
          const ty = b.perchSpot.y + 0.12;
          const tz = b.perchSpot.z;
          b.x = b.startPos.x + (tx - b.startPos.x) * u;
          b.y = b.startPos.y + (ty - b.startPos.y) * u + Math.sin(b.landT * Math.PI) * 1.2;
          b.z = b.startPos.z + (tz - b.startPos.z) * u;
          b.yaw = Math.atan2(b.startPos.x - tx, b.startPos.z - tz);
          b.roll = 0;
          b.pitch = -0.2 * (1.0 - b.landT);
          b.flapAmp = 0.85 * (1.0 - b.landT * 0.85);
          animArr[i * 3 + 2] = b.flapAmp;
          animDirty = true;
          if (b.landT >= 1.0) {
            b.state = 'standing';
            b.timer = 5.5 + (i % 5) * 1.8;
            b.flapAmp = 0.0;
            animArr[i * 3 + 2] = 0.0;
          }
        } else if (b.state === 'standing') {
          b.roll = 0;
          b.pitch = 0;
          b.yaw += Math.sin(elapsedSec * 1.1 + b.phase) * dt * 0.25;
          const playerNear = Math.hypot(b.x - px, b.z - pz) < 6.0;
          if (b.timer <= 0 || playerNear) {
            b.state = 'takeoff';
            b.landT = 0;
            b.startPos.set(b.x, b.y, b.z);
            if (b.perchSpot) {
              b.perchSpot.occupiedBy = false;
              b.perchSpot = null;
            }
          }
        } else if (b.state === 'takeoff') {
          b.landT = Math.min(1.0, b.landT + dt * 0.45);
          const u = b.landT * b.landT * (3.0 - 2.0 * b.landT);
          const tx = b.cx + Math.cos(b.orbitAngle) * b.radius;
          const ty = b.altY;
          const tz = b.cz + Math.sin(b.orbitAngle) * b.radius;
          b.x = b.startPos.x + (tx - b.startPos.x) * u;
          b.y = b.startPos.y + (ty - b.startPos.y) * u;
          b.z = b.startPos.z + (tz - b.startPos.z) * u;
          b.yaw = Math.atan2(b.startPos.x - tx, b.startPos.z - tz);
          b.pitch = 0.22 * (1.0 - u);
          b.flapAmp = 0.9;
          animArr[i * 3 + 2] = b.flapAmp;
          animDirty = true;
          if (b.landT >= 1.0) {
            b.state = 'flying';
            b.timer = 6.0 + (i % 5) * 2.0;
          }
        }

        dummyMat.compose(
          dummyPos.set(b.x, b.y, b.z),
          dummyQuat.setFromEuler(dummyEuler.set(b.pitch, b.yaw, b.roll, 'YXZ')),
          dummyScale.setScalar(b.scale)
        );
        inst.setMatrixAt(i, dummyMat);
      }

      inst.instanceMatrix.needsUpdate = true;
      if (animDirty) animAttr.needsUpdate = true;
    }

    // 2. Lagoon Fish Schools (smooth circular swim)
    if (fishInst && fishEntries.length > 0) {
      for (let i = 0; i < fishEntries.length; i += 1) {
        const f = fishEntries[i];
        f.ang += f.spd * dt;
        const fx = f.cx + Math.cos(f.ang) * f.rad;
        const fz = f.cz + Math.sin(f.ang) * f.rad;
        const fyaw = f.spd > 0 ? -f.ang : -f.ang + Math.PI;
        dummyMat.compose(
          dummyPos.set(fx, f.depth + Math.sin(elapsedSec * 1.8 + i) * 0.04, fz),
          dummyQuat.setFromEuler(dummyEuler.set(0, fyaw, 0)),
          dummyScale.setScalar(f.sc)
        );
        fishInst.setMatrixAt(i, dummyMat);
      }
      fishInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Gliding Sea Turtles
    if (turtleInst && turtleEntries.length > 0) {
      for (let i = 0; i < turtleEntries.length; i += 1) {
        const tu = turtleEntries[i];
        tu.ang += tu.spd * dt;
        const tx = tu.cx + Math.cos(tu.ang) * tu.rad;
        const tz = tu.cz + Math.sin(tu.ang) * tu.rad;
        const tyaw = tu.spd > 0 ? -tu.ang : -tu.ang + Math.PI;
        dummyMat.compose(
          dummyPos.set(tx, tu.depth + Math.sin(elapsedSec * 0.8 + i) * 0.05, tz),
          dummyQuat.setFromEuler(dummyEuler.set(0, tyaw, 0)),
          dummyScale.setScalar(tu.sc)
        );
        turtleInst.setMatrixAt(i, dummyMat);
      }
      turtleInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Fluttering Tropical Butterflies (erratic figure-8 wander + brief blossom hover + banked turns)
    if (bfInst && bfEntries.length > 0) {
      const safeDt = Math.max(dt, 0.004);
      for (let i = 0; i < bfEntries.length; i += 1) {
        const bf = bfEntries[i];
        bf.hoverTimer -= dt;
        if (bf.hoverTimer <= 0) {
          bf.hovering = !bf.hovering;
          bf.hoverTimer = bf.hovering
            ? 1.4 + ((i * 19) % 10) * 0.16
            : 3.5 + ((i * 29) % 12) * 0.32;
        }

        const speedScale = bf.hovering ? 0.14 : 1.0;
        bf.ang += bf.spd * speedScale * dt;

        // Multi-harmonic wandering figure-8 with erratic airy dips
        const radPulse = bf.rad * (0.86 + 0.24 * Math.sin(bf.ang * 0.73 + bf.phase));
        const targetX =
          bf.cx +
          Math.cos(bf.ang) * radPulse +
          Math.sin(bf.ang * 2.3 + bf.phase) * 0.28;
        const targetZ =
          bf.cz +
          Math.sin(bf.ang * bf.freq2 + bf.phase) * radPulse * 0.84 +
          Math.cos(bf.ang * 1.9 - bf.phase) * 0.22;
        const hoverDip = bf.hovering ? -0.34 : 0.0;
        const targetY =
          bf.cy +
          hoverDip +
          Math.sin(elapsedSec * 2.9 + bf.phase) * 0.22 +
          Math.sin(elapsedSec * 6.4 + bf.phase * 1.7) * 0.065;

        const lerpF = Math.min(1.0, safeDt * (bf.hovering ? 3.2 : 6.5));
        const nx = bf.x + (targetX - bf.x) * lerpF;
        const ny = bf.y + (targetY - bf.y) * lerpF;
        const nz = bf.z + (targetZ - bf.z) * lerpF;

        const vx = (nx - bf.x) / safeDt;
        const vy = (ny - bf.y) / safeDt;
        const vz = (nz - bf.z) / safeDt;
        const hSpd = Math.hypot(vx, vz);

        if (hSpd > 0.05) {
          const desiredYaw = Math.atan2(-vx, -vz);
          let dYaw = desiredYaw - bf.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2.0;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2.0;
          bf.yaw += dYaw * Math.min(1.0, safeDt * 7.5);
          const targetRoll = clamp(-dYaw * 0.75, -0.45, 0.45);
          bf.roll += (targetRoll - bf.roll) * Math.min(1.0, safeDt * 6.0);
        } else {
          bf.roll *= 0.92;
        }
        const targetPitch = bf.hovering
          ? 0.26 + Math.sin(elapsedSec * 3.8 + bf.phase) * 0.08
          : clamp(0.14 + vy * 0.35, -0.25, 0.44);
        bf.pitch += (targetPitch - bf.pitch) * Math.min(1.0, safeDt * 6.0);

        bf.x = nx;
        bf.y = ny;
        bf.z = nz;

        dummyMat.compose(
          dummyPos.set(bf.x, bf.y, bf.z),
          dummyQuat.setFromEuler(dummyEuler.set(bf.pitch, bf.yaw, bf.roll, 'YXZ')),
          dummyScale.setScalar(bf.sc)
        );
        bfInst.setMatrixAt(i, dummyMat);
      }
      bfInst.instanceMatrix.needsUpdate = true;
    }

    // 5. Proximity-Gated Beach Crabs (only simulate within 32m of player!)
    if (crabInst && crabEntries.length > 0) {
      let anyCrabMoved = false;
      for (let i = 0; i < crabEntries.length; i += 1) {
        const c = crabEntries[i];
        const dxP = c.x - px;
        const dzP = c.z - pz;
        const dPlayerSq = dxP * dxP + dzP * dzP;
        if (dPlayerSq > 1024.0) continue; // > 32m away

        if (dPlayerSq < 22.0 && dPlayerSq > 0.01) {
          // Dart sideways away from approaching player
          const invD = 1.0 / Math.sqrt(dPlayerSq);
          c.vx = dxP * invD * 2.4;
          c.vz = dzP * invD * 2.4;
        } else {
          // Gentle sideways wander around home beach patch
          const toHomeX = c.homeX - c.x;
          const toHomeZ = c.homeZ - c.z;
          c.vx = (Math.sin(elapsedSec * 0.9 + c.phase) * 0.35 + toHomeX * 0.22);
          c.vz = (Math.cos(elapsedSec * 0.8 + c.phase) * 0.35 + toHomeZ * 0.22);
        }

        const nx = c.x + c.vx * dt;
        const nz = c.z + c.vz * dt;
        const ny = getGroundHeight(nx, nz);
        if (ny >= 0.16 && ny <= 3.0) {
          c.x = nx;
          c.z = nz;
          c.y = ny;
          c.yaw = Math.atan2(c.vx, c.vz) + Math.PI * 0.5;
          dummyMat.compose(
            dummyPos.set(c.x, c.y + 0.02, c.z),
            dummyQuat.setFromEuler(dummyEuler.set(0, c.yaw, 0)),
            dummyScale.setScalar(c.sc)
          );
          crabInst.setMatrixAt(i, dummyMat);
          anyCrabMoved = true;
        }
      }
      if (anyCrabMoved) crabInst.instanceMatrix.needsUpdate = true;
    }

    // 6. Village Chickens & Pigs (update every 2nd frame for ultra-low CPU)
    if ((frameCounter & 1) === 0) {
      const stepDt = dt * 2.0;
      const updateWanderers = (entries, inst, moveSpeed, maxRadius) => {
        if (!inst || entries.length === 0) return;
        let dirty = false;
        for (let i = 0; i < entries.length; i += 1) {
          const a = entries[i];
          const dPSq = (a.x - px) * (a.x - px) + (a.z - pz) * (a.z - pz);
          if (dPSq > 2500.0) continue; // > 50m away
          a.pauseTimer -= stepDt;
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.25) {
            if (a.pauseTimer <= 0) {
              const ang = (elapsedSec * 1.7 + i * 2.31) % (Math.PI * 2.0);
              const r = 1.2 + ((i * 37) % 10) * 0.1 * maxRadius;
              const tx = a.homeX + Math.cos(ang) * r;
              const tz = a.homeZ + Math.sin(ang) * r;
              if (getGroundHeight(tx, tz) > 0.45 && getSlope(tx, tz) < 0.35) {
                a.targetX = tx;
                a.targetZ = tz;
              }
              a.pauseTimer = 2.5 + (i % 4) * 1.1;
            }
          } else {
            const step = Math.min(dist, moveSpeed * stepDt);
            const nx = a.x + (dx / dist) * step;
            const nz = a.z + (dz / dist) * step;
            const ny = getGroundHeight(nx, nz);
            if (ny > 0.4) {
              a.x = nx;
              a.z = nz;
              a.y = ny;
              a.yaw = Math.atan2(-dx, -dz);
              dummyMat.compose(
                dummyPos.set(a.x, a.y, a.z),
                dummyQuat.setFromEuler(dummyEuler.set(0, a.yaw, 0)),
                dummyScale.setScalar(a.sc)
              );
              inst.setMatrixAt(i, dummyMat);
              dirty = true;
            } else {
              a.targetX = a.homeX;
              a.targetZ = a.homeZ;
            }
          }
        }
        if (dirty) inst.instanceMatrix.needsUpdate = true;
      };

      updateWanderers(chickenEntries, chickenInst, 0.72, 3.2);
      updateWanderers(pigEntries, pigInst, 0.55, 3.6);
    }
  };

  // Run one initial tick so all instanced matrices are placed before first render
  update(0.016, 0.0, spec?.initialSpawn || null);

  const dispose = () => {
    for (const bg of birdGroups) bg.instGeo.dispose?.();
    fishInstGeo?.dispose?.();
    turtleInstGeo?.dispose?.();
    bfInstGeo?.dispose?.();
    chickenInstGeo?.dispose?.();
    pigInstGeo?.dispose?.();
    for (const m of ownedMaterials) m.dispose?.();
  };

  return {
    group,
    update,
    dispose,
    stats: {
      huts: placedHutCenters.length,
      flora: grassPts.length + fernPts.length + bananaPts.length + shrubPts.length,
      birds: totalBirds,
      fish: fishEntries.length,
      turtles: turtleEntries.length,
      crabs: crabEntries.length,
      butterflies: bfEntries.length,
      villageAnimals: chickenEntries.length + pigEntries.length,
    },
  };
}

/**
 * Builds standalone showcase assemblies of the Walk-Only Living Island assets
 * (Phases 1–3 wildlife, wind-swaying undergrowth, regional village sets & PBR material swatches)
 * for direct inspection in `asset-viewer.html`.
 */
export function createWalkableLifeShowcaseAsset(assetId) {
  const geos = getSharedLifeGeometries();
  const group = new THREE.Group();
  const timeUniform = { value: 0.0 };
  const dummyMat = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyEuler = new THREE.Euler();
  const dummyScale = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  let updateFn = (_dt, elapsed) => {
    timeUniform.value = elapsed;
    updateSharedFoliageWindTime(elapsed);
  };

  if (assetId === 'life_beach_crabs') {
    const sandPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.5, 0.1, 32),
      applyCoralSandMaterialTextures(
        new THREE.MeshStandardMaterial({ color: 0xe6d4ae, roughness: 0.9 })
      )
    );
    sandPad.position.y = -0.05;
    sandPad.receiveShadow = true;
    group.add(sandPad);

    const crabMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.55,
    });
    const inst = new THREE.InstancedMesh(geos.crabGeo, crabMat, 5);
    const placements = [
      { x: 0.0, z: 0.0, sc: 1.85, phase: 0.0 },
      { x: -0.65, z: 0.35, sc: 1.5, phase: 1.4 },
      { x: 0.62, z: -0.25, sc: 1.6, phase: 2.7 },
      { x: -0.35, z: -0.58, sc: 1.35, phase: 4.1 },
      { x: 0.45, z: 0.52, sc: 1.45, phase: 5.2 },
    ];
    for (let i = 0; i < placements.length; i += 1) {
      const c = placements[i];
      dummyMat.compose(
        dummyPos.set(c.x, 0.02, c.z),
        dummyQuat.setFromEuler(dummyEuler.set(0, c.phase, 0)),
        dummyScale.setScalar(c.sc)
      );
      inst.setMatrixAt(i, dummyMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox?.();
    inst.computeBoundingSphere?.();
    group.add(inst);

    updateFn = (_dt, elapsed) => {
      for (let i = 0; i < placements.length; i += 1) {
        const c = placements[i];
        const sideShift = Math.sin(elapsed * 1.4 + c.phase) * 0.22;
        const fwdShift = Math.cos(elapsed * 0.9 + c.phase) * 0.08;
        const yaw = c.phase + Math.sin(elapsed * 0.7 + c.phase) * 0.35;
        dummyMat.compose(
          dummyPos.set(c.x + sideShift, 0.02, c.z + fwdShift),
          dummyQuat.setFromEuler(dummyEuler.set(0, yaw, 0)),
          dummyScale.setScalar(c.sc)
        );
        inst.setMatrixAt(i, dummyMat);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
  } else if (assetId === 'life_sea_turtles') {
    const waterPad = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 40),
      new THREE.MeshBasicMaterial({
        color: 0x24d6c2,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    waterPad.rotation.x = -Math.PI * 0.5;
    waterPad.position.y = 0.05;
    group.add(waterPad);

    const g = geos.turtleGeo.clone();
    const animArr = new Float32Array([
      0.0, 2.8, 0.48,
      2.1, 2.5, 0.45,
      4.2, 3.1, 0.5,
    ]);
    g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    const mat = createGpuAnimatedWildlifeMaterial({
      mode: 'turtle',
      timeUniform,
      roughness: 0.45,
    });
    const inst = new THREE.InstancedMesh(g, mat, 3);
    const specs = [
      { x: 0.0, y: 0.14, z: 0.0, yaw: 0.25, sc: 1.35 },
      { x: -1.45, y: 0.09, z: 0.65, yaw: -0.4, sc: 1.1 },
      { x: 1.35, y: 0.11, z: -0.55, yaw: 0.8, sc: 1.0 },
    ];
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i];
      dummyMat.compose(
        dummyPos.set(s.x, s.y, s.z),
        dummyQuat.setFromEuler(dummyEuler.set(0, s.yaw, 0)),
        dummyScale.setScalar(s.sc)
      );
      inst.setMatrixAt(i, dummyMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox?.();
    inst.computeBoundingSphere?.();
    group.add(inst);

    updateFn = (_dt, elapsed) => {
      timeUniform.value = elapsed;
      for (let i = 0; i < specs.length; i += 1) {
        const s = specs[i];
        const bob = Math.sin(elapsed * 1.4 + i * 2.0) * 0.05;
        dummyMat.compose(
          dummyPos.set(s.x, s.y + bob, s.z),
          dummyQuat.setFromEuler(dummyEuler.set(0, s.yaw, Math.sin(elapsed + i) * 0.06)),
          dummyScale.setScalar(s.sc)
        );
        inst.setMatrixAt(i, dummyMat);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
  } else if (assetId === 'life_lagoon_fish') {
    const count = 24;
    const g = geos.fishGeo.clone();
    const animArr = new Float32Array(count * 3);
    const mat = createGpuAnimatedWildlifeMaterial({
      mode: 'fish',
      timeUniform,
      roughness: 0.32,
    });
    const inst = new THREE.InstancedMesh(g, mat, count);
    const colors = [0x2ee0d0, 0xffd23f, 0x3b86ff, 0xff7b3b, 0x62f2b0];
    const fishSpecs = [];
    for (let i = 0; i < count; i += 1) {
      const rad = 0.55 + (i % 5) * 0.36;
      const ang = (i / count) * Math.PI * 2.0;
      const y = 0.25 + (i % 4) * 0.16;
      const spd = 0.65 + (i % 3) * 0.22;
      fishSpecs.push({ rad, ang, y, spd, sc: 1.25 + (i % 3) * 0.22 });
      animArr[i * 3] = i * 0.7;
      animArr[i * 3 + 1] = 11.5;
      animArr[i * 3 + 2] = 0.09;
      inst.setColorAt(i, tmpColor.setHex(colors[i % colors.length]));
    }
    g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    for (let i = 0; i < count; i += 1) {
      const f = fishSpecs[i];
      dummyMat.compose(
        dummyPos.set(Math.cos(f.ang) * f.rad, f.y, Math.sin(f.ang) * f.rad),
        dummyQuat.setFromEuler(dummyEuler.set(0, -f.ang, 0)),
        dummyScale.setScalar(f.sc)
      );
      inst.setMatrixAt(i, dummyMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox?.();
    inst.computeBoundingSphere?.();
    group.add(inst);

    updateFn = (dt, elapsed) => {
      timeUniform.value = elapsed;
      for (let i = 0; i < count; i += 1) {
        const f = fishSpecs[i];
        f.ang += f.spd * dt;
        dummyMat.compose(
          dummyPos.set(
            Math.cos(f.ang) * f.rad,
            f.y + Math.sin(elapsed * 2.2 + i) * 0.05,
            Math.sin(f.ang) * f.rad
          ),
          dummyQuat.setFromEuler(dummyEuler.set(0, -f.ang, 0)),
          dummyScale.setScalar(f.sc)
        );
        inst.setMatrixAt(i, dummyMat);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
  } else if (assetId === 'life_butterflies') {
    const count = 8;
    const g = geos.bfGeo.clone();
    const animArr = new Float32Array(count * 3);
    const mat = createGpuAnimatedWildlifeMaterial({
      mode: 'butterfly',
      timeUniform,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(g, mat, count);
    const colors = [0xff8c24, 0x3dbaff, 0xffe14d, 0xf7f2e2, 0xf2523d, 0x46dca2];
    const bfSpecs = [];
    for (let i = 0; i < count; i += 1) {
      const isHero = i === 0;
      const ang = isHero ? 0.0 : ((i - 1) / (count - 1)) * Math.PI * 2.0;
      const rad = isHero ? 0.0 : 0.48 + ((i - 1) % 3) * 0.24;
      const yBase = isHero ? 0.68 : 0.48 + (i % 4) * 0.18;
      bfSpecs.push({
        isHero,
        ang,
        rad,
        y: yBase,
        spd: isHero ? 0.22 : (0.68 + (i % 3) * 0.24) * (i % 2 === 0 ? 1 : -1),
        freq2: 1.25 + (i % 3) * 0.22,
        phase: i * 1.15,
        sc: isHero ? 2.35 : 1.35 + (i % 2) * 0.28,
        x: isHero ? 0 : Math.cos(ang) * rad,
        z: isHero ? 0 : Math.sin(ang) * rad,
        yaw: isHero ? 0.35 : -ang,
        roll: 0,
      });
      animArr[i * 3] = i * 1.1;
      animArr[i * 3 + 1] = isHero ? 11.5 : 13.0 + (i % 3) * 2.2;
      animArr[i * 3 + 2] = 0.96;
      inst.setColorAt(i, tmpColor.setHex(colors[i % colors.length]));
    }
    g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 3));
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    for (let i = 0; i < count; i += 1) {
      const b = bfSpecs[i];
      dummyMat.compose(
        dummyPos.set(b.x, b.y, b.z),
        dummyQuat.setFromEuler(dummyEuler.set(0.22, b.yaw, 0, 'YXZ')),
        dummyScale.setScalar(b.sc)
      );
      inst.setMatrixAt(i, dummyMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox?.();
    inst.computeBoundingSphere?.();
    group.add(inst);

    updateFn = (dt, elapsed) => {
      timeUniform.value = elapsed;
      const safeDt = Math.max(dt, 0.004);
      for (let i = 0; i < count; i += 1) {
        const b = bfSpecs[i];
        b.ang += b.spd * dt;
        if (b.isHero) {
          // Center hero butterfly gently hovering & turning slightly so anatomy and wing patterns shine up close
          const hx = Math.sin(elapsed * 0.7) * 0.06;
          const hy = b.y + Math.sin(elapsed * 2.6) * 0.08 + Math.sin(elapsed * 5.8) * 0.025;
          const hz = Math.cos(elapsed * 0.55) * 0.05;
          dummyMat.compose(
            dummyPos.set(hx, hy, hz),
            dummyQuat.setFromEuler(
              dummyEuler.set(
                0.24 + Math.sin(elapsed * 2.1) * 0.07,
                0.4 + Math.sin(elapsed * 0.45) * 0.42,
                Math.sin(elapsed * 1.4) * 0.09,
                'YXZ'
              )
            ),
            dummyScale.setScalar(b.sc)
          );
          inst.setMatrixAt(i, dummyMat);
          continue;
        }
        const nx = Math.cos(b.ang) * b.rad + Math.sin(b.ang * 2.1 + b.phase) * 0.08;
        const nz = Math.sin(b.ang * b.freq2 + b.phase) * b.rad * 0.85;
        const ny =
          b.y +
          Math.sin(elapsed * 2.9 + b.phase) * 0.13 +
          Math.sin(elapsed * 6.2 + i) * 0.035;
        const vx = (nx - b.x) / safeDt;
        const vz = (nz - b.z) / safeDt;
        if (Math.hypot(vx, vz) > 0.02) {
          const desiredYaw = Math.atan2(-vx, -vz);
          let dYaw = desiredYaw - b.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2.0;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2.0;
          b.yaw += dYaw * Math.min(1.0, safeDt * 8.0);
          b.roll += (clamp(-dYaw * 0.65, -0.4, 0.4) - b.roll) * Math.min(1.0, safeDt * 6.0);
        }
        b.x = nx;
        b.z = nz;
        dummyMat.compose(
          dummyPos.set(nx, ny, nz),
          dummyQuat.setFromEuler(dummyEuler.set(0.18, b.yaw, b.roll, 'YXZ')),
          dummyScale.setScalar(b.sc)
        );
        inst.setMatrixAt(i, dummyMat);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
  } else if (assetId === 'life_village_animals') {
    const cg = geos.chickenGeo.clone();
    cg.setAttribute(
      'aAnim',
      new THREE.InstancedBufferAttribute(
        new Float32Array([0.0, 4.0, 0.12, 1.8, 3.6, 0.12, 3.5, 4.4, 0.12]),
        3
      )
    );
    const cMat = createGpuAnimatedWildlifeMaterial({
      mode: 'bob',
      timeUniform,
      roughness: 0.78,
    });
    const cInst = new THREE.InstancedMesh(cg, cMat, 3);
    [
      [-0.85, 0.0, 0.35, 0.4, 1.15],
      [-0.25, 0.0, -0.45, -0.6, 1.05],
      [-1.15, 0.0, -0.3, 1.1, 1.1],
    ].forEach(([x, y, z, yaw, sc], i) => {
      dummyMat.compose(
        dummyPos.set(x, y, z),
        dummyQuat.setFromEuler(dummyEuler.set(0, yaw, 0)),
        dummyScale.setScalar(sc)
      );
      cInst.setMatrixAt(i, dummyMat);
    });
    cInst.instanceMatrix.needsUpdate = true;
    cInst.computeBoundingBox?.();
    cInst.computeBoundingSphere?.();
    group.add(cInst);

    const pg = geos.pigGeo.clone();
    pg.setAttribute(
      'aAnim',
      new THREE.InstancedBufferAttribute(
        new Float32Array([0.4, 2.4, 0.09, 2.6, 2.1, 0.08]),
        3
      )
    );
    const pMat = createGpuAnimatedWildlifeMaterial({
      mode: 'bob',
      timeUniform,
      roughness: 0.84,
    });
    const pInst = new THREE.InstancedMesh(pg, pMat, 2);
    [
      [0.65, 0.0, 0.1, -0.35, 1.1],
      [1.25, 0.0, -0.55, 0.8, 0.92],
    ].forEach(([x, y, z, yaw, sc], i) => {
      dummyMat.compose(
        dummyPos.set(x, y, z),
        dummyQuat.setFromEuler(dummyEuler.set(0, yaw, 0)),
        dummyScale.setScalar(sc)
      );
      pInst.setMatrixAt(i, dummyMat);
    });
    pInst.instanceMatrix.needsUpdate = true;
    pInst.computeBoundingBox?.();
    pInst.computeBoundingSphere?.();
    group.add(pInst);
  } else if (assetId === 'life_instanced_seabirds') {
    const birdMat = createGpuAnimatedWildlifeMaterial({
      mode: 'bird',
      timeUniform,
      roughness: 0.68,
    });
    const species = ['white_tern', 'brown_booby', 'red_kura', 'sooty_tern'];
    species.forEach((sp, i) => {
      const g = geos.birdGeoBySpecies[sp].clone();
      g.setAttribute(
        'aAnim',
        new THREE.InstancedBufferAttribute(
          new Float32Array([i * 1.4, 7.6 + i * 0.5, 0.72]),
          3
        )
      );
      const inst = new THREE.InstancedMesh(g, birdMat, 1);
      dummyMat.compose(
        dummyPos.set(-2.4 + i * 1.6, 0.9 + (i % 2) * 0.35, 0.0),
        dummyQuat.setFromEuler(dummyEuler.set(0.05, 0.25, 0)),
        dummyScale.setScalar(1.35)
      );
      inst.setMatrixAt(0, dummyMat);
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingBox?.();
      inst.computeBoundingSphere?.();
      group.add(inst);
    });
  } else if (assetId === 'prop_walkable_undergrowth') {
    const addRow = (geo, pts, hexes, windOpts, side = THREE.DoubleSide) => {
      const mat = enhanceFoliageMaterialWithWind(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, side }),
        windOpts
      );
      const inst = new THREE.InstancedMesh(geo, mat, pts.length);
      pts.forEach(([x, z, yaw, sc], i) => {
        dummyMat.compose(
          dummyPos.set(x, 0, z),
          dummyQuat.setFromEuler(dummyEuler.set(0, yaw, 0)),
          dummyScale.setScalar(sc)
        );
        inst.setMatrixAt(i, dummyMat);
        inst.setColorAt(i, tmpColor.setHex(hexes[i % hexes.length]));
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingBox?.();
      inst.computeBoundingSphere?.();
      group.add(inst);
    };

    addRow(
      geos.grassGeo,
      [
        [-2.8, 0.9, 0.2, 1.2],
        [-2.1, 1.2, 1.1, 1.05],
        [-2.5, 0.2, 2.4, 1.3],
      ],
      [0x3c7d2c, 0x4f9134, 0xb2a14c],
      { swayAmp: 0.075, swayFreq: 2.1, maxHeight: 0.7 }
    );
    addRow(
      geos.fernGeo,
      [
        [-0.9, 0.6, 0.4, 1.2],
        [-0.4, -0.5, 2.0, 1.0],
      ],
      [0x2c7829, 0x3b8c32],
      { swayAmp: 0.085, swayFreq: 1.7, maxHeight: 1.05 }
    );
    addRow(
      geos.bananaGeo,
      [
        [1.1, -0.3, 0.5, 1.1],
        [1.8, 0.7, -0.8, 0.95],
      ],
      [0x2e7a28, 0x4c9a36],
      { swayAmp: 0.11, swayFreq: 1.45, maxHeight: 1.85 }
    );
    const shrubPts = [
      [3.1, 0.4, 0.3, 1.15],
      [2.6, -0.9, 1.8, 0.95],
    ];
    addRow(
      geos.shrubGeo,
      shrubPts,
      [0x265e24, 0x326e2a],
      { swayAmp: 0.035, swayFreq: 1.6, maxHeight: 0.95 },
      THREE.FrontSide
    );
    addRow(
      geos.blossomGeo,
      shrubPts,
      [0xe83b5c, 0xf6c942],
      { swayAmp: 0.035, swayFreq: 1.6, maxHeight: 0.95 },
      THREE.FrontSide
    );
  } else if (assetId === 'prop_walkable_village_set') {
    const styles = ['society', 'atoll', 'marquesan', 'hawaiian'];
    styles.forEach((style, idx) => {
      const sg = geos.hutStyles[style];
      const isAtoll = style === 'atoll';
      const isMarq = style === 'marquesan';
      const isHaw = style === 'hawaiian';
      const xOff = -6.6 + idx * 4.4;
      const hutGrp = new THREE.Group();
      hutGrp.position.set(xOff, 0.55, -1.2);
      hutGrp.add(
        new THREE.Mesh(
          sg.plinthGeo,
          (isAtoll ? applyCoralSandMaterialTextures : applyBasaltMaterialTextures)(
            new THREE.MeshStandardMaterial({
              color: isMarq || isHaw ? 0x3b3835 : isAtoll ? 0xded6c1 : 0x8b7e6a,
              roughness: 0.92,
            })
          )
        ),
        new THREE.Mesh(
          sg.postsGeo,
          applyTimberMaterialTextures(
            new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.86 })
          )
        ),
        new THREE.Mesh(
          sg.wallGeo,
          applyWovenPandanusMaterialTextures(
            new THREE.MeshStandardMaterial({
              color: isMarq ? 0x6f4a2c : isHaw ? 0x91734a : 0x9b774c,
              roughness: 0.86,
            })
          )
        ),
        new THREE.Mesh(
          sg.roofGeo,
          applyThatchMaterialTextures(
            new THREE.MeshStandardMaterial({
              color: isHaw ? 0xb89658 : isMarq ? 0xa97e46 : 0xc69a5b,
              roughness: 0.88,
            })
          )
        )
      );
      group.add(hutGrp);
    });

    // Foreground courtyard mat, fish-drying rack & basalt umu cooking ring
    const matMesh = new THREE.Mesh(
      geos.matGeo,
      applyWovenPandanusMaterialTextures(
        new THREE.MeshStandardMaterial({ color: 0xd8be88, roughness: 0.86 })
      )
    );
    matMesh.position.set(-3.2, 0.0, 2.8);
    group.add(matMesh);

    const rackMesh = new THREE.Mesh(
      geos.dryingRackGeo,
      applyTimberMaterialTextures(
        new THREE.MeshStandardMaterial({ color: 0x5c3a20, roughness: 0.86 })
      )
    );
    rackMesh.position.set(0.2, 0.0, 2.8);
    group.add(rackMesh);

    const umuMesh = new THREE.Mesh(
      geos.umuRingGeo,
      applyBasaltMaterialTextures(
        new THREE.MeshStandardMaterial({ color: 0x353230, roughness: 0.92 })
      )
    );
    umuMesh.position.set(3.4, 0.0, 2.8);
    group.add(umuMesh);
  } else if (assetId === 'prop_pbr_materials_showcase') {
    const swatches = [
      {
        mat: applyCoralSandMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0xe6d4ae, roughness: 0.9 })
        ),
      },
      {
        mat: applyBasaltMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0x3a3735, roughness: 0.9 })
        ),
      },
      {
        mat: applyThatchMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0xc69a5b, roughness: 0.88 })
        ),
      },
      {
        mat: applyTimberMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.84 })
        ),
      },
      {
        mat: applyWovenPandanusMaterialTextures(
          new THREE.MeshStandardMaterial({ color: 0xd8be88, roughness: 0.86 })
        ),
      },
    ];
    const sphereGeo = new THREE.SphereGeometry(0.65, 28, 20);
    const slabGeo = new THREE.BoxGeometry(1.3, 0.25, 1.3);
    swatches.forEach((sw, i) => {
      const x = -3.6 + i * 1.8;
      const sp = new THREE.Mesh(sphereGeo, sw.mat);
      sp.position.set(x, 0.9, 0);
      sp.castShadow = true;
      sp.receiveShadow = true;
      const sl = new THREE.Mesh(slabGeo, sw.mat);
      sl.position.set(x, 0.125, 0);
      sl.receiveShadow = true;
      group.add(sp, sl);
    });
  }

  return { group, update: updateFn };
}
