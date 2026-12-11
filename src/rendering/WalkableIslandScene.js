/**
 * Optional 3D Walkable Island Scene & Character Controller for Kavenga: Songs of the Star Path.
 *
 * Mounts the EXACT canonical 3D island assembly (`IslandTerrainBuilder`) seen from the ocean,
 * in `map.html`, in `asset-viewer.html`, and in the Shore Diorama Stage — guaranteeing a single
 * unified 3D island model everywhere in the game.
 *
 * Rasterizes the canonical terrain mesh's triangles into a fast `Float32Array` heightmap on
 * entry so the articulated barefoot wayfinder walks smoothly across the real beaches, bluffs,
 * bays, and Moai terraces with proximity POI detection and third-person camera follow.
 */

import * as THREE from 'three';
import {
  computeAdaptiveFovDeg,
  computeSailVariantColors,
  Difficulty,
  wrapDeg180,
} from '../core/gameConstants.js';
import { ISLANDS } from '../data/islandsData.js';
import {
  RAIATEA_WALKABLE_SPEC,
  getWalkableIslandSpec,
} from '../data/walkableIslandsData.js';
import {
  TRADE_CLOUD_VARIANT_KEYS,
  createSculptedCloudMesh,
  updateCloudMaterialUniforms,
} from './CloudSculptBuilder.js';
import {
  applyDetailedIslandAlpha,
  createDetailedIslandAssembly,
  getIslandApproachOrientationRad,
} from './IslandTerrainBuilder.js';
import { optimizeStaticAssemblyMeshes } from './IslandSculptToolkit.js';
import {
  applyBasaltMaterialTextures,
  applyCoralSandMaterialTextures,
  applyTimberMaterialTextures,
  applyWovenPandanusMaterialTextures,
  updateSharedFoliageWindTime,
} from './ProceduralTextures.js';
import { buildWalkableIslandLife } from './WalkableIslandLifeBuilder.js';
import {
  createCarvedStandingStoneGroup,
  createKukuiTorchGroup,
  createPandanusSailFrameGroup,
  createSailDyeVatsCluster,
  makeStoneRockGeometry,
} from './IslandPropsBuilder.js';
import { animateCrewCharacterRig } from './CrewCharacterBuilder.js';
import {
  animatePlayerCharacterAshore,
  createElderFemaleRig,
  createPlayerCharacterRig,
} from './PlayerCharacterBuilder.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v) {
  return Math.max(0.0, Math.min(1.0, v));
}

function smoothstep(e0, e1, x) {
  if (Math.abs(e1 - e0) < 1e-6) return x >= e1 ? 1.0 : 0.0;
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3.0 - 2.0 * t);
}

export class WalkableIslandScene {
  constructor(scene, vakaRenderer, labelLayerEl, worldCues = null) {
    this.scene = scene;
    this.vakaRenderer = vakaRenderer;
    this.labelLayerEl = labelLayerEl;
    this.worldCues = worldCues;
    this.spec = RAIATEA_WALKABLE_SPEC;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    this.active = false;
    this.gridHalfSpan = 115.0;
    this.gridN = 200;
    this.heightGrid = new Float32Array((this.gridN + 1) * (this.gridN + 1));

    // Player ashore state
    this.playerPos = new THREE.Vector3(
      this.spec.initialSpawn.x,
      0.0,
      this.spec.initialSpawn.z
    );
    this.playerYawRad = this.spec.initialSpawn.facingYawRad;
    this.walkAmount = 0.0;
    this.stridePhase = 0.0;
    this.playerRigs = {};
    this.activePlayerRig = null;

    // Third-person island camera orbit state
    this.camYawRad = 0.24;
    this.camPitchRad = 0.31;
    this.camDist = 10.2;
    this.camTarget = new THREE.Vector3();
    this.camDesiredPos = new THREE.Vector3();
    this._isOrbitDragging = false;
    this._orbitPointerId = null;
    this._canvasPointers = new Map();
    this._pinchDist = 0.0;
    this._lastPtr = { x: 0, y: 0 };

    this.obstacles = [];
    this.walkableDecks = [];
    this.poiVisuals = {};
    this.poiBadgeEls = {};
    this.activePoi = null;
    this.torchFlames = [];
    this.lagoonTerns = [];
    this.npcEntries = [];
    this.peakCloudMat = null;
    this.islandPeakPos = new THREE.Vector3(0, 60.0, 0);
    this.marchingClouds = [];
    this._marchWindYawRad = 0.52;
    this.builtIslandId = null;
    this.islandLife = null;
    this.resolvedMooredCanoe = null;
    this._trailSamples = [];
    this._shoreSunDir = new THREE.Vector3(0.4, 0.72, -0.55).normalize();
    this._projTmp = new THREE.Vector3();

    this._buildPlayerGroup();
    this._bindCameraPointerOrbit();
  }

  _clearCurrentIslandContent() {
    if (this.islandLife) {
      this.islandLife.dispose?.();
      this.islandLife = null;
    }
    for (let i = this.root.children.length - 1; i >= 0; i -= 1) {
      const child = this.root.children[i];
      if (child !== this.playerGroup) {
        child.traverse?.((obj) => {
          if (!child.userData?.sharedGeometries && obj.geometry) {
            obj.geometry.dispose?.();
          }
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m?.dispose?.();
          } else if (obj.material) {
            obj.material.dispose?.();
          }
        });
        this.root.remove(child);
      }
    }
    for (const el of Object.values(this.poiBadgeEls)) {
      el.remove?.();
    }
    this.poiVisuals = {};
    this.poiBadgeEls = {};
    this.torchFlames = [];
    this.lagoonTerns = [];
    this.birdPerchSpots = [];
    this.npcEntries = [];
    this.obstacles = [];
    this.walkableDecks = [];
    this.peakCloudMat = null;
    this.marchingClouds = [];
    this.dyeBannerMat = null;
    this.detailedAssembly = null;
    this.resolvedMooredCanoe = null;
    this._trailSamples = [];
  }

  _bakeHeightGridFromCanonicalAssembly(assemblyGroup) {
    const N = this.gridN;
    const stride = N + 1;
    const half = this.gridHalfSpan;
    const span = half * 2.0;
    const invStep = N / span;
    const step = span / N;

    this.heightGrid.fill(-4.0);
    assemblyGroup.updateMatrixWorld(true);

    // Find the primary vertex-colored terrain mesh plus any tagged walkable platform slabs
    // (marae/heiau courtyards, ahu terraces, timber piers)
    let terrainMesh = null;
    let maxVerts = 0;
    const walkableSurfaces = [];
    assemblyGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.getAttribute('position')) return;
      if (obj.userData?.walkableSurface) {
        walkableSurfaces.push(obj);
      }
      if (obj.geometry?.index && obj.geometry?.getAttribute('color')) {
        const cnt = obj.geometry.getAttribute('position').count;
        if (cnt > maxVerts) {
          maxVerts = cnt;
          terrainMesh = obj;
        }
      }
    });

    if (!terrainMesh) return;

    let highestY = -Infinity;
    let highestX = 0.0;
    let highestZ = 0.0;

    const rasterizeMesh = (mesh, edgePad = -1e-4, trackPeak = false) => {
      const posAttr = mesh.geometry.getAttribute('position');
      const idxAttr = mesh.geometry.index;
      const mw = mesh.matrixWorld.elements;
      const vCount = posAttr.count;

      const wx = new Float32Array(vCount);
      const wy = new Float32Array(vCount);
      const wz = new Float32Array(vCount);

      for (let i = 0; i < vCount; i += 1) {
        const lx = posAttr.getX(i);
        const ly = posAttr.getY(i);
        const lz = posAttr.getZ(i);
        wx[i] = mw[0] * lx + mw[4] * ly + mw[8] * lz + mw[12];
        wy[i] = mw[1] * lx + mw[5] * ly + mw[9] * lz + mw[13];
        wz[i] = mw[2] * lx + mw[6] * ly + mw[10] * lz + mw[14];
        if (trackPeak && wy[i] > highestY) {
          highestY = wy[i];
          highestX = wx[i];
          highestZ = wz[i];
        }
      }

      const idxArr = idxAttr ? idxAttr.array : null;
      const triCount = idxArr ? idxArr.length : vCount;
      for (let t = 0; t + 2 < triCount; t += 3) {
        const i0 = idxArr ? idxArr[t] : t;
        const i1 = idxArr ? idxArr[t + 1] : t + 1;
        const i2 = idxArr ? idxArr[t + 2] : t + 2;
        const x0 = wx[i0];
        const y0 = wy[i0];
        const z0 = wz[i0];
        const x1 = wx[i1];
        const y1 = wy[i1];
        const z1 = wz[i1];
        const x2 = wx[i2];
        const y2 = wy[i2];
        const z2 = wz[i2];

        const denom = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
        if (Math.abs(denom) < 1e-6) continue;
        const invDenom = 1.0 / denom;

        const minX = Math.min(x0, x1, x2);
        const maxX = Math.max(x0, x1, x2);
        const minZ = Math.min(z0, z1, z2);
        const maxZ = Math.max(z0, z1, z2);

        const gx0 = Math.max(0, Math.floor((minX + half) * invStep));
        const gx1 = Math.min(N, Math.ceil((maxX + half) * invStep));
        const gz0 = Math.max(0, Math.floor((minZ + half) * invStep));
        const gz1 = Math.min(N, Math.ceil((maxZ + half) * invStep));

        for (let gz = gz0; gz <= gz1; gz += 1) {
          const pz = -half + gz * step;
          for (let gx = gx0; gx <= gx1; gx += 1) {
            const px = -half + gx * step;
            const w0 =
              ((z1 - z2) * (px - x2) + (x2 - x1) * (pz - z2)) * invDenom;
            const w1 =
              ((z2 - z0) * (px - x2) + (x0 - x2) * (pz - z2)) * invDenom;
            const w2 = 1.0 - w0 - w1;
            if (w0 >= edgePad && w1 >= edgePad && w2 >= edgePad) {
              const py = w0 * y0 + w1 * y1 + w2 * y2;
              const cell = gz * stride + gx;
              if (py > this.heightGrid[cell]) {
                this.heightGrid[cell] = py;
              }
            }
          }
        }
      }
    };

    rasterizeMesh(terrainMesh, -1e-4, true);
    this.islandPeakPos.set(
      highestX,
      Number.isFinite(highestY) ? Math.max(0.0, highestY) : 60.0,
      highestZ
    );
    for (const surfaceMesh of walkableSurfaces) {
      if (surfaceMesh !== terrainMesh) {
        rasterizeMesh(surfaceMesh, -0.02);
      }
    }

    // Fill any single-cell polar pinhole (e.g. r=0.04m center of polar terrain meshes)
    for (let gz = 1; gz < N; gz += 1) {
      for (let gx = 1; gx < N; gx += 1) {
        const cell = gz * stride + gx;
        if (this.heightGrid[cell] > -3.99) continue;
        const n0 = this.heightGrid[cell - 1];
        const n1 = this.heightGrid[cell + 1];
        const n2 = this.heightGrid[cell - stride];
        const n3 = this.heightGrid[cell + stride];
        if (n0 > 0 && n1 > 0 && n2 > 0 && n3 > 0) {
          this.heightGrid[cell] = (n0 + n1 + n2 + n3) * 0.25;
        }
      }
    }
  }

  _loadIsland(islandId) {
    const resolvedId = getWalkableIslandSpec(islandId) ? islandId : 'raiatea';
    if (this.builtIslandId === resolvedId) return;

    this._clearCurrentIslandContent();
    this.spec = getWalkableIslandSpec(resolvedId) || RAIATEA_WALKABLE_SPEC;
    this.gridHalfSpan = this.spec.gridHalfSpan || 115.0;
    const desiredGridN = this.spec.gridN || 200;
    if (desiredGridN !== this.gridN) {
      this.gridN = desiredGridN;
      this.heightGrid = new Float32Array((desiredGridN + 1) * (desiredGridN + 1));
    }
    this.builtIslandId = resolvedId;

    const scale = this.spec.canonicalScale ?? 1.55;
    const islDef = ISLANDS[resolvedId];

    // 1. Mount the exact canonical 3D island assembly (same model as ocean & Shore Diorama!)
    const asm = createDetailedIslandAssembly(resolvedId);
    this.detailedAssembly = asm;
    applyDetailedIslandAlpha(asm, 1.0);
    asm.group.rotation.y = getIslandApproachOrientationRad(resolvedId);
    asm.group.scale.setScalar(scale);
    // Limit shadow receiving to primary ground terrain & walkable stone/timber platforms
    // rather than every palm frond, distant reef, or rock (prevents shadow-shader explosion!)
    asm.group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (
        obj.userData?.isSurfEffect ||
        mat?.isShaderMaterial ||
        mat?.isMeshBasicMaterial ||
        mat?.transparent
      ) {
        return;
      }
      const isGroundOrPlatform =
        Boolean(obj.userData?.walkableSurface) ||
        Boolean(mat?.userData?.hasTerrainDetailSplat);
      obj.receiveShadow = isGroundOrPlatform;
    });
    this.root.add(asm.group);

    // 2. Bake walkable ground heightmap directly from canonical terrain triangles
    this._bakeHeightGridFromCanonicalAssembly(asm.group);
    this._registerCanonicalWalkableDecks(asm.group, asm.group.rotation.y, scale);

    // 2b. Resolve a 100%-unobstructed open-water mooring for the full 16.4m x 6.0m Vaka
    //     so neither prow, stern, nor crossbeam ever clips into sand, cliffs, reefs, or piers
    this.resolvedMooredCanoe = this._resolveClearMooredCanoePose(asm.group);

    // 3. Crown island with its stationary peak cumulus 30m above the island's true high point
    let peakCloudMesh = null;
    if (islDef?.hasPeakCloud) {
      const peakSculpt = createSculptedCloudMesh('peak', { opacity: 0.95 });
      peakSculpt.mesh.userData.sharedGeometries = true;
      peakSculpt.mesh.position.set(
        this.islandPeakPos.x,
        this.islandPeakPos.y + 30.0,
        this.islandPeakPos.z
      );
      peakSculpt.mesh.scale.setScalar(1.2);
      this.peakCloudMat = peakSculpt.material;
      peakCloudMesh = peakSculpt.mesh;
      this.root.add(peakSculpt.mesh);
    }

    // 3b. Spawn 4 (< 5) random drifting trade-wind marching clouds around the island
    this._spawnMarchingClouds(4);

    // 4. Add subtle diegetic POI threshold rings, teaching sand circle, NPCs & lagoon terns
    this._buildPoiMarkersAndAshoreProps(resolvedId);

    // 4a. Register solid world-space colliders for all canonical island structures (huts, Moai, sheds, etc.)
    this._registerCanonicalStructureColliders(asm.group, asm.group.rotation.y, scale);

    // 4b. Mount Walk-Only Living Island Layer (Phases 1-3: instanced flora, village huts, GPU wildlife)
    const lifeSpec = this.resolvedMooredCanoe
      ? { ...this.spec, mooredCanoe: this.resolvedMooredCanoe }
      : this.spec;
    this.islandLife = buildWalkableIslandLife({
      islandId: resolvedId,
      islDef,
      spec: lifeSpec,
      detailedAssembly: asm,
      getGroundHeight: (x, z) => this.getGroundHeight(x, z),
      obstacles: this.obstacles,
      birdPerchSpots: this.birdPerchSpots,
      trailSamples: this._trailSamples,
    });
    this.root.add(this.islandLife.group);

    // 5. Batch static ashore props (summit stone steps, kerbs, torch poles, standing stones, huts/frames)
    const walkExclude = new Set(
      [
        this.playerGroup,
        asm.group,
        this.islandLife.group,
        peakCloudMesh,
        ...this.marchingClouds.map((mc) => mc.mesh),
        ...this.npcEntries.map((npc) => npc.rig?.root),
        ...this.lagoonTerns.map((lt) => lt.entry?.root),
        ...this.torchFlames.map((tf) => tf.mesh),
        ...Object.values(this.poiVisuals).map((pv) => pv.group),
      ].filter(Boolean)
    );
    optimizeStaticAssemblyMeshes(this.root, {
      skipTerrainMesh: false,
      excludeSet: walkExclude,
      recordPropBoxes: false,
    });

    this._buildPoiWorldLabels();
  }

  _buildSummitStonePath(islandId, basaltMat, coralStoneMat, addKukuiTorch) {
    const trailSpecs = {
      raiatea: {
        waypoints: [
          new THREE.Vector3(24.0, 0, 68.0),
          new THREE.Vector3(34.5, 0, 56.0),
          new THREE.Vector3(34.0, 0, 40.0),
          new THREE.Vector3(25.0, 0, 26.5),
          new THREE.Vector3(14.5, 0, 15.0),
          new THREE.Vector3(4.2, 0, 5.8),
        ],
        steps: 44,
        torches: [
          [25.6, 66.5],
          [35.6, 40.5],
          [15.8, 14.5],
        ],
      },
      tahaa: {
        waypoints: [
          new THREE.Vector3(28.0, 0, 50.0),
          new THREE.Vector3(31.5, 0, 40.0),
          new THREE.Vector3(26.5, 0, 29.0),
          new THREE.Vector3(17.5, 0, 19.5),
          new THREE.Vector3(9.5, 0, 11.2),
          new THREE.Vector3(4.0, 0, 5.2),
        ],
        steps: 42,
        torches: [
          [29.4, 49.0],
          [27.8, 29.2],
          [10.8, 11.8],
        ],
      },
      huahine: {
        waypoints: [
          new THREE.Vector3(31.5, 0, 47.0),
          new THREE.Vector3(41.5, 0, 34.5),
          new THREE.Vector3(51.5, 0, 19.5),
          new THREE.Vector3(60.5, 0, 6.0),
          new THREE.Vector3(63.5, 0, 0.8),
        ],
        steps: 52,
        torches: [
          [34.5, 42.5],
          [50.0, 21.0],
          [62.0, 3.2],
        ],
      },
      moorea: {
        waypoints: [
          new THREE.Vector3(18.0, 0, 42.5),
          new THREE.Vector3(22.0, 0, 18.0),
          new THREE.Vector3(22.5, 0, -6.0),
          new THREE.Vector3(21.0, 0, -28.0),
          new THREE.Vector3(19.0, 0, -45.5),
        ],
        steps: 68,
        torches: [
          [20.0, 34.0],
          [22.2, 2.0],
          [20.4, -36.0],
        ],
      },
      maupiti: {
        waypoints: [
          new THREE.Vector3(19.0, 0, 42.0),
          new THREE.Vector3(34.0, 0, 38.0),
          new THREE.Vector3(47.0, 0, 29.0),
          new THREE.Vector3(38.0, 0, 18.0),
        ],
        steps: 38,
        torches: [
          [26.5, 40.5],
          [41.5, 34.5],
          [43.5, 22.5],
        ],
      },
      nuku_hiva: {
        waypoints: [
          new THREE.Vector3(-18.0, 0, 44.0),
          new THREE.Vector3(-30.0, 0, 56.0),
          new THREE.Vector3(-42.0, 0, 60.0),
          new THREE.Vector3(-51.0, 0, 49.0),
        ],
        steps: 40,
        torches: [
          [-24.0, 50.5],
          [-36.0, 58.5],
          [-47.0, 54.0],
        ],
      },
      ua_pou: {
        waypoints: [
          new THREE.Vector3(-14.0, 0, 46.0),
          new THREE.Vector3(-22.0, 0, 56.0),
          new THREE.Vector3(-27.5, 0, 61.5),
        ],
        steps: 24,
        torches: [
          [-18.0, 51.5],
          [-25.5, 59.0],
        ],
      },
      hiva_oa: {
        waypoints: [
          new THREE.Vector3(-14.0, 0, 42.0),
          new THREE.Vector3(-24.0, 0, 34.0),
          new THREE.Vector3(-35.0, 0, 29.0),
          new THREE.Vector3(-31.0, 0, 25.0),
        ],
        steps: 32,
        torches: [
          [-19.0, 38.5],
          [-29.5, 31.5],
        ],
      },
      fatu_hiva: {
        waypoints: [
          new THREE.Vector3(-20.0, 0, 48.0),
          new THREE.Vector3(-34.0, 0, 44.0),
          new THREE.Vector3(-46.0, 0, 36.0),
          new THREE.Vector3(-44.0, 0, 33.5),
        ],
        steps: 34,
        torches: [
          [-27.0, 46.5],
          [-40.0, 40.0],
        ],
      },
      mangareva: {
        waypoints: [
          new THREE.Vector3(-8.0, 0, 58.0),
          new THREE.Vector3(-26.0, 0, 62.0),
          new THREE.Vector3(-40.5, 0, 63.5),
        ],
        steps: 32,
        torches: [
          [-17.0, 60.5],
          [-34.0, 63.0],
        ],
      },
      kauai: {
        waypoints: [
          new THREE.Vector3(8.0, 0, 48.0),
          new THREE.Vector3(18.0, 0, 42.0),
          new THREE.Vector3(23.5, 0, 46.5),
          new THREE.Vector3(29.8, 0, 41.5),
          new THREE.Vector3(31.8, 0, 39.8),
        ],
        steps: 30,
        torches: [
          [13.0, 45.0],
          [21.0, 44.5],
          [27.0, 44.0],
        ],
      },
      oahu: {
        waypoints: [
          new THREE.Vector3(18.0, 0, 48.0),
          new THREE.Vector3(26.0, 0, 48.0),
          new THREE.Vector3(35.0, 0, 49.0),
          new THREE.Vector3(30.0, 0, 55.5),
          new THREE.Vector3(27.8, 0, 58.2),
        ],
        steps: 26,
        torches: [
          [22.0, 48.0],
          [30.0, 49.0],
          [32.0, 53.0],
        ],
      },
      hawaii: {
        waypoints: [
          new THREE.Vector3(-4.0, 0, 62.2),
          new THREE.Vector3(7.0, 0, 62.6),
          new THREE.Vector3(18.5, 0, 63.0),
          new THREE.Vector3(28.5, 0, 62.4),
        ],
        steps: 22,
        torches: [
          [1.0, 62.4],
          [12.5, 62.8],
          [23.5, 62.7],
        ],
      },
      rapa_nui: [
        {
          waypoints: [
            new THREE.Vector3(1.5, 0, 44.5),
            new THREE.Vector3(2.2, 0, 36.5),
            new THREE.Vector3(1.4, 0, 29.0),
            new THREE.Vector3(0.4, 0, 22.2),
          ],
          steps: 22,
          torches: [
            [2.8, 44.0],
            [2.8, 33.0],
            [1.6, 23.2],
          ],
        },
        {
          waypoints: [
            new THREE.Vector3(-24.0, 0, 48.0),
            new THREE.Vector3(-44.0, 0, 50.5),
            new THREE.Vector3(-64.0, 0, 49.0),
            new THREE.Vector3(-83.7, 0, 46.1),
            new THREE.Vector3(-93.4, 0, 47.7),
            new THREE.Vector3(-103.0, 0, 45.4),
            new THREE.Vector3(-106.8, 0, 42.8),
          ],
          steps: 48,
          torches: [
            [-54.0, 50.2],
            [-83.7, 46.1],
            [-103.8, 45.0],
          ],
        },
      ],
    };

    const rawSpec = trailSpecs[islandId];
    if (!rawSpec) return;
    const specList = Array.isArray(rawSpec) ? rawSpec : [rawSpec];

    const stepGeo = new THREE.CylinderGeometry(0.58, 0.7, 0.14, 7);
    const kerbGeo = makeStoneRockGeometry(0.25, 11);

    for (const spec of specList) {
      const curve = new THREE.CatmullRomCurve3(spec.waypoints);
      const stepCount = spec.steps;

      for (let i = 0; i <= stepCount; i += 1) {
        const t = i / stepCount;
        const p = curve.getPoint(t);
        const tan = curve.getTangent(t);
        const perpX = -tan.z;
        const perpZ = tan.x;
        const perpLen = Math.hypot(perpX, perpZ) || 1.0;
        const nx = perpX / perpLen;
        const nz = perpZ / perpLen;

        // Subtle natural stagger left/right for hand-laid stepping stones
        const stagger = (i % 2 === 0 ? 1 : -1) * 0.24;
        const sx = p.x + nx * stagger;
        const sz = p.z + nz * stagger;
        const sy = this.getGroundHeight(sx, sz);
        if (sy < 0.15) continue;
        this._trailSamples.push({ x: sx, z: sz });

        // Estimate local forward slope so stepping stone hugs the hillside
        const fDist = 0.65;
        const hAhead = this.getGroundHeight(sx + tan.x * fDist, sz + tan.z * fDist);
        const hBehind = this.getGroundHeight(sx - tan.x * fDist, sz - tan.z * fDist);
        const pitch = Math.atan2(hAhead - hBehind, fDist * 2.0);

        const stone = new THREE.Mesh(
          stepGeo,
          i % 3 === 0 ? coralStoneMat : basaltMat
        );
        stone.position.set(sx, sy + 0.04, sz);
        stone.rotation.order = 'YXZ';
        stone.rotation.y = Math.atan2(tan.x, tan.z) + (i % 5) * 0.18;
        stone.rotation.x = -pitch * 0.85;
        stone.scale.set(
          1.0 + (i % 3) * 0.12,
          1.0,
          0.88 + ((i + 1) % 3) * 0.14
        );
        stone.receiveShadow = true;
        this.root.add(stone);

        // Flanking coral & basalt border kerb stones every step to guide the eye uphill
        for (const side of [-1, 1]) {
          if (i % 2 === 1 && side === -1) continue;
          const kx = p.x + nx * side * (1.12 + (i % 2) * 0.14);
          const kz = p.z + nz * side * (1.12 + (i % 2) * 0.14);
          const ky = this.getGroundHeight(kx, kz);
          if (ky < 0.15) continue;

          const kerb = new THREE.Mesh(
            kerbGeo,
            (i + (side > 0 ? 1 : 0)) % 2 === 0 ? coralStoneMat : basaltMat
          );
          kerb.position.set(kx, ky + 0.08, kz);
          kerb.scale.set(1.25, 0.68, 1.05);
          kerb.rotation.y = i * 0.9 + side;
          kerb.castShadow = true;
          kerb.receiveShadow = true;
          this.root.add(kerb);
        }
      }

      // Warm kukui-nut torch markers at trailhead, ridge bend, and summit approach
      for (const [tx, tz] of spec.torches) {
        addKukuiTorch(tx, tz, 1.65);
      }
    }
  }

  _buildPoiMarkersAndAshoreProps(islandId) {
    const islDef = ISLANDS[islandId];
    const aitoMat = applyTimberMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x623e24,
        roughness: 0.86,
      }),
      { bumpScale: 0.24 }
    );
    const sennitMat = applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x5c381c,
        roughness: 0.9,
      }),
      { bumpScale: 0.2 }
    );
    const basaltMat = applyBasaltMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0x3c3936,
        roughness: 0.92,
      })
    );
    const coralStoneMat = applyCoralSandMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0xe6decb,
        roughness: 0.84,
      })
    );
    const reedMat = applyWovenPandanusMaterialTextures(
      new THREE.MeshStandardMaterial({
        color: 0xa6804e,
        roughness: 0.85,
      }),
      { bumpScale: 0.18 }
    );
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9d3b });

    const mc = this.resolvedMooredCanoe || this.spec.mooredCanoe;
    this.obstacles.push({ x: mc.x, z: mc.z, r: 4.5 });

    const tMat = (m) => m;
    const addKukuiTorch = (x, z, height = 1.65) => {
      const y = Math.max(0.1, this.getGroundHeight(x, z));
      const torch = createKukuiTorchGroup(tMat, { height });
      torch.group.position.set(x, y, z);
      torch.group.traverse((ch) => {
        if (ch.isMesh) ch.castShadow = true;
      });
      this.torchFlames.push({
        mesh: torch.flame,
        baseY: torch.flame.position.y,
        phase: x * 0.7 + z,
      });

      this.root.add(torch.group);
      this.obstacles.push({ x, z, r: 0.45 });
    };

    this._buildSummitStonePath(
      islandId,
      basaltMat,
      coralStoneMat,
      addKukuiTorch
    );

    const placeShoreNpc = (npcRig, standX, standZ, holdsStaffRight) => {
      const standY = Math.max(0.08, this.getGroundHeight(standX, standZ));
      npcRig.root.position.set(standX, standY, standZ);
      npcRig.root.rotation.y = Math.atan2(
        -(this.spec.initialSpawn.x - standX),
        -(this.spec.initialSpawn.z - standZ)
      );
      if (holdsStaffRight) {
        const staff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.018, 1.82, 7),
          aitoMat
        );
        staff.position.set(0.24, 0.91, -0.22);
        staff.castShadow = true;
        npcRig.root.add(staff);
      }
      this.root.add(npcRig.root);
      this.obstacles.push({ x: standX, z: standZ, r: 0.85 });
      this.npcEntries.push({
        rig: npcRig,
        watchX: standX,
        watchZ: standZ,
        holdsStaffRight: Boolean(holdsStaffRight),
      });
    };

    for (const poi of this.spec.pois) {
      const groundY = this.getGroundHeight(poi.x, poi.z);
      const py = Math.max(0.14, groundY + 0.06);
      const ringGrp = new THREE.Group();
      ringGrp.position.set(poi.x, py, poi.z);

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xf4c96b,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(poi.markerRadiusM - 0.18, poi.markerRadiusM, 40),
        outerMat
      );
      outerRing.rotation.x = -Math.PI * 0.5;
      ringGrp.add(outerRing);

      for (let i = 0; i < 12; i += 1) {
        const ang = (i / 12) * Math.PI * 2.0;
        const peb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.11, 0),
          coralStoneMat
        );
        peb.position.set(
          Math.cos(ang) * poi.markerRadiusM,
          0.02,
          Math.sin(ang) * poi.markerRadiusM
        );
        peb.scale.set(1.2, 0.55, 1.0);
        ringGrp.add(peb);
      }

      // Etched teaching sand circle + sighting post inside the Observation Circle POI
      // (On Rapa Nui, the dark Te Pito Kura Navel Stone & 4 basalt seats stand at the center instead of a wooden pou!)
      if (poi.kind === 'circle') {
        const isRapaNavel = islandId === 'rapa_nui';
        const sandBed = new THREE.Mesh(
          new THREE.CylinderGeometry(
            isRapaNavel ? 2.45 : 1.75,
            isRapaNavel ? 2.68 : 1.98,
            0.48,
            24
          ),
          coralStoneMat
        );
        sandBed.position.y = -0.11;
        sandBed.receiveShadow = true;
        ringGrp.add(sandBed);

        for (const sr of isRapaNavel ? [1.05, 1.85, 2.28] : [0.55, 1.05, 1.48]) {
          const groove = new THREE.Mesh(
            new THREE.RingGeometry(sr - 0.03, sr + 0.03, 28),
            reedMat
          );
          groove.rotation.x = -Math.PI * 0.5;
          groove.position.y = 0.14;
          ringGrp.add(groove);
        }

        if (!isRapaNavel) {
          const centerPou = new THREE.Mesh(
            new THREE.CylinderGeometry(0.045, 0.06, 1.25, 7),
            aitoMat
          );
          centerPou.position.y = 0.68;
          centerPou.castShadow = true;
          ringGrp.add(centerPou);
        }

        for (let s = 0; s < 6; s += 1) {
          const sAng = (s / 6) * Math.PI * 2.0 + 0.52;
          const sx = Math.cos(sAng) * (poi.markerRadiusM - 0.35);
          const sz = Math.sin(sAng) * (poi.markerRadiusM - 0.35);
          const wx = poi.x + sx;
          const wz = poi.z + sz;
          const stoneGroundY = this.getGroundHeight(wx, wz);
          const stone = createCarvedStandingStoneGroup(tMat, {
            width: 0.48,
            height: 1.15,
            depth: 0.28,
            colorHex: 0x3c3936,
          });
          stone.group.position.set(sx, stoneGroundY - py, sz);
          stone.group.rotation.y = -sAng + Math.PI * 0.5;
          stone.mesh.castShadow = true;
          ringGrp.add(stone.group);
          this.obstacles.push({ x: wx, z: wz, r: 0.36 });
        }
        this.obstacles.push({ x: poi.x, z: poi.z, r: isRapaNavel ? 1.85 : 1.55 });
      }

      if (poi.kind === 'tangata_manu') {
        addKukuiTorch(poi.x + 3.6, poi.z + 2.3, 1.65);
        const islYaw = getIslandApproachOrientationRad('rapa_nui');
        const rotIsland = (lx, lz) => [
          lx * Math.cos(islYaw) + lz * Math.sin(islYaw),
          -lx * Math.sin(islYaw) + lz * Math.cos(islYaw),
        ];
        const rkCenter = [-75.75, 57.75];
        const rkRad = 24.9;
        const tmAng = 1.92;
        const tx = rkCenter[0] + Math.cos(tmAng) * rkRad;
        const tz = rkCenter[1] + Math.sin(tmAng) * rkRad;
        const shrineYaw = -tmAng + Math.PI * 0.5;
        for (const [sx, sz, obsR] of [
          [-1.65, -1.55, 0.85],
          [1.65, -1.55, 0.85],
          [0.0, -1.5, 0.95],
        ]) {
          const lx = tx + sx * Math.cos(shrineYaw) + sz * Math.sin(shrineYaw);
          const lz = tz - sx * Math.sin(shrineYaw) + sz * Math.cos(shrineYaw);
          const [wx, wz] = rotIsland(lx, lz);
          this.obstacles.push({ x: wx, z: wz, r: obsR });
        }
        for (const [hAng, rOff, sc] of [
          [2.02, -0.4, 1.1],
          [2.14, 0.25, 1.0],
          [2.25, -0.25, 0.95],
          [2.56, 0.15, 1.05],
          [2.68, -0.25, 0.96],
        ]) {
          const hx = rkCenter[0] + Math.cos(hAng) * (rkRad + rOff);
          const hz = rkCenter[1] + Math.sin(hAng) * (rkRad + rOff);
          const [wx, wz] = rotIsland(hx, hz);
          this.obstacles.push({ x: wx, z: wz, r: 1.55 * sc });
        }
      }

      // Carved Sail-Dyeing Vats & drying pandanus sail-cloth banner on Mo'orea
      if (poi.kind === 'sail_dye') {
        const vatsCluster = createSailDyeVatsCluster(
          tMat,
          [0xb83227, 0xd9a441, 0x2ea89c],
          1.15
        );
        vatsCluster.group.traverse((ch) => {
          if (ch.isMesh) {
            ch.castShadow = true;
            ch.receiveShadow = true;
          }
        });
        ringGrp.add(vatsCluster.group);

        const sailFrame = createPandanusSailFrameGroup(tMat, {
          sailColorHex: 0xe6cfa3,
          width: 2.25,
          height: 1.38,
          arched: false,
        });
        sailFrame.group.position.set(0.0, 0.0, -0.55);
        sailFrame.group.traverse((ch) => {
          if (ch.isMesh) ch.castShadow = true;
        });
        this.dyeBannerMat = sailFrame.sailMat;
        ringGrp.add(sailFrame.group);

        this.obstacles.push({ x: poi.x, z: poi.z, r: 1.65 });
      }

      // Add welcoming 3D Artisan & Elder figures on inhabited islands
      if (islDef?.inhabited && (poi.kind === 'hut' || poi.kind === 'elder')) {
        const isElder = poi.kind === 'elder';
        const npcRig =
          isElder && islDef.mentorGender === 'female'
            ? createElderFemaleRig({
                variant: islDef.mentorRigVariant || 'kupuna_heiau',
              })
            : createPlayerCharacterRig(
                isElder ? Difficulty.MASTER_NAVIGATOR : Difficulty.MEDIUM
              );
        placeShoreNpc(npcRig, poi.x + (isElder ? 1.1 : -0.9), poi.z - 0.8, isElder);
        addKukuiTorch(poi.x - poi.markerRadiusM * 0.85, poi.z + 1.4, 1.65);
      }

      this.root.add(ringGrp);
      this.poiVisuals[poi.id] = { group: ringGrp, ringMat: outerMat, baseY: py };
    }

    // Spawn additional regional NPCs (e.g., Hawai'i Council of elders, taro farmers & villagers)
    if (islDef?.inhabited && Array.isArray(this.spec.extraNpcs)) {
      for (const npcSpec of this.spec.extraNpcs) {
        const npcRig =
          npcSpec.rigKind === 'elder_female'
            ? createElderFemaleRig({ variant: npcSpec.variant || 'kupuna_village' })
            : createPlayerCharacterRig(npcSpec.difficulty || Difficulty.MEDIUM);
        placeShoreNpc(npcRig, npcSpec.x, npcSpec.z, Boolean(npcSpec.holdsStaffRight));
      }
    }

    // Sculpted articulated seabirds (WorldCuesRenderer.createSeabird, 7 draw calls each)
    // with full 2-joint wingbeats, wing-folding, standing, head-looking & takeoff lifecycle!
    // Counts: 6 Red Kura on Manuae, 8 mixed on Kiritimati, 5 Sooty Terns on Rapa Nui, 3 on other islands.
    const isManuaeKura =
      this.builtIslandId === 'manuae' || islDef?.birdSpecies === 'red_kura';
    const isKiritimatiFlock = this.builtIslandId === 'kiritimati';
    const isRapaNuiSooty = this.builtIslandId === 'rapa_nui';
    const useLargeRookery = isManuaeKura || isKiritimatiFlock;
    const birdCount = isKiritimatiFlock
      ? 8
      : isManuaeKura
        ? 6
        : isRapaNuiSooty
          ? 5
          : 3;
    const birdScale = isManuaeKura
      ? 1.45
      : isKiritimatiFlock
        ? 1.32
        : isRapaNuiSooty
          ? 1.4
          : 1.25;
    this.birdPerchSpots = this._findPerchSpots(
      useLargeRookery ? 16 : 6,
      useLargeRookery ? { minZ: -64.0, maxZ: 92.0, minX: -86.0, maxX: 86.0 } : null
    );
    if (this.worldCues) {
      const rapaOrbits = [
        { cx: -124.0, cz: 39.0, radius: 18.0, altY: 28.5, speed: 0.34 }, // Motu Kao Kao & 'Orongo cliff
        { cx: -140.0, cz: 41.5, radius: 22.0, altY: 24.0, speed: 0.29 }, // Motu Nui rookery
        { cx: -114.0, cz: 42.0, radius: 14.0, altY: 31.5, speed: 0.38 }, // Above 'Orongo Tangata Manu rim
        { cx: -8.0, cz: 38.0, radius: 20.0, altY: 18.0, speed: 0.32 },   // Southern bay surf
        { cx: 14.0, cz: 48.0, radius: 18.0, altY: 16.5, speed: 0.35 },   // Ahu Tongariki approach
      ];
      for (let i = 0; i < birdCount; i += 1) {
        const species = isKiritimatiFlock
          ? i % 3 === 0
            ? 'red_kura'
            : i % 3 === 1
              ? 'white_tern'
              : 'brown_booby'
          : isManuaeKura
            ? 'red_kura'
            : isRapaNuiSooty
              ? 'sooty_tern'
              : i === 1
                ? 'brown_booby'
                : 'white_tern';
        const entry = this.worldCues.createSeabird(species, { opaque: true });
        entry.root.userData.sharedGeometries = true;
        entry.root.scale.setScalar(birdScale);
        this.root.add(entry.root);

        const slot = i % 3;
        const band = Math.floor(i / 3);
        const rOrbit = isRapaNuiSooty ? rapaOrbits[i % rapaOrbits.length] : null;
        const cx = rOrbit
          ? rOrbit.cx
          : useLargeRookery
            ? -18.0 + slot * 24.0 + (band - 1) * 6.0
            : -4.0 + i * 14.0;
        const cz = rOrbit
          ? rOrbit.cz
          : useLargeRookery
            ? this.spec.mooredCanoe.z - 14.0 - band * 32.0 - slot * 5.0
            : this.spec.mooredCanoe.z - 4.0 - i * 5.0;
        const radius = rOrbit
          ? rOrbit.radius
          : useLargeRookery
            ? 16.0 + slot * 5.0 + band * 3.0
            : 14.0 + i * 4.5;
        const altY = rOrbit
          ? rOrbit.altY
          : useLargeRookery
            ? 4.6 + (i % 4) * 1.35
            : 14.5 + i * 2.4;
        const speed = rOrbit
          ? rOrbit.speed
          : useLargeRookery
            ? 0.32 + (i % 5) * 0.045
            : 0.34 + i * 0.05;
        const orbitAngle =
          useLargeRookery || isRapaNuiSooty
            ? i * ((Math.PI * 2.0) / birdCount)
            : i * 2.1;

        let initState = 'flying';
        let initPerch = null;
        let initYaw = orbitAngle;
        let stateTimer = useLargeRookery ? 1.5 + (i % 5) * 2.2 : 3.5 + i * 4.5;

        // Seed up to 3 birds already perched/standing on sandy flats & rookery sandbars!
        if (useLargeRookery && i < 3 && this.birdPerchSpots.length > 0) {
          const openSpot = this.birdPerchSpots.find(
            (s) =>
              !s.occupiedBy &&
              Math.hypot(s.x - this.spec.initialSpawn.x, s.z - this.spec.initialSpawn.z) > 6.5
          );
          if (openSpot) {
            openSpot.occupiedBy = true;
            initState = 'standing';
            initPerch = openSpot;
            initYaw = (i * 1.9) % (Math.PI * 2.0);
            stateTimer = 5.0 + i * 2.4;
            entry.root.position.set(
              openSpot.x,
              openSpot.y + (entry.standFootHeight ?? 0.13) * birdScale,
              openSpot.z
            );
            entry.root.rotation.set(0.0, initYaw, 0.0);
          }
        }

        const birdRecord = {
          entry,
          group: entry.root,
          scale: birdScale,
          cx,
          cz,
          radius,
          altY,
          speed,
          phase: i * 1.45,
          orbitAngle,
          state: initState,
          stateTimer,
          stateProgress: 0.0,
          stateDur: 1.0,
          perchSpot: initPerch,
          currentYaw: initYaw,
        };
        if (initPerch) {
          initPerch.occupiedBy = birdRecord;
        }
        this.lagoonTerns.push(birdRecord);
      }

      // On strictly Kaua'i and Rapa Nui, spawn 2 pelagic Ka'upu (Black-footed Albatross)
      // riding cliff & ocean updrafts in long dynamic-soaring banks without landing.
      if (this.builtIslandId === 'kauai' || this.builtIslandId === 'rapa_nui') {
        const kaupuOrbits =
          this.builtIslandId === 'rapa_nui'
            ? [
                { cx: -120.0, cz: 36.0, radius: 36.0, altY: 36.5, speed: 0.16, scale: 1.15 },
                { cx: -96.0, cz: 46.0, radius: 32.0, altY: 33.0, speed: -0.18, scale: 1.08 },
              ]
            : [
                { cx: -14.0, cz: 26.0, radius: 36.0, altY: 25.0, speed: 0.165, scale: 1.15 },
                { cx: 18.0, cz: 38.0, radius: 32.0, altY: 22.5, speed: -0.18, scale: 1.05 },
              ];
        kaupuOrbits.forEach((ko, idx) => {
          const entry = this.worldCues.createSeabird('albatross', { opaque: true });
          entry.root.userData.sharedGeometries = true;
          entry.root.scale.setScalar(ko.scale);
          this.root.add(entry.root);
          const initAngle = idx * Math.PI + 0.65;
          this.lagoonTerns.push({
            entry,
            group: entry.root,
            scale: ko.scale,
            cx: ko.cx,
            cz: ko.cz,
            radius: ko.radius,
            altY: ko.altY,
            speed: ko.speed,
            phase: idx * 2.1,
            orbitAngle: initAngle,
            state: 'flying',
            alwaysSoaring: true,
            stateTimer: 9999.0,
            stateProgress: 0.0,
            stateDur: 1.0,
            perchSpot: null,
            currentYaw: initAngle,
          });
        });
      }
    }
  }

  _findPerchSpots(maxSpots = 6, scanRange = null) {
    const spots = [];
    const pois = this.spec?.pois || [];
    const mc = this.resolvedMooredCanoe || this.spec?.mooredCanoe;
    const minSpacingSq = 36.0; // >= 6m between perch spots
    const minZ = scanRange?.minZ ?? 12.0;
    const maxZ = scanRange?.maxZ ?? 74.0;
    const minX = scanRange?.minX ?? -44.0;
    const maxX = scanRange?.maxX ?? 44.0;

    const tryCollect = (minH, maxH, maxSlope) => {
      for (let z = minZ; z <= maxZ; z += 4.0) {
        for (let x = minX; x <= maxX; x += 4.0) {
          const h = this.getGroundHeight(x, z);
          if (h < minH || h > maxH) continue;

          const hx = Math.abs(this.getGroundHeight(x + 0.75, z) - this.getGroundHeight(x - 0.75, z)) / 1.5;
          const hz = Math.abs(this.getGroundHeight(x, z + 0.75) - this.getGroundHeight(x, z - 0.75)) / 1.5;
          if (Math.max(hx, hz) > maxSlope) continue;

          if (mc && Math.hypot(x - mc.x, z - mc.z) < 6.0) continue;

          let blocked = false;
          for (const poi of pois) {
            if (Math.hypot(x - poi.x, z - poi.z) < 4.5) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          for (const ob of this.obstacles) {
            if (Math.hypot(x - ob.x, z - ob.z) < Math.max(3.0, ob.r + 1.8)) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          for (const s of spots) {
            const dx = x - s.x;
            const dz = z - s.z;
            if (dx * dx + dz * dz < minSpacingSq) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          spots.push({ x, y: h, z, occupiedBy: null });
          if (spots.length >= maxSpots) return;
        }
      }
    };

    tryCollect(0.35, 6.5, 0.34);
    if (spots.length < 3) {
      tryCollect(0.25, 14.0, 0.5);
    }
    return spots;
  }

  _updateLagoonBirds(dt, elapsedSec) {
    if (!this.lagoonTerns.length || !this.worldCues) return;

    const lerpNum = (a, b, t) => a + (b - a) * t;
    const smoothstep = (e0, e1, v) => {
      const t = Math.max(0.0, Math.min(1.0, (v - e0) / (e1 - e0)));
      return t * t * (3.0 - 2.0 * t);
    };
    const lerpAngle = (a, b, t) => {
      const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      return a + diff * t;
    };

    for (let i = 0; i < this.lagoonTerns.length; i += 1) {
      const tb = this.lagoonTerns[i];
      const entry = tb.entry;
      const scale = tb.scale || 1.25;
      const standOffsetY = (entry?.standFootHeight ?? 0.13) * scale;

      const evalOrbit = (ang) => {
        const ox = tb.cx + Math.cos(ang) * tb.radius;
        const oy = tb.altY + Math.sin(ang * 2.0) * (tb.alwaysSoaring ? 2.1 : 0.65);
        const oz = tb.cz + Math.sin(ang) * tb.radius;
        const vx = -Math.sin(ang) * tb.speed;
        const vz = Math.cos(ang) * tb.speed;
        const oyaw = Math.atan2(-vx, -vz);
        return { ox, oy, oz, oyaw };
      };

      if (tb.state === 'flying') {
        tb.orbitAngle += tb.speed * dt;
        const { ox, oy, oz, oyaw } = evalOrbit(tb.orbitAngle);
        if (tb.alwaysSoaring) {
          const beatPulse = Math.max(0.0, Math.sin(elapsedSec * 0.45 + tb.phase) - 0.62) / 0.38;
          const bankRad = Math.sign(tb.speed) * (0.44 + 0.16 * Math.sin(tb.orbitAngle * 2.0));
          const pitchRad = Math.cos(tb.orbitAngle * 2.0) * 0.09 * Math.sign(tb.speed);
          this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 0.72, {
            glideBlend: 1.0 - beatPulse * 0.68,
            bankRad,
            pitchRad,
          });
          tb.group.position.set(ox, oy + (entry?.bobY ?? 0.0), oz);
          tb.group.rotation.set(0.0, oyaw, 0.0);
          continue;
        }
        this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 1.0, null);
        tb.group.position.set(ox, oy + (entry?.bobY ?? 0.0), oz);
        tb.group.rotation.set(0.0, oyaw, 0.14);

        tb.stateTimer -= dt;
        if (tb.stateTimer <= 0.0 && this.birdPerchSpots.length > 0) {
          const candidates = this.birdPerchSpots.filter(
            (s) =>
              !s.occupiedBy &&
              Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z) > 6.0
          );
          if (candidates.length > 0) {
            const spot = candidates[(i + Math.floor(elapsedSec)) % candidates.length];
            spot.occupiedBy = tb;
            tb.perchSpot = spot;
            const fX = -Math.sin(oyaw);
            const fZ = -Math.cos(oyaw);
            const targetY = spot.y + standOffsetY;
            tb.startPos = { x: ox, y: oy, z: oz };
            tb.descendCtrl = {
              x: ox + fX * 8.5,
              y: lerpNum(oy, targetY, 0.28),
              z: oz + fZ * 8.5,
            };
            tb.startYaw = oyaw;
            tb.landYaw = Math.atan2(-(spot.x - tb.descendCtrl.x), -(spot.z - tb.descendCtrl.z));
            tb.state = 'descending';
            tb.stateProgress = 0.0;
            tb.stateDur = 3.0;
          } else {
            tb.stateTimer = 2.5;
          }
        }
      } else if (tb.state === 'descending') {
        tb.stateProgress += dt / tb.stateDur;
        const u = Math.min(1.0, tb.stateProgress);
        const omt = 1.0 - u;
        const spot = tb.perchSpot;
        const targetY = spot.y + standOffsetY;
        const p0 = tb.startPos;
        const p1 = tb.descendCtrl;

        const px = omt * omt * p0.x + 2.0 * omt * u * p1.x + u * u * spot.x;
        const py = omt * omt * p0.y + 2.0 * omt * u * p1.y + u * u * targetY;
        const pz = omt * omt * p0.z + 2.0 * omt * u * p1.z + u * u * spot.z;

        const vx = 2.0 * omt * (p1.x - p0.x) + 2.0 * u * (spot.x - p1.x);
        const vz = 2.0 * omt * (p1.z - p0.z) + 2.0 * u * (spot.z - p1.z);
        const yaw =
          Math.hypot(vx, vz) > 1e-4 ? Math.atan2(-vx, -vz) : tb.landYaw;
        tb.landYaw = yaw;

        const legExtend = smoothstep(0.45, 0.92, u);
        const standBlend = smoothstep(0.75, 1.0, u);
        const foldBlend = smoothstep(0.84, 1.0, u);
        const flarePitch = Math.sin(u * Math.PI) * 0.32;
        const flapFade = 1.0 - foldBlend;

        this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 1.0, {
          standBlend,
          legExtend,
          foldBlend,
          spreadBlend: 0.0,
          flapSpeed: lerpNum(1.0, 1.12, smoothstep(0.4, 0.85, u)),
          flapAmp: lerpNum(0.85, 1.08, smoothstep(0.4, 0.85, u)) * flapFade,
          pitchRad: flarePitch * (1.0 - standBlend),
          lookYawRad: 0.0,
        });

        tb.group.position.set(px, py + (entry?.bobY ?? 0.0), pz);
        tb.group.rotation.set(0.0, yaw, 0.14 * (1.0 - smoothstep(0.0, 0.6, u)));

        if (u >= 1.0) {
          tb.state = 'standing';
          tb.stateTimer = 5.5 + (i % 3) * 1.4;
          tb.currentYaw = yaw;
        }
      } else if (tb.state === 'standing') {
        const spot = tb.perchSpot;
        const idleLook =
          Math.sin(elapsedSec * 1.45 + tb.phase) * 0.28 +
          Math.sin(elapsedSec * 0.55 + i) * 0.22;

        this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 1.0, {
          standBlend: 1.0,
          legExtend: 1.0,
          foldBlend: 1.0,
          spreadBlend: 0.0,
          flapSpeed: 1.0,
          flapAmp: 0.0,
          pitchRad: 0.0,
          lookYawRad: idleLook,
        });

        tb.group.position.set(
          spot.x,
          spot.y + standOffsetY + (entry?.bobY ?? 0.0),
          spot.z
        );
        tb.group.rotation.set(0.0, tb.currentYaw, 0.0);

        const distToPlayer = Math.hypot(
          this.playerPos.x - spot.x,
          this.playerPos.z - spot.z
        );
        tb.stateTimer -= dt;
        if (distToPlayer < 4.5 || tb.stateTimer <= 0.0) {
          if (distToPlayer < 6.0) {
            tb.takeoffYaw = Math.atan2(
              -(spot.x - this.playerPos.x),
              -(spot.z - this.playerPos.z)
            );
          } else {
            tb.takeoffYaw = tb.currentYaw;
          }
          tb.state = 'spreading';
          tb.stateProgress = 0.0;
          tb.stateDur = 0.72;
        }
      } else if (tb.state === 'spreading') {
        const spot = tb.perchSpot;
        tb.stateProgress += dt / tb.stateDur;
        const u = Math.min(1.0, tb.stateProgress);
        const spreadBlend = smoothstep(0.05, 0.9, u);
        const foldBlend = 1.0 - smoothstep(0.0, 0.75, u);
        const crouchOffset = -Math.sin(u * Math.PI) * 0.025;
        const yaw = lerpAngle(tb.currentYaw, tb.takeoffYaw, smoothstep(0.0, 0.8, u));

        this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 1.0, {
          standBlend: 1.0 - u * 0.45,
          legExtend: 1.0,
          foldBlend,
          spreadBlend,
          flapSpeed: 1.2,
          flapAmp: 0.0,
          pitchRad: 0.0,
          lookYawRad: 0.0,
        });

        tb.group.position.set(spot.x, spot.y + standOffsetY + crouchOffset, spot.z);
        tb.group.rotation.set(0.0, yaw, 0.0);

        if (u >= 1.0) {
          spot.occupiedBy = null;
          const fX = -Math.sin(yaw);
          const fZ = -Math.cos(yaw);
          const startY = spot.y + standOffsetY;
          const climbDur = 2.6;
          // Choose an orbit re-entry angle roughly ahead of the bird's takeoff direction
          const aheadX = spot.x + fX * 18.0;
          const aheadZ = spot.z + fZ * 18.0;
          tb.orbitAngle =
            Math.atan2(aheadZ - tb.cz, aheadX - tb.cx) - tb.speed * climbDur * 0.35;
          tb.startPos = { x: spot.x, y: startY, z: spot.z };
          tb.climbCtrl = {
            x: spot.x + fX * 13.0,
            y: startY + 6.5,
            z: spot.z + fZ * 13.0,
          };
          tb.startYaw = yaw;
          tb.state = 'taking_off';
          tb.stateProgress = 0.0;
          tb.stateDur = climbDur;
        }
      } else if (tb.state === 'taking_off') {
        tb.orbitAngle += tb.speed * dt;
        tb.stateProgress += dt / tb.stateDur;
        const u = Math.min(1.0, tb.stateProgress);
        const omt = 1.0 - u;
        const { ox, oy, oz } = evalOrbit(tb.orbitAngle);
        const p0 = tb.startPos;
        const p1 = tb.climbCtrl;

        const hopLift = Math.sin(Math.min(1.0, u * 3.0) * Math.PI) * 0.35;
        const px = omt * omt * p0.x + 2.0 * omt * u * p1.x + u * u * ox;
        const py = omt * omt * p0.y + 2.0 * omt * u * p1.y + u * u * oy + hopLift;
        const pz = omt * omt * p0.z + 2.0 * omt * u * p1.z + u * u * oz;

        const vx = 2.0 * omt * (p1.x - p0.x) + 2.0 * u * (ox - p1.x);
        const vz = 2.0 * omt * (p1.z - p0.z) + 2.0 * u * (oz - p1.z);
        const yaw =
          Math.hypot(vx, vz) > 1e-4 ? Math.atan2(-vx, -vz) : tb.startYaw;

        const spreadBlend = 1.0 - smoothstep(0.0, 0.25, u);
        const legExtend = 1.0 - smoothstep(0.12, 0.55, u);
        const standBlend = 1.0 - smoothstep(0.0, 0.3, u);
        const climbPitch = 0.24 * Math.sin(u * Math.PI);

        this.worldCues.animateSeabird(entry, elapsedSec, tb.phase, 1.0, {
          standBlend,
          legExtend,
          foldBlend: 0.0,
          spreadBlend,
          flapSpeed: lerpNum(1.16, 1.0, u),
          flapAmp: lerpNum(1.12, 1.0, u) * (1.0 - spreadBlend * 0.65),
          pitchRad: climbPitch,
          lookYawRad: 0.0,
        });

        tb.group.position.set(px, py + (entry?.bobY ?? 0.0), pz);
        tb.group.rotation.set(0.0, yaw, 0.14 * smoothstep(0.45, 1.0, u));

        if (u >= 1.0) {
          tb.perchSpot = null;
          tb.state = 'flying';
          tb.stateTimer = 10.5 + (i % 3) * 3.5;
        }
      }
    }
  }

  _bindCameraPointerOrbit() {
    if (typeof window === 'undefined') return;

    const getPinchDist = () => {
      if (this._canvasPointers.size < 2) return 0.0;
      const pts = Array.from(this._canvasPointers.values());
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    window.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      if (e.target?.tagName !== 'CANVAS') return;
      this._canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._canvasPointers.size === 1) {
        this._isOrbitDragging = true;
        this._orbitPointerId = e.pointerId;
        this._lastPtr.x = e.clientX;
        this._lastPtr.y = e.clientY;
        this._pinchDist = 0.0;
      } else if (this._canvasPointers.size >= 2) {
        this._isOrbitDragging = false;
        this._orbitPointerId = null;
        this._pinchDist = getPinchDist();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active || !this._canvasPointers.has(e.pointerId)) return;
      this._canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._canvasPointers.size >= 2) {
        const nextDist = getPinchDist();
        if (this._pinchDist > 4.0 && nextDist > 4.0) {
          const ratio = this._pinchDist / nextDist;
          this.camDist = clamp(this.camDist * ratio, 5.4, 22.0);
        }
        this._pinchDist = nextDist;
        return;
      }

      if (
        !this._isOrbitDragging ||
        (this._orbitPointerId !== null && e.pointerId !== this._orbitPointerId)
      ) {
        return;
      }
      const dx = e.clientX - this._lastPtr.x;
      const dy = e.clientY - this._lastPtr.y;
      this._lastPtr.x = e.clientX;
      this._lastPtr.y = e.clientY;

      this.camYawRad -= dx * 0.0055;
      this.camPitchRad = clamp(this.camPitchRad + dy * 0.0045, 0.11, 0.82);
    });

    const endDrag = (e) => {
      if (e?.pointerId !== undefined) {
        this._canvasPointers.delete(e.pointerId);
      } else {
        this._canvasPointers.clear();
      }
      this._pinchDist = 0.0;

      if (this._canvasPointers.size === 1) {
        const [remId, remPos] = this._canvasPointers.entries().next().value;
        this._isOrbitDragging = true;
        this._orbitPointerId = remId;
        this._lastPtr.x = remPos.x;
        this._lastPtr.y = remPos.y;
      } else if (this._canvasPointers.size === 0) {
        this._isOrbitDragging = false;
        this._orbitPointerId = null;
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    const preventCanvasPinchDefault = (e) => {
      if (!this.active) return;
      if (e.target?.tagName === 'CANVAS' && e.touches?.length >= 2) {
        e.preventDefault();
      }
    };
    window.addEventListener('touchstart', preventCanvasPinchDefault, {
      passive: false,
    });
    window.addEventListener('touchmove', preventCanvasPinchDefault, {
      passive: false,
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        if (e.target?.tagName !== 'CANVAS') return;
        this.camDist = clamp(this.camDist + e.deltaY * 0.01, 5.4, 22.0);
      },
      { passive: true }
    );
  }

  getGroundHeight(x, z) {
    const span = this.gridHalfSpan * 2.0;
    const gx = ((x + this.gridHalfSpan) / span) * this.gridN;
    const gz = ((z + this.gridHalfSpan) / span) * this.gridN;
    if (gx < 0 || gz < 0 || gx >= this.gridN || gz >= this.gridN) {
      return -3.4;
    }

    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const stride = this.gridN + 1;

    const h00 = this.heightGrid[iz * stride + ix];
    const h10 = this.heightGrid[iz * stride + (ix + 1)];
    const h01 = this.heightGrid[(iz + 1) * stride + ix];
    const h11 = this.heightGrid[(iz + 1) * stride + (ix + 1)];

    let h;
    if (fz >= fx) {
      h = h00 + fz * (h01 - h00) + fx * (h11 - h01);
    } else {
      h = h00 + fx * (h10 - h00) + fz * (h11 - h10);
    }
    for (let i = 0; i < this.walkableDecks.length; i += 1) {
      const d = this.walkableDecks[i];
      const dx = x - d.x;
      const dz = z - d.z;
      const lx = dx * d.ax + dz * d.az;
      const lz = -dx * d.az + dz * d.ax;
      if (Math.abs(lx) <= d.hx + 0.16 && Math.abs(lz) <= d.hz + 0.16) {
        if (d.topY > h) h = d.topY;
      }
    }
    return h;
  }

  _registerCanonicalWalkableDecks(asmGroup, islandYaw, scale) {
    const rawDecks = asmGroup?.userData?.walkableDecks;
    if (!Array.isArray(rawDecks) || rawDecks.length === 0) return;
    const cY = Math.cos(islandYaw);
    const sY = Math.sin(islandYaw);
    for (let i = 0; i < rawDecks.length; i += 1) {
      const d = rawDecks[i];
      this.walkableDecks.push({
        x: (d.x * cY + d.z * sY) * scale,
        z: (-d.x * sY + d.z * cY) * scale,
        hx: d.hx * scale,
        hz: d.hz * scale,
        ax: d.ax * cY + d.az * sY,
        az: -d.ax * sY + d.az * cY,
        topY: d.topY * scale,
      });
    }
  }

  _buildPlayerGroup() {
    this.playerGroup = new THREE.Group();
    this.root.add(this.playerGroup);
  }

  _getOrCreatePlayerRig(difficulty) {
    const key = difficulty || Difficulty.EASY;
    if (!this.playerRigs[key]) {
      const rig = createPlayerCharacterRig(key);
      rig.root.visible = false;
      this.playerGroup.add(rig.root);
      this.playerRigs[key] = rig;
    }
    return this.playerRigs[key];
  }

  _buildPoiWorldLabels() {
    if (!this.labelLayerEl) return;
    for (const poi of this.spec.pois) {
      const el = document.createElement('div');
      el.className = 'shore-poi-world-tag hidden';
      el.innerHTML = `<span class="shore-poi-glyph">${poi.glyph}</span><span>${poi.label}</span>`;
      this.labelLayerEl.appendChild(el);
      this.poiBadgeEls[poi.id] = el;
    }
  }

  getWalkPose() {
    return {
      x: this.playerPos.x,
      z: this.playerPos.z,
      facingYawRad: this.playerYawRad,
      camYawRad: this.camYawRad,
      camPitchRad: this.camPitchRad,
      camDist: this.camDist,
    };
  }

  getOceanShoreWaveOpts() {
    if (!this.detailedAssembly) return null;
    const scale = this.spec?.canonicalScale ?? 1.0;
    return {
      shoreCalmRadiusM: (this.detailedAssembly.outerCalmRadiusM ?? 92.0) * scale,
      shoreReflectStrength: this.detailedAssembly.isReeflessCliff ? 0.55 : 0.26,
    };
  }

  enter({
    islandId = null,
    spawnMode = 'canoe',
    gameState = null,
    restorePose = null,
  } = {}) {
    const targetIslandId =
      islandId || gameState?.currentIslandId || this.builtIslandId || 'raiatea';
    this._loadIsland(targetIslandId);

    this.active = true;
    this.root.visible = true;

    const hasRestorePose =
      restorePose &&
      Number.isFinite(restorePose.x) &&
      Number.isFinite(restorePose.z);
    const spawn = hasRestorePose
      ? restorePose
      : spawnMode === 'vigil'
        ? this.spec.vigilExitSpawn
        : this.spec.initialSpawn;
    const safeSpawn = hasRestorePose
      ? { x: restorePose.x, z: restorePose.z }
      : this._findStandablePoint(spawn.x, spawn.z);
    this.playerPos.x = safeSpawn.x;
    this.playerPos.z = safeSpawn.z;
    this.playerPos.y = Math.max(
      0.0,
      this.getGroundHeight(safeSpawn.x, safeSpawn.z)
    );
    this.playerYawRad = Number.isFinite(spawn.facingYawRad)
      ? spawn.facingYawRad
      : 0.0;
    this.walkAmount = 0.0;

    if (hasRestorePose) {
      if (Number.isFinite(restorePose.camYawRad)) {
        this.camYawRad = restorePose.camYawRad;
      }
      if (Number.isFinite(restorePose.camPitchRad)) {
        this.camPitchRad = restorePose.camPitchRad;
      }
      if (Number.isFinite(restorePose.camDist)) {
        this.camDist = restorePose.camDist;
      }
    } else if (spawnMode === 'canoe') {
      this.camYawRad = spawn.camYawRad ?? 0.24;
      this.camPitchRad = 0.31;
      this.camDist = 10.6;
    }

    this._syncCamera(1.0, null);
    this._dockVakaAtLanding(0.0, gameState);
  }

  exit() {
    if (!this.active && !this.root.visible) return;
    this.active = false;
    this.root.visible = false;
    this.activePoi = null;
    this._isOrbitDragging = false;
    this._orbitPointerId = null;
    this._canvasPointers.clear();
    this._pinchDist = 0.0;

    for (const el of Object.values(this.poiBadgeEls)) {
      el.classList.add('hidden');
    }

    if (this.vakaRenderer?.root) {
      this.vakaRenderer.root.position.set(0.0, 0.0, 0.0);
      this.vakaRenderer.root.rotation.set(0.0, 0.0, 0.0);
    }
  }

  /**
   * Computes a collision-free open-water mooring pose `{ x, z, yawRad, baseY }` for the
   * full 16.4m x 6.0m double-hulled voyaging canoe (`VakaRenderer`) so the entire vessel
   * floats visibly clear of beaches, cliffs, coral motus, piers, and anchored outriggers.
   */
  _resolveClearMooredCanoePose(assemblyGroup) {
    const nominal = this.spec?.mooredCanoe || { x: 0, z: 68, yawRad: 2.54 };
    const x0 = nominal.x;
    const z0 = nominal.z;
    const landingPoi = this.spec?.pois?.find((p) => p.kind === 'canoe') || this.spec?.initialSpawn;

    // Collect solid shore prop bounding boxes (piers, outriggers, rocks, motus, sea-stacks)
    // AND any large solid barrier-reef ring meshes (>85m span) for exact downward raycast clearance!
    const propBoxes = [];
    const largeSolidMeshes = [];
    if (assemblyGroup) {
      assemblyGroup.updateMatrixWorld(true);
      let terrainMesh = null;
      let maxVerts = 0;
      assemblyGroup.traverse((obj) => {
        if (
          obj.isMesh &&
          !obj.isInstancedMesh &&
          obj.geometry?.index &&
          obj.geometry?.getAttribute('color') &&
          !obj.userData?.isSurfEffect
        ) {
          const cnt = obj.geometry.getAttribute('position')?.count || 0;
          if (cnt > maxVerts) {
            maxVerts = cnt;
            terrainMesh = obj;
          }
        }
      });

      const box = new THREE.Box3();
      const sz = new THREE.Vector3();
      const pad = 1.1;
      const pushBox = (b, sourceMesh = null) => {
        b.getSize(sz);
        // Ignore tiny decorative underwater objects far below sea surface
        if (b.max.y < -0.5) return;
        // Huge outer circular barrier-reef rings (> 85m span) cannot use a single AABB;
        // keep them in `largeSolidMeshes` so winning candidates raycast cleanly against the actual ring!
        if (sz.x > 85.0 || sz.z > 85.0) {
          if (sourceMesh && b.max.y > -0.25 && !largeSolidMeshes.includes(sourceMesh)) {
            largeSolidMeshes.push(sourceMesh);
          }
          return;
        }
        // Only keep props reasonably close to the mooring area
        const cx = (b.min.x + b.max.x) * 0.5;
        const cz = (b.min.z + b.max.z) * 0.5;
        if (Math.hypot(cx - x0, cz - z0) > 65.0) return;
        propBoxes.push({
          minX: b.min.x - pad,
          maxX: b.max.x + pad,
          minZ: b.min.z - pad,
          maxZ: b.max.z + pad,
        });
      };

      const iMat = new THREE.Matrix4();
      const wMat = new THREE.Matrix4();
      assemblyGroup.traverse((obj) => {
        if (!obj.isMesh || obj === terrainMesh) return;
        if (obj.userData?.isSurfEffect || obj.material?.depthWrite === false) return;
        if (Array.isArray(obj.userData?.propBoxes)) {
          for (const pb of obj.userData.propBoxes) {
            box.min.set(pb.minX, pb.minY, pb.minZ);
            box.max.set(pb.maxX, pb.maxY, pb.maxZ);
            box.applyMatrix4(obj.matrixWorld);
            pushBox(box, obj);
          }
          return;
        }
        if (!obj.geometry?.boundingBox) obj.geometry?.computeBoundingBox();
        if (!obj.geometry?.boundingBox) return;
        if (obj.isInstancedMesh) {
          for (let i = 0; i < obj.count; i += 1) {
            obj.getMatrixAt(i, iMat);
            wMat.multiplyMatrices(obj.matrixWorld, iMat);
            box.copy(obj.geometry.boundingBox).applyMatrix4(wMat);
            pushBox(box, obj);
          }
        } else {
          box.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          pushBox(box, obj);
        }
      });
    }

    // Seaward vector pointing away from landing beach toward open ocean
    let seaX = landingPoi ? x0 - landingPoi.x : 0.0;
    let seaZ = landingPoi ? z0 - landingPoi.z : 1.0;
    const seaLen = Math.hypot(seaX, seaZ);
    if (seaLen > 1.0) {
      seaX /= seaLen;
      seaZ /= seaLen;
    } else {
      // Fallback: radially outward from island center
      const rLen = Math.max(1.0, Math.hypot(x0, z0));
      seaX = x0 / rLen;
      seaZ = z0 / rLen;
    }
    const tanX = -seaZ;
    const tanZ = seaX;
    // Broadside orientation parallel to shoreline displays the entire 16.4m canoe profile cleanly!
    const broadsideA = Math.atan2(tanX, tanZ);
    const broadsideB = broadsideA + Math.PI;

    const candidateYaws = [
      { yaw: broadsideA, pen: 0.0 },
      { yaw: broadsideB, pen: 0.1 },
      { yaw: broadsideA + 0.3, pen: 0.45 },
      { yaw: broadsideA - 0.3, pen: 0.45 },
      { yaw: broadsideB + 0.3, pen: 0.55 },
      { yaw: broadsideB - 0.3, pen: 0.55 },
      { yaw: nominal.yawRad, pen: 1.2 },
    ];

    // Full Vaka footprint sample grid: bow finial (-8.6m) to stern finial (+7.8m), crossbeams (+-3.0m) + margin
    const sampleLz = [-9.0, -6.0, -3.0, 0.0, 3.0, 5.8, 8.2];
    const sampleLx = [-3.3, -1.6, 0.0, 1.6, 3.3];
    const reefRay = largeSolidMeshes.length ? new THREE.Raycaster() : null;
    const reefOrigin = new THREE.Vector3();
    const reefDown = new THREE.Vector3(0, -1, 0);

    const evalCandidate = (cx, cz, yawRad, maxAllowedGroundY) => {
      const cy = Math.cos(yawRad);
      const sy = Math.sin(yawRad);
      let maxGroundY = -99.0;
      for (let iz = 0; iz < sampleLz.length; iz += 1) {
        const lz = sampleLz[iz];
        for (let ix = 0; ix < sampleLx.length; ix += 1) {
          const lx = sampleLx[ix];
          const wx = cx + lx * cy + lz * sy;
          const wz = cz - lx * sy + lz * cy;
          const gy = this.getGroundHeight(wx, wz);
          if (gy > maxGroundY) maxGroundY = gy;
          if (gy > maxAllowedGroundY) return { clear: false, propHit: false, maxGroundY };
          for (let p = 0; p < propBoxes.length; p += 1) {
            const b = propBoxes[p];
            if (wx >= b.minX && wx <= b.maxX && wz >= b.minZ && wz <= b.maxZ) {
              return { clear: false, propHit: true, maxGroundY };
            }
          }
        }
      }
      // Only raycast against large barrier-reef ring meshes when terrain + small props already passed!
      if (reefRay) {
        for (let iz = 0; iz < sampleLz.length; iz += 2) {
          const lz = sampleLz[iz];
          for (let ix = 0; ix < sampleLx.length; ix += 2) {
            const lx = sampleLx[ix];
            const wx = cx + lx * cy + lz * sy;
            const wz = cz - lx * sy + lz * cy;
            reefOrigin.set(wx, 40.0, wz);
            reefRay.set(reefOrigin, reefDown);
            const hits = reefRay.intersectObjects(largeSolidMeshes, false);
            if (hits.length && hits[0].point.y > maxAllowedGroundY) {
              return { clear: false, propHit: true, maxGroundY: hits[0].point.y };
            }
          }
        }
      }
      return { clear: true, propHit: false, maxGroundY };
    };

    const searchPass = (maxAllowedGroundY, maxSeaStep) => {
      let best = null;
      const latSteps = [0, -3, 3, -6, 6, -10, 10, -14, 14, -18, 18];
      for (let sea = -1.5; sea <= maxSeaStep; sea += 1.5) {
        for (let li = 0; li < latSteps.length; li += 1) {
          const lat = latSteps[li];
          const cx = x0 + seaX * sea + tanX * lat;
          const cz = z0 + seaZ * sea + tanZ * lat;
          const distFromNominal = Math.hypot(cx - x0, cz - z0);
          if (best && distFromNominal >= best.score) continue;

          for (let yi = 0; yi < candidateYaws.length; yi += 1) {
            const { yaw, pen } = candidateYaws[yi];
            const score = distFromNominal + pen + Math.abs(lat) * 0.25;
            if (best && score >= best.score) continue;
            const res = evalCandidate(cx, cz, yaw, maxAllowedGroundY);
            if (res.clear) {
              best = {
                x: cx,
                z: cz,
                yawRad: yaw,
                baseY: res.maxGroundY > -0.15 ? Math.max(0.0, res.maxGroundY + 0.16) : 0.0,
                maxGroundY: res.maxGroundY,
                score,
              };
            }
          }
        }
      }
      return best;
    };

    // Pass 1: Deep open water (ground <= -0.35m) near the landing cove
    const deepNear = searchPass(-0.35, 30.0);
    if (deepNear) return deepNear;

    // Pass 2: Deep open water further seaward (up to 64m, e.g. wide outer reef/motu)
    const deepFar = searchPass(-0.35, 64.0);
    if (deepFar) return deepFar;

    // Pass 3: Calm shallow turquoise lagoon water (below lagoon water surface y=0.255m, raised cleanly above sand)
    const lagoonNear = searchPass(0.23, 36.0);
    if (lagoonNear) return lagoonNear;

    return { x: x0, z: z0, yawRad: broadsideA, baseY: 0.0, maxGroundY: 0.0 };
  }

  _dockVakaAtLanding(elapsedSec, gameState) {
    if (!this.vakaRenderer?.root) return;
    const mc = this.resolvedMooredCanoe || this.spec.mooredCanoe;
    const baseY = mc.baseY ?? 0.0;
    const gentleBob = baseY + Math.sin(elapsedSec * 1.45) * 0.035;
    const gentleRoll = Math.sin(elapsedSec * 1.1) * 0.014;
    this.vakaRenderer.root.visible = true;
    this.vakaRenderer.root.position.set(mc.x, gentleBob, mc.z);
    this.vakaRenderer.root.rotation.set(0.0, mc.yawRad, gentleRoll);
    if (this.vakaRenderer.pouShadowBand) {
      this.vakaRenderer.pouShadowBand.visible = false;
    }
    if (this.vakaRenderer.playerHelmGroup) {
      this.vakaRenderer.playerHelmGroup.visible = false;
    }
    if (gameState) {
      const visibleBaskets = Math.max(0, Math.floor(gameState.loadedRations));
      this.vakaRenderer.rationBaskets.forEach((b, idx) => {
        b.visible = idx < visibleBaskets;
      });
      this.vakaRenderer.tier2Gunwales.forEach((g) => {
        g.visible = gameState.vakaTier >= 2;
      });
      this.vakaRenderer.pahuDrum.visible = gameState.vakaTier >= 2;
      if (this.vakaRenderer.secondMastGroup) {
        this.vakaRenderer.secondMastGroup.visible = gameState.vakaTier >= 3;
      }
      this.vakaRenderer.cargoBundles.forEach((b, idx) => {
        b.visible = idx < gameState.cargoItems.length;
      });
      const mooredHullState = { rollRad: gentleRoll, pitchRad: 0.0 };
      for (const [crewId, mesh] of Object.entries(this.vakaRenderer.crewMeshes)) {
        const visible = gameState.assignedCrew.includes(crewId);
        mesh.visible = visible;
        if (visible && this.vakaRenderer.crewRigs?.[crewId]) {
          animateCrewCharacterRig(
            this.vakaRenderer.crewRigs[crewId],
            elapsedSec,
            { hullState: mooredHullState, sailFlutter: 0.01 }
          );
        }
      }
      const isSailWorn = gameState.sailCondition < 55.0;
      const sailColors = computeSailVariantColors(gameState.sailColor);
      this.vakaRenderer.sailMat.color.setHex(
        isSailWorn ? sailColors.wornHex : sailColors.normalHex
      );
      this.vakaRenderer.sailSeamMat.color.setHex(
        isSailWorn ? sailColors.seamWornHex : sailColors.seamNormalHex
      );
      if (this.dyeBannerMat) {
        this.dyeBannerMat.color.setHex(sailColors.normalHex);
      }
      this.vakaRenderer.hullMat.color.setHex(
        gameState.hullCondition < 55.0 ? 0x663d20 : 0x8d532b
      );
    }
  }

  _registerCanonicalStructureColliders(asmGroup, islandYaw, scale) {
    const rawCols = asmGroup?.userData?.structureColliders;
    if (!Array.isArray(rawCols) || rawCols.length === 0) return;

    const cY = Math.cos(islandYaw);
    const sY = Math.sin(islandYaw);
    const playerPad = 0.42;

    // Protect initial spawn & canoe landing from accidental overlap (hut/elder/circle POIs interact from their surrounding ring)
    const protectedPts = [];
    if (this.spec?.initialSpawn) {
      protectedPts.push({ x: this.spec.initialSpawn.x, z: this.spec.initialSpawn.z, minClear: 1.0 });
    }
    for (const poi of this.spec?.pois || []) {
      if (poi.kind !== 'canoe') continue;
      protectedPts.push({ x: poi.x, z: poi.z, minClear: 0.9 });
    }

    const overlapsProtected = (ob) => {
      for (let i = 0; i < protectedPts.length; i += 1) {
        const pt = protectedPts[i];
        const dx = pt.x - ob.x;
        const dz = pt.z - ob.z;
        if (ob.type === 'obb') {
          const lx = dx * ob.ax + dz * ob.az;
          const lz = -dx * ob.az + dz * ob.ax;
          if (
            Math.abs(lx) < ob.hx + pt.minClear &&
            Math.abs(lz) < ob.hz + pt.minClear
          ) {
            return true;
          }
        } else if (Math.hypot(dx, dz) < ob.r + pt.minClear) {
          return true;
        }
      }
      return false;
    };

    for (let i = 0; i < rawCols.length; i += 1) {
      const col = rawCols[i];
      const wx = (col.x * cY + col.z * sY) * scale;
      const wz = (-col.x * sY + col.z * cY) * scale;
      let ob;
      if (col.shape === 'box') {
        const wax = col.ax * cY + col.az * sY;
        const waz = -col.ax * sY + col.az * cY;
        const whx = col.hx * scale;
        const whz = col.hz * scale;
        ob = {
          type: 'obb',
          x: wx,
          z: wz,
          hx: whx,
          hz: whz,
          ax: wax,
          az: waz,
          r: Math.hypot(whx, whz),
          pad: playerPad,
        };
      } else {
        ob = {
          x: wx,
          z: wz,
          r: col.r * scale + playerPad * 0.5,
        };
      }
      if (!overlapsProtected(ob)) {
        this.obstacles.push(ob);
      }
    }
  }

  _isInsideObstacle(x, z) {
    for (let i = 0; i < this.obstacles.length; i += 1) {
      const ob = this.obstacles[i];
      const dx = x - ob.x;
      const dz = z - ob.z;
      if (ob.type === 'obb') {
        const pad = ob.pad ?? 0.42;
        const lx = dx * ob.ax + dz * ob.az;
        const lz = -dx * ob.az + dz * ob.ax;
        if (Math.abs(lx) < ob.hx + pad && Math.abs(lz) < ob.hz + pad) {
          return true;
        }
      } else if (Math.hypot(dx, dz) < ob.r) {
        return true;
      }
    }
    return false;
  }

  _findStandablePoint(x, z) {
    const maxWalkRadius = this.gridHalfSpan - 8.0;
    const isStandable = (px, pz) =>
      Math.abs(px) <= maxWalkRadius &&
      Math.abs(pz) <= maxWalkRadius &&
      this.getGroundHeight(px, pz) >= -0.18 &&
      !this._isInsideObstacle(px, pz);

    if (isStandable(x, z)) return { x, z };

    // Step inward toward island center (0, 0) to snap offshore spawns onto dry beach
    const dist = Math.hypot(x, z);
    if (dist > 0.5) {
      const ux = -x / dist;
      const uz = -z / dist;
      for (let step = 1.0; step <= dist; step += 1.5) {
        const cx = x + ux * step;
        const cz = z + uz * step;
        if (isStandable(cx, cz)) return { x: cx, z: cz };
      }
    }
    return { x, z };
  }

  _tryMovePlayer(dx, dz) {
    if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return 0.0;

    const startX = this.playerPos.x;
    const startZ = this.playerPos.z;
    const curH = this.getGroundHeight(startX, startZ);
    const maxWalkRadius = this.gridHalfSpan - 8.0;

    const canStandAt = (nx, nz) => {
      if (Math.abs(nx) > maxWalkRadius || Math.abs(nz) > maxWalkRadius) {
        return false;
      }
      const nh = this.getGroundHeight(nx, nz);
      if (curH < -0.24) {
        if (nh < curH - 0.05) return false;
      } else if (nh < -0.24) {
        return false;
      }
      const stepDist = Math.max(0.05, Math.hypot(nx - startX, nz - startZ));
      const uphillSlope = (nh - curH) / stepDist;
      if (uphillSlope > 0.92 && nh > 14.0) return false;
      return true;
    };

    let nextX = startX + dx;
    let nextZ = startZ + dz;

    if (!canStandAt(nextX, nextZ)) {
      if (canStandAt(startX + dx, startZ)) {
        nextX = startX + dx;
        nextZ = startZ;
      } else if (canStandAt(startX, startZ + dz)) {
        nextX = startX;
        nextZ = startZ + dz;
      } else {
        return 0.0;
      }
    }

    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < this.obstacles.length; i += 1) {
        const ob = this.obstacles[i];
        const ox = nextX - ob.x;
        const oz = nextZ - ob.z;
        if (ob.type === 'obb') {
          const pad = ob.pad ?? 0.42;
          const limX = ob.hx + pad;
          const limZ = ob.hz + pad;
          const lx = ox * ob.ax + oz * ob.az;
          const lz = -ox * ob.az + oz * ob.ax;
          const penX = limX - Math.abs(lx);
          const penZ = limZ - Math.abs(lz);
          if (penX > 0 && penZ > 0) {
            let nlx = lx;
            let nlz = lz;
            if (penX < penZ) {
              nlx = lx >= 0 ? limX : -limX;
            } else {
              nlz = lz >= 0 ? limZ : -limZ;
            }
            nextX = ob.x + nlx * ob.ax - nlz * ob.az;
            nextZ = ob.z + nlx * ob.az + nlz * ob.ax;
          }
        } else {
          const d = Math.hypot(ox, oz);
          if (d < ob.r && d > 1e-4) {
            nextX = ob.x + (ox / d) * ob.r;
            nextZ = ob.z + (oz / d) * ob.r;
          }
        }
      }
    }

    const moved = Math.hypot(nextX - startX, nextZ - startZ);
    this.playerPos.x = nextX;
    this.playerPos.z = nextZ;
    this.playerPos.y = Math.max(-0.08, this.getGroundHeight(nextX, nextZ));
    return moved;
  }

  _syncCamera(blendAlpha, camera) {
    this.camTarget.set(
      this.playerPos.x,
      this.playerPos.y + 1.48,
      this.playerPos.z
    );

    const horizDist = Math.cos(this.camPitchRad) * this.camDist;
    const vertDist = Math.sin(this.camPitchRad) * this.camDist;

    const cx = this.camTarget.x + Math.sin(this.camYawRad) * horizDist;
    const cz = this.camTarget.z + Math.cos(this.camYawRad) * horizDist;
    const groundAtCam = this.getGroundHeight(cx, cz);
    const cy = Math.max(groundAtCam + 1.25, this.camTarget.y + vertDist);

    this.camDesiredPos.set(cx, cy, cz);

    if (camera) {
      if (blendAlpha >= 0.999) {
        camera.position.copy(this.camDesiredPos);
      } else {
        camera.position.lerp(this.camDesiredPos, blendAlpha);
      }
      const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const h =
        typeof window !== 'undefined' ? Math.max(1, window.innerHeight) : 720;
      const targetFov = computeAdaptiveFovDeg(56.0, w, h);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(this.camTarget);
      camera.updateMatrixWorld();
    }
  }

  update(
    dtSec,
    elapsedSec,
    {
      gameState,
      oceanSim,
      camera,
      keysDown,
      touchMoveVec = null,
      inputBlocked = false,
      hideLabels = false,
    }
  ) {
    if (!this.active) return null;

    const dt = Math.min(0.1, Math.max(0.001, dtSec));

    if (!inputBlocked && keysDown) {
      if (keysDown.has('KeyQ')) this.camYawRad += 1.45 * dt;
      if (keysDown.has('KeyE')) this.camYawRad -= 1.45 * dt;
    }

    let moveRight = 0.0;
    let moveFwd = 0.0;
    let touchSprint = false;
    if (!inputBlocked) {
      if (keysDown) {
        if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) moveFwd += 1.0;
        if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) moveFwd -= 1.0;
        if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) moveRight -= 1.0;
        if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) moveRight += 1.0;
      }
      if (touchMoveVec) {
        moveRight += touchMoveVec.x || 0.0;
        moveFwd += touchMoveVec.y || 0.0;
        touchSprint = Boolean(touchMoveVec.sprint);
      }
    }

    const inputMag = Math.hypot(moveRight, moveFwd);
    let movedDist = 0.0;

    if (inputMag > 0.01) {
      const nr = moveRight / inputMag;
      const nf = moveFwd / inputMag;
      const throttle = Math.min(1.0, inputMag);

      const fwdX = -Math.sin(this.camYawRad);
      const fwdZ = -Math.cos(this.camYawRad);
      const rightX = Math.cos(this.camYawRad);
      const rightZ = -Math.sin(this.camYawRad);

      const worldDirX = fwdX * nf + rightX * nr;
      const worldDirZ = fwdZ * nf + rightZ * nr;

      const isSprinting = Boolean(
        touchSprint ||
          (keysDown && (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight')))
      );
      const speed =
        (isSprinting ? this.spec.sprintSpeedMps : this.spec.walkSpeedMps) *
        throttle;

      movedDist = this._tryMovePlayer(
        worldDirX * speed * dt,
        worldDirZ * speed * dt
      );

      const targetYaw = Math.atan2(-worldDirX, -worldDirZ);
      const diffDeg = wrapDeg180(
        ((targetYaw - this.playerYawRad) * 180.0) / Math.PI
      );
      this.playerYawRad +=
        ((diffDeg * Math.PI) / 180.0) * Math.min(1.0, 12.0 * dt);
    }

    const targetWalk = movedDist > 0.002 ? 1.0 : 0.0;
    this.walkAmount += (targetWalk - this.walkAmount) * Math.min(1.0, 10.5 * dt);
    if (movedDist > 0.0005) {
      this.stridePhase += movedDist * 2.55;
    }

    const activeRig = this._getOrCreatePlayerRig(gameState?.difficulty);
    if (this.activePlayerRig !== activeRig) {
      for (const r of Object.values(this.playerRigs)) {
        r.root.visible = r === activeRig;
      }
      this.activePlayerRig = activeRig;
    } else {
      activeRig.root.visible = true;
    }

    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.playerYawRad;
    animatePlayerCharacterAshore(activeRig, elapsedSec, {
      walkAmount: this.walkAmount,
      stridePhase: this.stridePhase,
      windStrength: 0.52,
    });

    if (this.vakaRenderer?.sunLight && oceanSim?.sunState) {
      const sun = oceanSim.sunState;
      const azRad = (sun.azDeg * Math.PI) / 180.0;
      const altRad = (Math.max(12.0, sun.altDeg) * Math.PI) / 180.0;
      const cosAlt = Math.cos(altRad);
      const sx = Math.sin(azRad) * cosAlt;
      const sy = Math.sin(altRad);
      const sz = -Math.cos(azRad) * cosAlt;

      this.vakaRenderer.sunLight.target.position.set(
        this.playerPos.x,
        this.playerPos.y + 1.0,
        this.playerPos.z
      );
      this.vakaRenderer.sunLight.position.set(
        this.playerPos.x + sx * 24.0,
        this.playerPos.y + sy * 24.0,
        this.playerPos.z + sz * 24.0
      );
      this.vakaRenderer.sunLight.intensity = 1.68 * sun.daylightFactor;
      this.vakaRenderer.sunLight.castShadow = sun.daylightFactor > 0.025;
      this.vakaRenderer.hemiLight.intensity = 0.42 + 0.56 * sun.daylightFactor;
    }

    this._dockVakaAtLanding(elapsedSec, gameState);

    for (let i = 0; i < this.npcEntries.length; i += 1) {
      const npc = this.npcEntries[i];
      const dNpc = Math.hypot(
        this.playerPos.x - npc.watchX,
        this.playerPos.z - npc.watchZ
      );
      animatePlayerCharacterAshore(npc.rig, elapsedSec + i * 1.1, {
        walkAmount: 0.0,
        holdsStaffRight: Boolean(npc.holdsStaffRight),
        gestureWave: smoothstep(12.0, 6.5, dNpc),
      });
    }

    for (let i = 0; i < this.torchFlames.length; i += 1) {
      const tf = this.torchFlames[i];
      const flicker = 0.9 + 0.16 * Math.sin(elapsedSec * 11.5 + tf.phase);
      tf.mesh.scale.set(flicker, 0.88 + 0.24 * flicker, flicker);
      tf.mesh.position.y = tf.baseY + (flicker - 1.0) * 0.05;
    }

    this._updateLagoonBirds(dt, elapsedSec);
    updateSharedFoliageWindTime(elapsedSec);
    if (this.islandLife) {
      this.islandLife.update(dt, elapsedSec, this.playerPos);
    }

    if (this.detailedAssembly?.update) {
      const sun = oceanSim?.sunState;
      this.detailedAssembly.update(elapsedSec, {
        sunDir: this._shoreSunDir,
        daylight: sun?.daylightFactor ?? 0.92,
        twilight: sun?.twilightFactor ?? 0.14,
        alpha: 1.0,
        swellFromAz: oceanSim?.getPrimarySwellFromAz?.(),
      });
    }

    if (this.peakCloudMat && oceanSim?.sunState) {
      updateCloudMaterialUniforms(this.peakCloudMat, {
        sunDir: this._shoreSunDir,
        daylight: oceanSim.sunState.daylightFactor,
        twilight: oceanSim.sunState.twilightFactor,
        opacity: 0.95,
        elapsedSec,
      });
    }

    this._updateMarchingClouds(dt, elapsedSec, oceanSim);

    this._syncCamera(Math.min(1.0, 9.5 * dt), camera);

    let nearestPoi = null;
    let nearestDist = Infinity;

    for (const poi of this.spec.pois) {
      const d = Math.hypot(this.playerPos.x - poi.x, this.playerPos.z - poi.z);
      const vis = this.poiVisuals[poi.id];
      const isInside = d <= poi.triggerRadiusM;

      if (vis) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);
        vis.ringMat.opacity = isInside
          ? 0.78 + 0.18 * pulse
          : 0.34 + 0.1 * pulse;
        vis.ringMat.color.setHex(isInside ? 0x3ef0d0 : 0xf4c96b);
      }

      if (isInside && d < nearestDist) {
        nearestDist = d;
        nearestPoi = poi;
      }
    }

    this.activePoi = nearestPoi;
    this._updateProjectedPoiTags(camera, hideLabels);

    return nearestPoi;
  }

  _updateProjectedPoiTags(camera, hideLabels = false) {
    if (!camera || !this.labelLayerEl) return;
    if (hideLabels) {
      for (const el of Object.values(this.poiBadgeEls)) {
        el.classList.add('hidden');
      }
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const proj = this._projTmp;

    for (const poi of this.spec.pois) {
      const el = this.poiBadgeEls[poi.id];
      if (!el) continue;

      const py =
        this.getGroundHeight(poi.x, poi.z) +
        (poi.kind === 'elder' ? 3.8 : poi.kind === 'hut' ? 3.5 : 2.7);
      proj.set(poi.x, py, poi.z);
      const distCam = proj.distanceTo(camera.position);
      proj.project(camera);

      if (proj.z > 1.0 || proj.z < -1.0 || distCam > 95.0) {
        el.classList.add('hidden');
        continue;
      }

      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < 40 || sy > h - 40) {
        el.classList.add('hidden');
        continue;
      }

      el.classList.remove('hidden');
      el.classList.toggle('active-poi', this.activePoi?.id === poi.id);
      el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    }
  }

  _spawnMarchingClouds(count = 4) {
    const safeCount = Math.min(4, Math.max(1, count));
    this._marchWindYawRad = Math.random() * Math.PI * 2.0;
    this.marchingClouds = [];

    for (let i = 0; i < safeCount; i += 1) {
      const variantKey =
        TRADE_CLOUD_VARIANT_KEYS[
          Math.floor(Math.random() * TRADE_CLOUD_VARIANT_KEYS.length)
        ] || 'trade_0';
      const sculpted = createSculptedCloudMesh(variantKey, { opacity: 0.0 });
      sculpted.mesh.userData.sharedGeometries = true;
      this.root.add(sculpted.mesh);

      const mc = {
        mesh: sculpted.mesh,
        mat: sculpted.material,
        progress: (i + Math.random() * 0.7) / safeCount,
        speed: 0.011,
        lateralOffset: 0.0,
        altY: 60.0,
        baseScale: 0.65,
        yawJitter: 0.0,
        spanDist: 540.0,
      };
      this._assignMarchingCloudTraits(mc);
      this.marchingClouds.push(mc);
    }
  }

  _assignMarchingCloudTraits(mc) {
    const minBaseAlt = Math.max(46.0, this.islandPeakPos.y + 14.0);
    mc.speed = 0.011 + Math.random() * 0.008;
    mc.lateralOffset = (Math.random() - 0.5) * 420.0;
    mc.altY = minBaseAlt + Math.random() * 28.0;
    mc.baseScale = 0.52 + Math.random() * 0.34;
    mc.yawJitter = (Math.random() - 0.5) * 0.55;
  }

  _updateMarchingClouds(dt, elapsedSec, oceanSim) {
    if (!this.marchingClouds.length) return;
    const sun = oceanSim?.sunState;
    const sunDir = this._shoreSunDir;
    const daylight = sun?.daylightFactor ?? 0.92;
    const twilight = sun?.twilightFactor ?? 0.14;

    const dirX = Math.sin(this._marchWindYawRad);
    const dirZ = Math.cos(this._marchWindYawRad);
    const perpX = dirZ;
    const perpZ = -dirX;

    for (const mc of this.marchingClouds) {
      const nextProgress = mc.progress + dt * mc.speed;
      if (nextProgress >= 1.0) {
        mc.progress = nextProgress % 1.0;
        this._assignMarchingCloudTraits(mc);
      } else {
        mc.progress = nextProgress;
      }

      const along = (mc.progress - 0.5) * mc.spanDist;
      mc.mesh.position.set(
        dirX * along + perpX * mc.lateralOffset,
        mc.altY,
        dirZ * along + perpZ * mc.lateralOffset
      );
      mc.mesh.rotation.y = this._marchWindYawRad + mc.yawJitter;

      const fadeEnv =
        smoothstep(0.0, 0.22, mc.progress) *
        smoothstep(0.0, 0.22, 1.0 - mc.progress);
      const opacity = 0.88 * fadeEnv;
      mc.mesh.scale.setScalar(mc.baseScale * (0.85 + 0.15 * fadeEnv));
      mc.mesh.visible = opacity > 0.005;

      if (mc.mesh.visible) {
        updateCloudMaterialUniforms(mc.mat, {
          sunDir,
          daylight,
          twilight,
          opacity,
          lapaGlow: 0.0,
          elapsedSec,
        });
      }
    }
  }
}
