/**
 * Seamless Procedural PBR Surface Textures for Kavenga (Coral Sand & Volcanic Basalt).
 *
 * Zero-build, deterministic `THREE.DataTexture` generator requiring zero external images
 * and running identically in browsers and headless JavaScriptCore audits.
 *
 * Memory footprint (cached once globally):
 *  - Terrain packed RGBA LUTs (`512x512` sand + `512x512` basalt, mipmapped): ~2.7 MB VRAM
 *  - Prop PBR sets (`256x256` map + bumpMap + roughnessMap for sand & basalt): ~2.0 MB VRAM
 *
 * Supports `?textures=0` URL flag or `setProceduralSurfaceTexturesEnabled(false)` for
 * clean A/B WebGL performance benchmarking.
 */

import * as THREE from 'three';

function readInitialTexturesEnabled() {
  try {
    if (typeof window !== 'undefined' && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      const flag = params.get('textures');
      if (flag === '0' || flag === 'false' || flag === 'off') return false;
      if (flag === '1' || flag === 'true' || flag === 'on') return true;
    }
  } catch {
    // Ignore URL parsing errors in headless runtimes
  }
  return true;
}

let texturesEnabled = readInitialTexturesEnabled();

export function isProceduralSurfaceTexturesEnabled() {
  return texturesEnabled;
}

export function setProceduralSurfaceTexturesEnabled(enabled) {
  texturesEnabled = Boolean(enabled);
}

// ---------------------------------------------------------------------------
// Seamless Periodic 2D Value Noise & Cellular Voronoi Helpers
// ---------------------------------------------------------------------------

function hash2i(ix, iy, seed) {
  let h =
    (Math.imul(ix, 374761393) +
      Math.imul(iy, 668265263) +
      Math.imul(seed, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295.0;
}

function periodicNoise2D(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = x | 0;
  const iy = y | 0;
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3.0 - 2.0 * fx);
  const sy = fy * fy * (3.0 - 2.0 * fy);

  const mask = period - 1;
  const x0 = ix & mask;
  const x1 = (x0 + 1) & mask;
  const y0 = iy & mask;
  const y1 = (y0 + 1) & mask;

  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x1, y0, seed);
  const n01 = hash2i(x0, y1, seed);
  const n11 = hash2i(x1, y1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm2D(u, v, basePeriod, octaves, seed) {
  let sum = 0.0;
  let amp = 0.52;
  let norm = 0.0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * periodicNoise2D(u, v, p, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    p <<= 1;
  }
  return sum / norm;
}

function makeVoronoiTable(cells, seed) {
  const rx = new Float32Array(cells * cells);
  const ry = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy += 1) {
    for (let cx = 0; cx < cells; cx += 1) {
      const idx = cy * cells + cx;
      rx[idx] = hash2i(cx, cy, seed);
      ry[idx] = hash2i(cx, cy, seed + 53);
    }
  }
  return { cells, mask: cells - 1, rx, ry };
}

/**
 * Seamless tileable Worley / Voronoi cell distance using precomputed power-of-2 jitter table.
 */
function sampleVoronoiEdge(u, v, tbl) {
  const cells = tbl.cells;
  const mask = tbl.mask;
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  let f1 = 1e9;
  let f2 = 1e9;
  const rxArr = tbl.rx;
  const ryArr = tbl.ry;
  for (let dy = -1; dy <= 1; dy += 1) {
    const cyRow = ((iy + dy) & mask) * cells;
    for (let dx = -1; dx <= 1; dx += 1) {
      const idx = cyRow + ((ix + dx) & mask);
      const ddx = dx + rxArr[idx] - fx;
      const ddy = dy + ryArr[idx] - fy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) {
        f2 = f1;
        f1 = d2;
      } else if (d2 < f2) {
        f2 = d2;
      }
    }
  }
  return Math.sqrt(f2) - Math.sqrt(f1);
}

function clamp01(v) {
  return v < 0.0 ? 0.0 : v > 1.0 ? 1.0 : v;
}

function configureRepeatingTexture(tex, { isColor = false, repeat = 1 } = {}) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  if (isColor && 'colorSpace' in tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (repeat !== 1) {
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Heightfield -> Packed Terrain LUT (R=albedo, G=roughness, B=nx, A=ny)
// & Standard PBR Prop Texture Sets (map, bumpMap, roughnessMap)
// ---------------------------------------------------------------------------

function buildCoralSandFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;

      // Gentle wind-swept beach ripples warped slightly by low-frequency drift
      const warp = periodicFbm2D(u, v, 4, 3, 101) * 0.42;
      const ripplePhase = (u * 5.0 + v * 2.0 + warp) * Math.PI * 2.0;
      const ripple = 0.5 + 0.5 * Math.sin(ripplePhase + 0.25 * Math.sin(ripplePhase));

      // Medium coral-sand dunes & fine crushed-shell granulation
      const med = periodicFbm2D(u, v, 8, 3, 211);
      const grain = periodicNoise2D(u, v, 64, 307);
      const micro = hash2i(x, y, 409);

      // Occasional tiny bright crushed-coral / shell glint flecks
      const shellSpark = micro > 0.945 ? (micro - 0.945) / 0.055 : 0.0;
      const darkSpec = micro < 0.045 ? (0.045 - micro) / 0.045 : 0.0;

      const h = clamp01(0.46 * ripple + 0.30 * med + 0.16 * grain + 0.08 * micro);
      // Neutral-bright albedo multiplier centered near ~0.96 so vertex/material sand hue stays true
      const alb = clamp01(
        0.90 + 0.08 * ripple + 0.06 * (med - 0.5) + 0.05 * (grain - 0.5) + 0.08 * shellSpark - 0.07 * darkSpec
      );
      const rgh = clamp01(0.90 - 0.06 * ripple - 0.26 * shellSpark + 0.05 * (grain - 0.5));

      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = rgh;
    }
  }
  return { albedo, height, rough };
}

function buildBasaltFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const tblBig = makeVoronoiTable(8, 601);
  const tblSub = makeVoronoiTable(16, 709);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;

      // Angular columnar/fractured basalt planes via tileable Voronoi + fBM strata
      const warpU = u + (periodicNoise2D(u, v, 4, 503) - 0.5) * 0.065;
      const warpV = v + (periodicNoise2D(u, v, 4, 557) - 0.5) * 0.065;
      const edgeBig = sampleVoronoiEdge(warpU, warpV, tblBig);
      const edgeSub = sampleVoronoiEdge(u, v, tblSub);

      const crackBig = clamp01(edgeBig / 0.14);
      const crackSub = clamp01(edgeSub / 0.18);
      const cracks = Math.min(crackBig, 0.35 + 0.65 * crackSub);

      // Horizontal volcanic cooling strata + vesicular lava gas pores
      const strata = periodicFbm2D(u, v, 8, 2, 811);
      const grit = periodicFbm2D(u, v, 16, 2, 907);
      const poreNoise = periodicNoise2D(u, v, 32, 991);
      const pore = poreNoise < 0.18 ? (0.18 - poreNoise) / 0.18 : 0.0;
      const mineralSpark = hash2i(x, y, 1031) > 0.96 ? 1.0 : 0.0;

      const h = clamp01(
        0.48 * cracks + 0.24 * strata + 0.22 * grit - 0.22 * pore
      );
      // Darker crevices & pores, subtle lighter mineral ridges (neutral multiplier ~0.92 avg)
      const alb = clamp01(
        0.74 + 0.22 * cracks + 0.12 * (strata - 0.5) + 0.10 * (grit - 0.5) - 0.20 * pore + 0.09 * mineralSpark
      );
      const rgh = clamp01(
        0.88 - 0.12 * (1.0 - cracks) * 0.25 - 0.14 * mineralSpark + 0.08 * pore + 0.07 * (grit - 0.5)
      );

      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = rgh;
    }
  }
  return { albedo, height, rough };
}

function buildGrassTurfFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const tblClump = makeVoronoiTable(16, 1151);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;

      // Soft organic meadow patchiness so large grassy hills never look uniform
      const patch = periodicFbm2D(u, v, 4, 3, 1201);

      // Tight tufted grass clumps via domain-warped tileable Voronoi
      const warpU = u + (periodicNoise2D(u, v, 8, 1237) - 0.5) * 0.045;
      const warpV = v + (periodicNoise2D(u, v, 8, 1279) - 0.5) * 0.045;
      const clumpEdge = sampleVoronoiEdge(warpU, warpV, tblClump);
      const clump = clamp01(clumpEdge / 0.16);

      // Multi-angle crisp grass-blade strands (integer period shears wrap seamlessly)
      const uA = (u + v * 0.25) % 1.0;
      const vB = (v + u * 0.25) % 1.0;
      const uC = (u + v * 0.5) % 1.0;
      const vC = (v - u * 0.25 + 1.0) % 1.0;
      const bladeA = periodicNoise2D(uA, v, 64, 1301);
      const bladeB = periodicNoise2D(u, vB, 64, 1367);
      const bladeFine = periodicNoise2D(uC, vC, 128, 1423);
      const blade = 0.40 * bladeA + 0.36 * bladeB + 0.24 * bladeFine;

      const micro = hash2i(x, y, 1489);
      const soilGap = clump < 0.28 && blade < 0.42 ? (0.28 - clump) / 0.28 : 0.0;
      const tipGlint = blade > 0.68 ? (blade - 0.68) / 0.32 : 0.0;

      const h = clamp01(
        0.22 * patch + 0.28 * clump + 0.38 * blade + 0.12 * micro - 0.16 * soilGap
      );
      // Neutral-centered (~0.94 avg) so each island's biome grass hue stays authentic
      const alb = clamp01(
        0.78 +
          0.14 * patch +
          0.12 * clump +
          0.16 * (blade - 0.5) +
          0.10 * tipGlint -
          0.18 * soilGap +
          0.05 * (micro - 0.5)
      );
      // Matte shadowed soil crevices (~0.94) vs slightly waxy sunlit blade tips (~0.66)
      const rgh = clamp01(
        0.88 + 0.06 * soilGap - 0.18 * tipGlint - 0.05 * (blade - 0.5)
      );

      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = rgh;
    }
  }
  return { albedo, height, rough };
}

function packTerrainTexture(size, fields, slopeStrength) {
  const { albedo, height, rough } = fields;
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;

  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const idx = y * size + x;
      const dst = idx * 4;

      const dx = (height[y * size + xp] - height[y * size + xm]) * slopeStrength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * slopeStrength;

      data[dst] = Math.round(clamp01(albedo[idx]) * 255);
      data[dst + 1] = Math.round(clamp01(rough[idx]) * 255);
      data[dst + 2] = Math.round(clamp01(dx * 0.5 + 0.5) * 255);
      data[dst + 3] = Math.round(clamp01(dy * 0.5 + 0.5) * 255);
    }
  }

  return configureRepeatingTexture(
    new THREE.DataTexture(data, size, size, THREE.RGBAFormat),
    { isColor: false }
  );
}

function buildPropPbrSet(size, fields, tintRgb = [1.0, 1.0, 1.0]) {
  const { albedo, height, rough } = fields;
  const mapData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let i = 0; i < size * size; i += 1) {
    const dst = i * 4;
    const a = albedo[i];
    mapData[dst] = Math.round(clamp01(a * tintRgb[0]) * 255);
    mapData[dst + 1] = Math.round(clamp01(a * tintRgb[1]) * 255);
    mapData[dst + 2] = Math.round(clamp01(a * tintRgb[2]) * 255);
    mapData[dst + 3] = 255;

    const hByte = Math.round(clamp01(height[i]) * 255);
    bumpData[dst] = hByte;
    bumpData[dst + 1] = hByte;
    bumpData[dst + 2] = hByte;
    bumpData[dst + 3] = 255;

    const rByte = Math.round(clamp01(rough[i]) * 255);
    roughData[dst] = rByte;
    roughData[dst + 1] = rByte;
    roughData[dst + 2] = rByte;
    roughData[dst + 3] = 255;
  }

  return {
    map: configureRepeatingTexture(
      new THREE.DataTexture(mapData, size, size, THREE.RGBAFormat),
      { isColor: true }
    ),
    bumpMap: configureRepeatingTexture(
      new THREE.DataTexture(bumpData, size, size, THREE.RGBAFormat),
      { isColor: false }
    ),
    roughnessMap: configureRepeatingTexture(
      new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat),
      { isColor: false }
    ),
  };
}

function buildThatchFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    // 6 overlapping horizontal thatch tiers
    const tierFrac = (v * 6.0) % 1.0;
    const tierShadow = Math.min(1.0, tierFrac / 0.18);
    const tierRidge = 1.0 - tierFrac * 0.55;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      const strawA = periodicNoise2D(u, v * 0.25, 64, 1103);
      const strawB = periodicNoise2D(u, v * 0.5, 32, 1217);
      const bundle = periodicNoise2D(u, v, 8, 1301);
      const h = clamp01(0.42 * tierRidge + 0.34 * strawA + 0.16 * strawB + 0.08 * bundle);
      const alb = clamp01(
        (0.76 + 0.22 * tierShadow) *
          (0.86 + 0.18 * (strawA - 0.5) + 0.12 * (strawB - 0.5) + 0.08 * (bundle - 0.5))
      );
      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = clamp01(0.88 + 0.08 * (1.0 - strawA));
    }
  }
  return { albedo, height, rough };
}

function buildTimberFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      const warp = periodicNoise2D(u, v, 4, 1409) * 0.12;
      const rings = 0.5 + 0.5 * Math.sin(((u * 12.0 + warp * 8.0) % 1.0) * Math.PI * 2.0);
      const fiber = periodicNoise2D(u, v * 0.25, 64, 1511);
      const plankSeam = Math.min(1.0, (((u * 4.0) % 1.0) / 0.05));
      const h = clamp01(0.45 * rings + 0.35 * fiber + 0.2 * plankSeam);
      const alb = clamp01((0.84 + 0.16 * plankSeam) * (0.82 + 0.18 * rings + 0.12 * (fiber - 0.5)));
      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = clamp01(0.74 + 0.16 * (1.0 - rings));
    }
  }
  return { albedo, height, rough };
}

function buildWovenPandanusFields(size) {
  const albedo = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      // Diagonal plaited lauhala herringbone weave (8x8 periodic)
      const du = (u + v) * 8.0;
      const dv = (u - v + 2.0) * 8.0;
      const cu = Math.floor(du);
      const cv = Math.floor(dv);
      const fu = du - cu;
      const fv = dv - cv;
      const overA = ((cu + cv) & 1) === 0;
      const stripArch = overA ? Math.sin(fu * Math.PI) : Math.sin(fv * Math.PI);
      const crossGap = overA ? Math.sin(fv * Math.PI) : Math.sin(fu * Math.PI);
      const fiber = periodicNoise2D(u, v, 32, 1607);
      const h = clamp01(0.65 * stripArch + 0.2 * crossGap + 0.15 * fiber);
      const alb = clamp01(0.78 + 0.22 * stripArch + 0.08 * (fiber - 0.5) + (overA ? 0.03 : -0.03));
      albedo[idx] = alb;
      height[idx] = h;
      rough[idx] = clamp01(0.84 - 0.08 * stripArch);
    }
  }
  return { albedo, height, rough };
}

const TEXTURE_SIZE = 256;
let cachedFields = null;
let cachedTerrainTextures = null;
let cachedPropSets = null;
let cachedVillagePropSets = null;

// Shared wind uniform updated once per frame by WalkableIslandScene (0 CPU cost per plant)
export const SHARED_FOLIAGE_WIND_UNIFORMS = {
  uWindTime: { value: 0.0 },
};

export function updateSharedFoliageWindTime(elapsedSec) {
  SHARED_FOLIAGE_WIND_UNIFORMS.uWindTime.value = elapsedSec;
}

function getSharedFields() {
  if (!cachedFields) {
    cachedFields = {
      sand: buildCoralSandFields(TEXTURE_SIZE),
      basalt: buildBasaltFields(TEXTURE_SIZE),
      grass: buildGrassTurfFields(TEXTURE_SIZE),
    };
  }
  return cachedFields;
}

export function getTerrainPackedTextures() {
  if (cachedTerrainTextures) return cachedTerrainTextures;
  const { sand, basalt, grass } = getSharedFields();
  cachedTerrainTextures = {
    sandPacked: packTerrainTexture(TEXTURE_SIZE, sand, 3.2),
    basaltPacked: packTerrainTexture(TEXTURE_SIZE, basalt, 5.2),
    grassPacked: packTerrainTexture(TEXTURE_SIZE, grass, 4.6),
  };
  return cachedTerrainTextures;
}

export function getSurfacePropTextureSets() {
  if (cachedPropSets) return cachedPropSets;
  const { sand, basalt } = getSharedFields();
  cachedPropSets = {
    coralSand: buildPropPbrSet(TEXTURE_SIZE, sand, [1.0, 0.99, 0.96]),
    basalt: buildPropPbrSet(TEXTURE_SIZE, basalt, [0.98, 0.99, 1.0]),
  };
  return cachedPropSets;
}

export function getVillagePropTextureSets() {
  if (cachedVillagePropSets) return cachedVillagePropSets;
  cachedVillagePropSets = {
    thatch: buildPropPbrSet(TEXTURE_SIZE, buildThatchFields(TEXTURE_SIZE), [1.0, 0.98, 0.92]),
    timber: buildPropPbrSet(TEXTURE_SIZE, buildTimberFields(TEXTURE_SIZE), [1.0, 0.97, 0.94]),
    wovenPandanus: buildPropPbrSet(TEXTURE_SIZE, buildWovenPandanusFields(TEXTURE_SIZE), [1.0, 0.98, 0.93]),
  };
  return cachedVillagePropSets;
}

export function applyThatchMaterialTextures(mat, { bumpScale = 0.34 } = {}) {
  if (!texturesEnabled || !mat || !mat.isMeshStandardMaterial) return mat;
  const set = getVillagePropTextureSets().thatch;
  mat.map = set.map;
  mat.bumpMap = set.bumpMap;
  mat.bumpScale = bumpScale;
  mat.roughnessMap = set.roughnessMap;
  mat.userData.hasProceduralTexture = 'thatch';
  mat.needsUpdate = true;
  return mat;
}

export function applyTimberMaterialTextures(mat, { bumpScale = 0.26 } = {}) {
  if (!texturesEnabled || !mat || !mat.isMeshStandardMaterial) return mat;
  const set = getVillagePropTextureSets().timber;
  mat.map = set.map;
  mat.bumpMap = set.bumpMap;
  mat.bumpScale = bumpScale;
  mat.roughnessMap = set.roughnessMap;
  mat.userData.hasProceduralTexture = 'timber';
  mat.needsUpdate = true;
  return mat;
}

export function applyWovenPandanusMaterialTextures(mat, { bumpScale = 0.22 } = {}) {
  if (!texturesEnabled || !mat || !mat.isMeshStandardMaterial) return mat;
  const set = getVillagePropTextureSets().wovenPandanus;
  mat.map = set.map;
  mat.bumpMap = set.bumpMap;
  mat.bumpScale = bumpScale;
  mat.roughnessMap = set.roughnessMap;
  mat.userData.hasProceduralTexture = 'wovenPandanus';
  mat.needsUpdate = true;
  return mat;
}

/**
 * Adds zero-CPU-cost GPU trade-wind sway to instanced or static foliage materials.
 * Uses instance world translation (when USE_INSTANCING is enabled) for per-plant phase.
 */
export function enhanceFoliageMaterialWithWind(
  mat,
  { swayAmp = 0.09, swayFreq = 1.85, maxHeight = 1.4 } = {}
) {
  if (
    !mat ||
    (!mat.isMeshStandardMaterial && !mat.isMeshLambertMaterial) ||
    mat.userData?.hasWindSway
  ) {
    return mat;
  }
  mat.userData.hasWindSway = true;
  // Pass sway params via uniform so ALL foliage types share ONE compiled WebGL program!
  const windParamsUniform = {
    value: new THREE.Vector3(swayAmp, swayFreq, Math.max(0.05, maxHeight)),
  };
  mat.customProgramCacheKey = () => 'kavenga_foliage_wind_v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = SHARED_FOLIAGE_WIND_UNIFORMS.uWindTime;
    shader.uniforms.uWindParams = windParamsUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform vec3 uWindParams;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        {
          float kvAmp = uWindParams.x;
          float kvFreq = uWindParams.y;
          float kvMaxH = uWindParams.z;
          float kvH = clamp(position.y / kvMaxH, 0.0, 1.0);
          float kvBend = kvH * kvH;
          #ifdef USE_INSTANCING
            float kvPhase = instanceMatrix[3].x * 0.27 + instanceMatrix[3].z * 0.31;
          #else
            float kvPhase = position.x * 0.27 + position.z * 0.31;
          #endif
          float kvGust = sin(uWindTime * kvFreq + kvPhase)
            + 0.35 * sin(uWindTime * (kvFreq * 1.93) + kvPhase * 1.7);
          transformed.x += kvGust * kvAmp * kvBend;
          transformed.z += kvGust * (kvAmp * 0.55) * kvBend;
        }
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Applies tileable procedural Coral Sand PBR maps (`map`, `bumpMap`, `roughnessMap`)
 * to a `MeshStandardMaterial` while preserving its base color tint.
 */
export function applyCoralSandMaterialTextures(
  mat,
  { bumpScale = 0.22 } = {}
) {
  if (!texturesEnabled || !mat || !mat.isMeshStandardMaterial) return mat;
  const set = getSurfacePropTextureSets().coralSand;
  mat.map = set.map;
  mat.bumpMap = set.bumpMap;
  mat.bumpScale = bumpScale;
  mat.roughnessMap = set.roughnessMap;
  mat.userData.hasProceduralTexture = 'coralSand';
  mat.needsUpdate = true;
  return mat;
}

/**
 * Applies tileable procedural Volcanic Basalt PBR maps (`map`, `bumpMap`, `roughnessMap`)
 * to a `MeshStandardMaterial` while preserving its base color tint.
 */
export function applyBasaltMaterialTextures(
  mat,
  { bumpScale = 0.42 } = {}
) {
  if (!texturesEnabled || !mat || !mat.isMeshStandardMaterial) return mat;
  const set = getSurfacePropTextureSets().basalt;
  mat.map = set.map;
  mat.bumpMap = set.bumpMap;
  mat.bumpScale = bumpScale;
  mat.roughnessMap = set.roughnessMap;
  mat.userData.hasProceduralTexture = 'basalt';
  mat.needsUpdate = true;
  return mat;
}

/**
 * Enhances an island terrain `MeshStandardMaterial({ vertexColors: true })` with
 * seamless world-space procedural Coral Sand (beaches/sandbars) and triplanar
 * Volcanic Basalt (cliffs/lava ridges/rocky faces) albedo, normal relief, and roughness
 * using 2 shared packed `512x512` textures with zero extra draw calls.
 */
export function enhanceTerrainMaterialWithSandAndBasalt(terrainMat) {
  if (
    !texturesEnabled ||
    !terrainMat ||
    !terrainMat.isMeshStandardMaterial ||
    terrainMat.userData?.hasTerrainDetailSplat
  ) {
    return terrainMat;
  }

  const { sandPacked, basaltPacked, grassPacked } = getTerrainPackedTextures();
  terrainMat.userData.hasTerrainDetailSplat = true;
  terrainMat.customProgramCacheKey = () => 'kavenga_terrain_sand_basalt_grass_v2';

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSandPacked = { value: sandPacked };
    shader.uniforms.uBasaltPacked = { value: basaltPacked };
    shader.uniforms.uGrassPacked = { value: grassPacked };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vTerrainLocalPos;
        varying vec3 vTerrainLocalNrm;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vTerrainLocalPos = position;
        vTerrainLocalNrm = normalize(objectNormal);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uSandPacked;
        uniform sampler2D uBasaltPacked;
        uniform sampler2D uGrassPacked;
        varying vec3 vTerrainLocalPos;
        varying vec3 vTerrainLocalNrm;
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float kvTerrainRoughOut = -1.0;
        vec2 kvTerrainSlope = vec2(0.0);
        {
          vec3 kvN = normalize(vTerrainLocalNrm);
          vec3 kvAbsN = abs(kvN);
          float kvSlopeFlat = clamp(kvN.y, 0.0, 1.0);

          // Classify terrain surface cleanly from vertex color + slope (linear RGB):
          // - Coral Sand: flat/gentle dry beaches & sandbars (warm bright non-green)
          // - Volcanic Basalt: steep cliffs OR dark neutral lava/basalt fields
          float kvLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          float kvGreenDom = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
          float kvWarmSand =
            smoothstep(0.04, -0.02, kvGreenDom) *
            smoothstep(0.22, 0.42, kvLuma) *
            smoothstep(0.04, 0.16, diffuseColor.r - diffuseColor.b * 0.85) *
            smoothstep(0.58, 0.84, kvSlopeFlat) *
            smoothstep(-0.25, 0.35, vTerrainLocalPos.y);

          float kvSteepRock = smoothstep(0.76, 0.42, kvSlopeFlat);
          float kvDarkLava =
            smoothstep(0.22, 0.06, kvLuma) *
            smoothstep(0.03, -0.01, kvGreenDom) *
            smoothstep(-0.2, 0.5, vTerrainLocalPos.y);
          float kvBasaltWeight = clamp(
            max(kvSteepRock * smoothstep(0.08, -0.02, kvGreenDom), kvDarkLava),
            0.0,
            1.0
          ) * (1.0 - kvWarmSand * 0.85);

          float kvDetailFade = 1.0 - smoothstep(140.0, 340.0, length(vViewPosition));

          if (kvWarmSand > 0.02 && kvDetailFade > 0.01) {
            vec2 sandUv = vTerrainLocalPos.xz * 0.18;
            vec4 sandTex = texture2D(uSandPacked, sandUv);
            float w = kvWarmSand * kvDetailFade;
            float albMod = mix(1.0, 0.78 + sandTex.r * 0.42, w);
            diffuseColor.rgb *= albMod;
            kvTerrainRoughOut = mix(0.86, sandTex.g, w);
            kvTerrainSlope += (sandTex.ba * 2.0 - 1.0) * (0.28 * w);
          }

          if (kvBasaltWeight > 0.02 && kvDetailFade > 0.01) {
            // Seamless 2-axis triplanar sampling so sheer volcanic cliffs never stretch
            vec3 triW = pow(kvAbsN, vec3(3.0));
            triW /= max(0.0001, triW.x + triW.y + triW.z);
            vec4 bXZ = texture2D(uBasaltPacked, vTerrainLocalPos.xz * 0.14);
            vec4 bXY = texture2D(uBasaltPacked, vTerrainLocalPos.xy * 0.14);
            vec4 bZY = texture2D(uBasaltPacked, vTerrainLocalPos.zy * 0.14);
            vec4 basaltTex = bXZ * triW.y + bXY * triW.z + bZY * triW.x;
            float w = kvBasaltWeight * kvDetailFade;
            float albMod = mix(1.0, 0.66 + basaltTex.r * 0.58, w);
            diffuseColor.rgb *= albMod;
            kvTerrainRoughOut = kvTerrainRoughOut < 0.0
              ? mix(0.86, basaltTex.g, w)
              : mix(kvTerrainRoughOut, basaltTex.g, w);
            kvTerrainSlope += (basaltTex.ba * 2.0 - 1.0) * (0.46 * w);
          }

          // Lush Turf Grass: green-dominant walkable hills, meadows & coastal lawns
          float kvGrassWeight =
            smoothstep(0.004, 0.055, kvGreenDom) *
            smoothstep(0.30, 0.62, kvSlopeFlat) *
            smoothstep(-0.10, 0.30, vTerrainLocalPos.y) *
            (1.0 - kvWarmSand) *
            (1.0 - kvBasaltWeight * 0.85);

          if (kvGrassWeight > 0.02 && kvDetailFade > 0.01) {
            // Dual-scale world-space turf sampling eliminates tiling on wide grassy hills
            vec4 gFine = texture2D(uGrassPacked, vTerrainLocalPos.xz * 0.34);
            vec4 gMacro = texture2D(uGrassPacked, vTerrainLocalPos.xz * 0.075);
            float w = kvGrassWeight * kvDetailFade;
            float grassAlb = mix(gFine.r, gMacro.r, 0.30);
            vec3 turfTint = mix(vec3(0.95, 0.99, 0.94), vec3(1.06, 1.04, 0.92), gMacro.r);
            diffuseColor.rgb *= mix(vec3(1.0), turfTint * (0.68 + grassAlb * 0.56), w);
            float grassRough = mix(gFine.g, gMacro.g, 0.25);
            kvTerrainRoughOut = kvTerrainRoughOut < 0.0
              ? mix(0.88, grassRough, w)
              : mix(kvTerrainRoughOut, grassRough, w);
            kvTerrainSlope += (gFine.ba * 2.0 - 1.0) * (0.42 * w);
          }
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        if (kvTerrainRoughOut >= 0.0) {
          roughnessFactor = clamp(kvTerrainRoughOut, 0.45, 0.98);
        }
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #include <normal_fragment_maps>
        if (abs(kvTerrainSlope.x) + abs(kvTerrainSlope.y) > 0.001) {
          // Perturb view-space normal with crisp surface grain/strata micro-relief
          vec3 kvUp = abs(normal.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 kvT = normalize(cross(kvUp, normal));
          vec3 kvB = cross(normal, kvT);
          normal = normalize(normal + kvT * kvTerrainSlope.x + kvB * kvTerrainSlope.y);
        }
        `
      );
  };
  terrainMat.needsUpdate = true;
  return terrainMat;
}
