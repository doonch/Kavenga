/**
 * Procedural Animated Breaking-Surf & Shoreline Beach-Swash Shader System
 * for all 17 canonical 3D islands in Kavenga: Songs of the Star Path.
 *
 * Layer 1 — Animated 3D Breaking Reef & Cliff Surf Ribbons (`createBreakingSurfShaderMaterial`):
 *   - Drives 2 overlapping wave trains marching inward across barrier reefs & volcanic cliffs
 *   - Physical 3D rolling crest lift in vertex shader, tapering cleanly to 0 at reef pass mouths
 *   - Windward vs. leeward intensity modulation tied to each basin's trade-swell direction
 *   - Shoaling turquoise swell face -> frothy cellular white-water break -> lacy receding wash
 *
 * Layer 2 — Terrain-Conforming Shoreline Swash Overlay (`buildShoreSwashOverlay`):
 *   - Automatically extracts near-waterline triangles from each island's canonical terrain mesh
 *   - Animates gentle translucent beach swash creeping up & receding across sandy coves and motu
 *     islets, plus frothy rock-splash surge on steep basalt cliff bases (zero z-fighting)
 *
 * Zero external textures, zero bundler dependencies, Three.js r170 compatible.
 */

import * as THREE from 'three';

const BREAKING_SURF_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aOutward;
  attribute float aEndTaper;

  uniform float uTime;
  uniform vec2 uSwellFromLocal;
  uniform float uCrestHeight;
  uniform float uIntensity;
  uniform float uWaveSpeed;

  varying vec2 vUv;
  varying vec2 vLocalXZ;
  varying float vEndTaper;
  varying float vWindward;
  varying float vBreakPulse;
  varying float vSecondaryPulse;

  void main() {
    vec3 pos = position;
    vUv = uv;
    vLocalXZ = pos.xz;

    float taper = clamp(aEndTaper, 0.0, 1.0);
    vEndTaper = taper;

    vec2 outDir = length(aOutward) > 0.01
      ? normalize(aOutward)
      : normalize(pos.xz + vec2(1e-4, 0.0));
    float windward = 0.5 + 0.5 * dot(outDir, uSwellFromLocal);
    vWindward = windward;

    // Organic along-shore phase stagger so waves peel naturally along reefs & cliffs
    float peel =
      sin(uv.x * 0.036 + 0.65) * 0.34 +
      sin(uv.x * 0.082 - 1.15) * 0.16 +
      cos(uv.x * 0.019 + 2.1) * 0.22;

    // uv.y = 1.0 (outer seaward approach) -> 0.0 (inner lagoon/cliff edge)
    // Increasing uTime pushes constant phase inward from uv.y = 1 -> 0
    float p1 = fract(uTime * uWaveSpeed + uv.y * 0.88 + peel * 0.24);
    float p2 = fract(uTime * (uWaveSpeed * 1.29) + uv.y * 0.82 - peel * 0.28 + 0.47);

    // Sharp asymmetric wave hump peaking at phase ~ 0.56
    float w1 = pow(max(0.0, sin(p1 * 3.14159265)), 2.5);
    float w2 = pow(max(0.0, sin(p2 * 3.14159265)), 2.8);

    // Crest lift peaks in the shoaling/breaking middle band and feathers cleanly to 0 at edges
    float edgeFeather = smoothstep(0.0, 0.28, uv.y) * (1.0 - smoothstep(0.78, 1.0, uv.y));
    float energy = mix(0.46, 1.22, windward) * uIntensity * taper;
    float lift = (w1 * 0.72 + w2 * 0.34) * uCrestHeight * energy * edgeFeather;

    pos.y += lift;

    vBreakPulse = w1;
    vSecondaryPulse = w2;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const BREAKING_SURF_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uDaylight;
  uniform float uTwilight;
  uniform float uOpacity;
  uniform float uIntensity;
  uniform float uWaveSpeed;
  uniform float uIsCliff;

  varying vec2 vUv;
  varying vec2 vLocalXZ;
  varying float vEndTaper;
  varying float vWindward;
  varying float vBreakPulse;
  varying float vSecondaryPulse;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 567.21));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm2(vec2 p) {
    return noise2(p) * 0.65 + noise2(p * 2.13 + vec2(7.1, 3.4)) * 0.35;
  }

  void main() {
    float v = vUv.y; // 0 = inner lagoon/cliff, 1 = outer seaward edge
    float taper = smoothstep(0.0, 0.16, vEndTaper);
    float energy = mix(0.55, 1.18, vWindward) * uIntensity;

    // Perturb radial coordinate slightly with organic coastline foam noise
    float coastJitter = fbm2(vec2(vUv.x * 0.14, v * 2.2 + uTime * 0.12)) - 0.5;
    float vWarp = clamp(v + coastJitter * 0.14, 0.0, 1.0);

    // Cellular seafoam texture scrolling gently inward with breaking water
    vec2 foamUvA = vec2(vUv.x * 0.32, v * 3.8 + uTime * (uWaveSpeed * 2.6));
    vec2 foamUvB = vec2(vUv.x * 0.68 + 4.3, v * 6.4 + uTime * (uWaveSpeed * 1.45));
    float cellA = fbm2(foamUvA);
    float cellB = noise2(foamUvB);
    float lace = smoothstep(0.30, 0.76, cellA * 0.65 + cellB * 0.35);

    // 1. Two crisp breaking white-water crest lines marching inward across the break zone
    float peel =
      sin(vUv.x * 0.036 + 0.65) * 0.34 +
      sin(vUv.x * 0.082 - 1.15) * 0.16 +
      cos(vUv.x * 0.019 + 2.1) * 0.22;
    float p1 = fract(uTime * uWaveSpeed + vWarp * 0.88 + peel * 0.24);
    float p2 = fract(uTime * (uWaveSpeed * 1.29) + vWarp * 0.82 - peel * 0.28 + 0.47);

    // Crisp leading lip + softer turbulent wash tail behind each wave
    float lip1 = smoothstep(0.36, 0.56, p1) * (1.0 - smoothstep(0.58, 0.84, p1));
    float lip2 = smoothstep(0.38, 0.58, p2) * (1.0 - smoothstep(0.60, 0.82, p2));
    float breakZone = smoothstep(0.06, 0.30, vWarp) * (1.0 - smoothstep(0.64, 0.96, vWarp));
    float breakerFoam = (lip1 * 0.92 + lip2 * 0.52) * breakZone * (0.62 + 0.48 * lace);

    // 2. Persistent aerated reef-crest / cliff-base white-water wash that pulses gently
    float washBand = smoothstep(0.02, 0.24, vWarp) * (1.0 - smoothstep(0.28, 0.68, vWarp));
    float washLace = washBand * smoothstep(0.36, 0.78, cellA * 0.55 + cellB * 0.45) * (0.48 + 0.32 * vBreakPulse);

    // 3. Outer turquoise shoaling swell face before the crest trips into foam
    float shoalBand = smoothstep(0.42, 0.70, vWarp) * (1.0 - smoothstep(0.78, 1.0, vWarp));
    float shoalMask = shoalBand * (0.28 + 0.48 * vBreakPulse) * (1.0 - 0.55 * uIsCliff);

    // Soft feathered outer & inner borders so ribbon geometry edges are completely invisible
    float borderFade = smoothstep(0.0, 0.12, v) * (1.0 - smoothstep(0.84, 1.0, v));
    float foamStrength = clamp((breakerFoam * 1.15 + washLace * 0.82) * energy, 0.0, 1.0);
    float totalAlpha = clamp((foamStrength + shoalMask * 0.52 * energy) * borderFade * taper, 0.0, 0.94);

    if (totalAlpha < 0.01) discard;

    // Day / twilight / moonlit foam & turquoise subsurface palette
    vec3 shoalNight = vec3(0.06, 0.24, 0.34);
    vec3 shoalDay = vec3(0.16, 0.72, 0.76);
    vec3 shoalCol = mix(shoalNight, shoalDay, uDaylight);

    vec3 foamNight = vec3(0.46, 0.60, 0.74);
    vec3 foamDay = vec3(0.95, 0.985, 1.0);
    vec3 foamCol = mix(foamNight, foamDay, 0.22 + 0.78 * uDaylight);
    foamCol = mix(foamCol, vec3(1.0, 0.84, 0.70), uTwilight * 0.34);

    float foamBlend = smoothstep(0.10, 0.58, foamStrength);
    vec3 col = mix(shoalCol, foamCol, foamBlend);

    gl_FragColor = vec4(col, totalAlpha * uOpacity);
  }
`;

const SHORE_SWASH_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vLocalNormal;

  void main() {
    vLocalPos = position;
    vLocalNormal = normalize(normal);
    // Lift subtly along +Y and normal to guarantee zero z-fighting with terrain & lagoonDisc
    vec3 displaced = position + vec3(0.0, 0.026, 0.0) + vLocalNormal * 0.018;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const SHORE_SWASH_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaterlineY;
  uniform float uDaylight;
  uniform float uTwilight;
  uniform float uOpacity;
  uniform float uSwashReach;
  uniform float uSwashSpeed;
  uniform vec2 uSwellFromLocal;

  varying vec3 vLocalPos;
  varying vec3 vLocalNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 567.21));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float h = vLocalPos.y - uWaterlineY;
    if (h < -0.45 || h > uSwashReach + 0.38) discard;

    vec2 outDir = normalize(vLocalPos.xz + vec2(1e-4, 0.0));
    float windward = 0.5 + 0.5 * dot(outDir, uSwellFromLocal);
    float ang = atan(vLocalPos.z, vLocalPos.x);

    // Gentle staggered shoreline rhythm so swash laps naturally along curved coves
    float phaseOffset =
      sin(ang * 4.0 + 0.5) * 0.85 +
      cos(vLocalPos.x * 0.075 - vLocalPos.z * 0.065) * 0.65;
    float cyc = uTime * uSwashSpeed + phaseOffset;
    // Asymmetric surge: quicker run-up, gentler linger & slide-back
    float s = 0.5 + 0.5 * sin(cyc + 0.22 * sin(cyc));
    float s2 = 0.5 + 0.5 * sin(cyc * 1.43 + 2.1);

    float localReach = uSwashReach * mix(0.68, 1.15, windward);
    float runUp = -0.02 + localReach * (0.28 + 0.72 * s);

    // Fine cellular sand-foam lace
    float nFine = noise2(vLocalPos.xz * 1.35 + vec2(uTime * 0.14, -uTime * 0.11));
    float nCoarse = noise2(vLocalPos.xz * 0.42 - vec2(uTime * 0.08, uTime * 0.09));
    float lace = smoothstep(0.28, 0.78, nFine * 0.6 + nCoarse * 0.4);

    // Distinguish gentle sandy beaches (vLocalNormal.y > 0.52) from steeper rocky shore/cliffs
    float beachMask = smoothstep(0.42, 0.66, vLocalNormal.y);

    // Sandy beach swash: thin bright foam lip at h ~ runUp + subtle milky wash below + faint wet sand above
    float jitterH = h + (nCoarse - 0.5) * 0.08;
    float lipDist = abs(jitterH - runUp);
    float beachLip = (1.0 - smoothstep(0.012, 0.085, lipDist)) * (0.55 + 0.45 * lace);
    float beachFilm =
      (1.0 - smoothstep(runUp - 0.05, runUp + 0.02, jitterH)) *
      smoothstep(-0.34, 0.02, jitterH) *
      (0.18 + 0.34 * lace) *
      (0.55 + 0.45 * s);
    float beachFoam = clamp(beachLip * 0.92 + beachFilm * 0.68, 0.0, 0.86);

    // Subtle darkened damp-sand sheen just above the receding swash lip
    float wetBand =
      smoothstep(runUp - 0.01, runUp + 0.05, jitterH) *
      (1.0 - smoothstep(runUp + 0.04, max(runUp + 0.08, localReach + 0.16), jitterH)) *
      (1.0 - s * 0.55) *
      beachMask;

    // Rocky cliff-base splash: frothy surge band pulsing vertically against basalt
    float rockSurge = -0.05 + localReach * (0.45 + 0.75 * (0.65 * s + 0.35 * s2));
    float rockSplash =
      (1.0 - smoothstep(rockSurge - 0.06, rockSurge + 0.14, jitterH)) *
      smoothstep(-0.36, -0.04, jitterH) *
      (0.45 + 0.55 * lace);

    float foamAmt = mix(rockSplash * 0.82, beachFoam, beachMask);
    float wetAlpha = wetBand * 0.24 * (0.35 + 0.65 * uDaylight);
    float outAlpha = clamp(max(foamAmt, wetAlpha), 0.0, 0.88);
    if (outAlpha < 0.012) discard;

    vec3 foamNight = vec3(0.44, 0.58, 0.72);
    vec3 foamDay = vec3(0.94, 0.985, 1.0);
    vec3 foamCol = mix(foamNight, foamDay, 0.24 + 0.76 * uDaylight);
    foamCol = mix(foamCol, vec3(1.0, 0.85, 0.70), uTwilight * 0.30);

    vec3 wetTint = vec3(0.06, 0.16, 0.20);
    float foamWeight = clamp(foamAmt / max(0.02, outAlpha), 0.0, 1.0);
    vec3 col = mix(wetTint, foamCol, foamWeight);

    gl_FragColor = vec4(col, outAlpha * uOpacity);
  }
`;

/**
 * Creates a tracked animated GLSL breaking-surf ShaderMaterial for outer barrier-reef
 * and rocky volcanic cliff surf ribbons.
 */
export function createBreakingSurfShaderMaterial(
  trackMat,
  {
    style = 'reef', // 'reef' | 'cliff'
    baseOpacity = 0.92,
    crestHeight = null,
    intensity = null,
    waveSpeed = null,
  } = {}
) {
  const isCliff = style === 'cliff';
  const mat = new THREE.ShaderMaterial({
    vertexShader: BREAKING_SURF_VERTEX_SHADER,
    fragmentShader: BREAKING_SURF_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 1.25 }, // Flattering mid-break default for static 2D thumbnails
      uDaylight: { value: 0.96 },
      uTwilight: { value: 0.12 },
      uOpacity: { value: baseOpacity },
      uSwellFromLocal: { value: new THREE.Vector2(0.7, 0.7) },
      uCrestHeight: { value: crestHeight ?? (isCliff ? 0.76 : 0.52) },
      uIntensity: { value: intensity ?? (isCliff ? 1.08 : 0.95) },
      uWaveSpeed: { value: waveSpeed ?? (isCliff ? 0.19 : 0.16) },
      uIsCliff: { value: isCliff ? 1.0 : 0.0 },
    },
  });
  mat.userData.isSurfShader = true;
  mat.userData.baseOpacity = baseOpacity;
  if (typeof trackMat === 'function') {
    return trackMat(mat, baseOpacity);
  }
  return mat;
}

/**
 * Builds an animated UV-mapped breaking-surf ribbon around a circular/arc cliff coast
 * (used for reefless volcanic cliff collars & offshore Motu sea stacks).
 */
export function buildCircularBreakingSurfGeometry({
  radius,
  startRad = 0.0,
  endRad = Math.PI * 2.0,
  innerHalfWidth = 1.1,
  outerHalfWidth = 5.2,
  yBase = 0.14,
  segs = 56,
  taperEnds = true,
  radialModFn = null,
} = {}) {
  const positions = [];
  const uvs = [];
  const outwards = [];
  const endTapers = [];
  const indices = [];

  const span = endRad - startRad;
  const closed = !taperEnds && Math.abs(Math.abs(span) - Math.PI * 2.0) < 0.02;
  const radialSteps = 3; // 4 cross-section vertices: v = 0, 0.33, 0.67, 1.0
  const stride = radialSteps + 1;
  let arcDist = 0.0;
  let prevX = null;
  let prevZ = null;

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const th = startRad + span * t;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const rMid = radius + (radialModFn ? radialModFn(th) : 0.0);
    const mx = rMid * c;
    const mz = rMid * s;
    if (prevX !== null) {
      arcDist += Math.hypot(mx - prevX, mz - prevZ);
    }
    prevX = mx;
    prevZ = mz;

    const endTaper = closed
      ? 1.0
      : Math.sin(Math.min(1.0, Math.min(t, 1.0 - t) / 0.08) * Math.PI * 0.5);

    const rInner = rMid - innerHalfWidth;
    const rOuter = rMid + outerHalfWidth;

    for (let k = 0; k <= radialSteps; k += 1) {
      const v = k / radialSteps; // 0 = inner cliff/lagoon, 1 = outer seaward edge
      const rk = rInner + (rOuter - rInner) * v;
      const archY = yBase + Math.sin(v * Math.PI) * 0.12 * endTaper;
      positions.push(rk * c, archY, rk * s);
      uvs.push(arcDist, v);
      outwards.push(c, s);
      endTapers.push(endTaper);
    }

    if (i < segs) {
      const b0 = i * stride;
      const b1 = (i + 1) * stride;
      for (let q = 0; q < radialSteps; q += 1) {
        indices.push(b0 + q, b1 + q, b0 + q + 1);
        indices.push(b0 + q + 1, b1 + q, b1 + q + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aOutward', new THREE.Float32BufferAttribute(outwards, 2));
  geo.setAttribute('aEndTaper', new THREE.Float32BufferAttribute(endTapers, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Inspects a canonical island assembly to detect its visual waterline elevation
 * (matching `lagoonDisc.position.y` on barrier-reef/atoll islands, or `0.04m` on reefless islands).
 */
function detectIslandVisualWaterline(assemblyGroup) {
  let maxLagoonY = null;
  assemblyGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.userData?.isSurfEffect) return;
    const mat = obj.material;
    // Detect horizontal translucent lagoon/bay water discs placed at y in [0.14, 0.28]
    if (
      mat.isMeshBasicMaterial &&
      mat.transparent &&
      mat.depthWrite === false &&
      obj.position.y >= 0.14 &&
      obj.position.y <= 0.28
    ) {
      const bb = obj.geometry?.boundingBox || (obj.geometry?.computeBoundingBox(), obj.geometry?.boundingBox);
      if (bb && bb.max.y - bb.min.y < 0.08 && bb.max.x - bb.min.x > 40.0) {
        if (maxLagoonY === null || obj.position.y > maxLagoonY) {
          maxLagoonY = obj.position.y;
        }
      }
    }
  });
  return {
    waterlineY: maxLagoonY !== null ? maxLagoonY : 0.04,
    hasLagoon: maxLagoonY !== null,
  };
}

/**
 * Extracts near-waterline triangles from an island's canonical terrain mesh to render
 * exact, terrain-conforming animated shoreline beach swash & rocky splash foam.
 *
 * Intentionally omits any `color` attribute and `walkableSurface` flag so walkable
 * heightgrid baking and raycasting skip it automatically.
 */
export function buildShoreSwashOverlay(assemblyGroup, materials) {
  let terrainMesh = null;
  let maxVerts = 0;

  assemblyGroup.traverse((obj) => {
    if (
      obj.isMesh &&
      obj.geometry?.index &&
      obj.geometry?.getAttribute('color') &&
      !obj.userData?.isSurfEffect
    ) {
      const cnt = obj.geometry.getAttribute('position').count;
      if (cnt > maxVerts) {
        maxVerts = cnt;
        terrainMesh = obj;
      }
    }
  });

  if (!terrainMesh) return null;

  const { waterlineY, hasLagoon } = detectIslandVisualWaterline(assemblyGroup);
  const swashReach = hasLagoon ? 0.34 : 0.56;
  const minBandY = waterlineY - 0.08;
  const maxBandY = waterlineY + swashReach + 0.42;

  const posAttr = terrainMesh.geometry.getAttribute('position');
  let normAttr = terrainMesh.geometry.getAttribute('normal');
  if (!normAttr) {
    terrainMesh.geometry.computeVertexNormals();
    normAttr = terrainMesh.geometry.getAttribute('normal');
  }
  const idxArr = terrainMesh.geometry.index.array;

  const outPositions = [];
  const outNormals = [];

  for (let t = 0; t + 2 < idxArr.length; t += 3) {
    const i0 = idxArr[t];
    const i1 = idxArr[t + 1];
    const i2 = idxArr[t + 2];
    const y0 = posAttr.getY(i0);
    const y1 = posAttr.getY(i1);
    const y2 = posAttr.getY(i2);
    const triMinY = Math.min(y0, y1, y2);
    const triMaxY = Math.max(y0, y1, y2);
    if (triMaxY < minBandY || triMinY > maxBandY) continue;

    for (const idx of [i0, i1, i2]) {
      outPositions.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
      outNormals.push(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx));
    }
  }

  if (outPositions.length < 9) return null;

  const swashGeo = new THREE.BufferGeometry();
  swashGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(outPositions, 3)
  );
  swashGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(outNormals, 3)
  );

  const baseOpacity = 0.88;
  const swashMat = new THREE.ShaderMaterial({
    vertexShader: SHORE_SWASH_VERTEX_SHADER,
    fragmentShader: SHORE_SWASH_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: { value: 1.25 },
      uWaterlineY: { value: waterlineY },
      uDaylight: { value: 0.96 },
      uTwilight: { value: 0.12 },
      uOpacity: { value: baseOpacity },
      uSwashReach: { value: swashReach },
      uSwashSpeed: { value: hasLagoon ? 0.96 : 1.28 },
      uSwellFromLocal: { value: new THREE.Vector2(0.7, 0.7) },
    },
  });
  swashMat.userData.isSurfShader = true;
  swashMat.userData.baseOpacity = baseOpacity;
  if (Array.isArray(materials)) {
    materials.push(swashMat);
  }

  const swashMesh = new THREE.Mesh(swashGeo, swashMat);
  swashMesh.userData.isSurfEffect = true;
  swashMesh.renderOrder = 2;
  // Mount under terrainMesh's parent with identical local transform so coordinates align 1:1
  swashMesh.position.copy(terrainMesh.position);
  swashMesh.rotation.copy(terrainMesh.rotation);
  swashMesh.scale.copy(terrainMesh.scale);
  (terrainMesh.parent || assemblyGroup).add(swashMesh);

  return { mesh: swashMesh, material: swashMat, waterlineY, hasLagoon };
}

/**
 * Attaches the shoreline swash overlay and wraps `assembly.update(...)` so every
 * detailed island assembly automatically animates its breaking surf & beach swash
 * across Shore Diorama, Walkable Island mode, and Sea Approach.
 */
export function enhanceIslandAssemblyWithLivingSurf(
  assembly,
  { approachRotY = -Math.PI * 0.5, defaultSwellFromAz = 135.0 } = {}
) {
  if (!assembly?.group || assembly._surfEnhanced) return assembly;
  assembly._surfEnhanced = true;

  const swashInfo = buildShoreSwashOverlay(assembly.group, assembly.materials);
  const hasLagoon = Boolean(swashInfo?.hasLagoon);

  // Measure the true outer reef/coast radius from built meshes so OceanRenderer
  // keeps the inner lagoon glassy while rolling refracted swells right up to the breakers.
  let measuredOuterR = 72.0;
  assembly.group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    if (obj.userData?.isSurfEffect || obj.material?.userData?.isSurfShader) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        const px = obj.position.x || 0.0;
        const pz = obj.position.z || 0.0;
        const sx = Math.abs(obj.scale.x || 1.0);
        const sz = Math.abs(obj.scale.z || 1.0);
        const maxX = Math.max(Math.abs(px + bb.min.x * sx), Math.abs(px + bb.max.x * sx));
        const maxZ = Math.max(Math.abs(pz + bb.min.z * sz), Math.abs(pz + bb.max.z * sz));
        measuredOuterR = Math.max(measuredOuterR, Math.max(maxX, maxZ));
      }
    }
  });
  assembly.outerCalmRadiusM = Math.max(62.0, measuredOuterR + 4.0);
  assembly.isReeflessCliff = !hasLagoon;

  const surfMaterials = [];
  if (Array.isArray(assembly.materials)) {
    for (const mat of assembly.materials) {
      if (mat?.userData?.isSurfShader && mat.uniforms) {
        surfMaterials.push(mat);
      }
    }
  }
  assembly.group.traverse((obj) => {
    if (
      obj.isMesh &&
      obj.material?.userData?.isSurfShader &&
      !surfMaterials.includes(obj.material)
    ) {
      surfMaterials.push(obj.material);
      if (
        Array.isArray(assembly.materials) &&
        !assembly.materials.includes(obj.material)
      ) {
        assembly.materials.push(obj.material);
      }
    }
  });

  const prevUpdate = assembly.update;
  assembly.update = (elapsedSec, opts = {}) => {
    if (typeof prevUpdate === 'function') {
      prevUpdate(elapsedSec, opts);
    }
    if (surfMaterials.length === 0) return;

    const daylight = opts.daylight ?? 0.92;
    const twilight = opts.twilight ?? 0.14;
    const alpha = opts.alpha ?? 1.0;
    const swellFromAzDeg = opts.swellFromAz ?? defaultSwellFromAz;

    // Convert world swell-arrival direction (heading=0 shore frame: sin(az), -cos(az))
    // into the island assembly's local XZ space (undoing approachRotY around +Y).
    const azRad = (swellFromAzDeg * Math.PI) / 180.0;
    const wx = Math.sin(azRad);
    const wz = -Math.cos(azRad);
    const c = Math.cos(approachRotY);
    const s = Math.sin(approachRotY);
    // Inverse of Y-rotation (+rotY maps x' = c*x + s*z, z' = -s*x + c*z)
    const lx = c * wx - s * wz;
    const lz = s * wx + c * wz;

    for (let i = 0; i < surfMaterials.length; i += 1) {
      const mat = surfMaterials[i];
      const u = mat.uniforms;
      u.uTime.value = elapsedSec;
      u.uDaylight.value = daylight;
      u.uTwilight.value = twilight;
      if (u.uSwellFromLocal) {
        u.uSwellFromLocal.value.set(lx, lz);
      }
      if (u.uOpacity) {
        const base = mat.userData?.baseOpacity ?? 0.9;
        u.uOpacity.value = base * alpha;
      }
    }
  };

  return assembly;
}
