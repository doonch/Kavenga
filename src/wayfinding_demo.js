/**
 * 50-Second Wayfinding Showcase Cinematic (`wayfinding_demo.html`).
 *
 * Theme: "You're in the middle of the ocean… but you're not lost."
 * Showcases all five traditional Polynesian wayfinding cues in Kavenga—
 * Ocean Wakes & Swells, Clouds (trade cumulus & lagoon-lit te lapa),
 * Homing Seabirds, Leaping Reef Fish, and the Star Path—culminating in
 * the carved Kavenga banner appearing at golden sunset.
 *
 * 8-Beat Storyboard:
 *   1. [ 0.0s –  8.0s]  High midday wide establishing shot ("In the middle of the ocean… No map. No compass. No GPS.")
 *   2. [ 8.0s – 12.5s]  Swoop low behind the stern ("You are not lost. You only have to… observe.")
 *   3. [12.5s – 18.5s]  Ocean Wakes & Swells — twin-hull foaming wake + crosswind leeway + 4-beat swells
 *   4. [18.5s – 24.5s]  Clouds — marching trade-wind cumulus & turquoise lagoon-lit te lapa cloud
 *   5. [24.5s – 30.5s]  Birds — homing White Terns & Brown Boobies flying toward sculpted Huahine
 *   6. [30.5s – 36.0s]  Fish — silver Pacific Bonito leaping beside the hull in deep twilight
 *   7. [36.0s – 43.0s]  Stars — pure starlit night with staged lines -> cutout reveal of The Horse
 *   8. [43.0s – 50.0s+] Sunset Banner Finale — sun sinking behind the Crimson Kura Vaka Moana
 */

import * as THREE from 'three';
import { initPWA, setScreenWakeLock } from './pwa.js';
import {
  DepartureWindow,
  Difficulty,
  GameConstants,
} from './core/gameConstants.js';
import { GameState } from './core/gameState.js';
import { NAVIGATION_STARS } from './data/constellationsData.js';
import { SONGS } from './data/songsData.js';
import { altAzToDirectionVec3 } from './simulation/celestialSim.js';
import { OceanSim } from './simulation/oceanSim.js';
import {
  TRADE_CLOUD_VARIANT_KEYS,
  createSculptedCloudMesh,
  updateCloudMaterialUniforms,
} from './rendering/CloudSculptBuilder.js';
import {
  applyDetailedIslandAlpha,
  createDetailedIslandAssembly,
  getIslandApproachOrientationRad,
} from './rendering/IslandTerrainBuilder.js';
import { SkyDomeRenderer } from './rendering/SkyDomeRenderer.js';
import { OceanRenderer } from './rendering/OceanRenderer.js';
import { VakaRenderer } from './rendering/VakaRenderer.js';
import { WorldCuesRenderer } from './rendering/WorldCuesRenderer.js';

const CRIMSON_KURA_SAIL_HEX = '#b83227';

// Storyboard timestamps (seconds)
const T_SWOOP_START = 8.0;
const T_WAKES_START = 12.5;
const T_CLOUDS_START = 18.5;
const T_BIRDS_START = 24.5;
const T_FISH_START = 30.5;
const T_STARS_START = 36.0;
const T_SUNSET_START = 43.0;

const T_BANNER_IN = T_SUNSET_START + 0.6;
const T_SUBTITLE_IN = T_SUNSET_START + 3.2;
const T_ACTIONS_IN = T_SUNSET_START + 5.8;

const DUSK_START_SOLAR_HOUR = 17.74;
const DUSK_END_SOLAR_HOUR = 18.92;
const IN_GAME_SOLAR_HOURS_PER_SEC = 1.0 / GameConstants.REAL_SECONDS_PER_GAME_HOUR;
const SUN_HORIZON_TOUCH_ALT_DEG = 0.5;

const STAR_LAT_DEG = -11.5;
const STAR_SOLAR_RA_DEG = 238.0;
const CUTOUT_PEAK_OPACITY = 0.78;

const HUAHINE_POS = Object.freeze({ x: 182.0, y: 0.52, z: -129.0 });
const CLOUD_SUN_DIR = new THREE.Vector3(-0.68, 0.42, 0.60).normalize();

// Narrative caption windows (zero cardinals / zero degrees)
const CAPTION_BEATS = Object.freeze([
  {
    id: 'open_1',
    startSec: 0.8,
    endSec: 4.0,
    kicker: '',
    line: 'In the middle of the ocean…',
    sub: '',
  },
  {
    id: 'open_2',
    startSec: 4.4,
    endSec: 7.8,
    kicker: '',
    line: 'No map. No compass. No GPS.',
    sub: '',
  },
  {
    id: 'observe',
    startSec: 8.5,
    endSec: 12.1,
    kicker: '',
    line: 'You are not lost.',
    sub: 'You only have to… observe.',
  },
  {
    id: 'wakes',
    startSec: 13.0,
    endSec: 18.0,
    kicker: 'Ocean Wakes & Swells',
    line: 'Read the swells and the wake.',
    sub: '',
  },
  {
    id: 'clouds',
    startSec: 19.0,
    endSec: 24.0,
    kicker: 'Clouds',
    line: 'Follow the clouds over unseen shores.',
    sub: '',
  },
  {
    id: 'birds',
    startSec: 25.0,
    endSec: 30.0,
    kicker: 'Birds',
    line: 'Trust the birds returning home.',
    sub: '',
  },
  {
    id: 'fish',
    startSec: 31.0,
    endSec: 35.5,
    kicker: 'Fish',
    line: 'Watch the fish of the currents.',
    sub: '',
  },
  {
    id: 'stars',
    startSec: 36.5,
    endSec: 42.4,
    kicker: 'Stars',
    line: 'Sail the Star Path.',
    sub: '',
  },
]);

function clamp01(v) {
  return v < 0.0 ? 0.0 : v > 1.0 ? 1.0 : v;
}

function smootherstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function buildConstellationStarSet(constellationId) {
  const set = new Set();
  for (const st of Object.values(NAVIGATION_STARS)) {
    if (st.constellation === constellationId && st.id !== 'steadfast_peg') {
      set.add(st.id);
    }
  }
  return set;
}

class KavengaWayfindingDirector {
  constructor() {
    this.container = document.getElementById('wayfinding-webgl');
    this.captionEl = document.getElementById('wf-caption');
    this.captionKickerEl = document.getElementById('wf-caption-kicker');
    this.captionLineEl = document.getElementById('wf-caption-line');
    this.captionSubEl = document.getElementById('wf-caption-sub');
    this.bannerEl = document.getElementById('wf-banner');
    this.subtitleEl = document.getElementById('wf-subtitle');
    this.actionsWrapEl = document.getElementById('wf-actions-wrap');
    this.replayBtnEl = document.getElementById('btn-wf-replay');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      54.0,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.25,
      1900.0
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this._webglContextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._webglContextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._webglContextLost = false;
    });
    this.container.appendChild(this.renderer.domElement);

    // Fully upgraded Tier-3 Vaka Moana with Crimson Kura red sails & unmarked sky
    this.gameState = new GameState();
    this.gameState.difficulty = Difficulty.MEDIUM;
    this.gameState.masterReplayUnlocked = false;
    this.gameState.learnedConstellations = {};
    this.gameState.vakaTier = 3;
    this.gameState.hullCondition = 100.0;
    this.gameState.sailCondition = 100.0;
    this.gameState.lashingCondition = 100.0;
    this.gameState.setSailColor(CRIMSON_KURA_SAIL_HEX);
    this.gameState.cargoItems = ['seed_yams', 'tapa_cloth_bales', 'fresh_gourds'];
    this.gameState.assignedCrew = [];

    this.oceanSim = new OceanSim();
    this.oceanSim.startVoyage(
      SONGS.song_07,
      DepartureWindow.HIGH_NOON,
      this.gameState
    );
    this.oceanSim.rationsRemaining = 8.0;
    this.oceanSim.pos.x = -9999.0;
    this.oceanSim.pos.y = -9999.0;
    this.oceanSim.detections = [];
    this.oceanSim.latDeg = STAR_LAT_DEG;
    this.oceanSim.fromLatDeg = STAR_LAT_DEG;
    this.oceanSim.toLatDeg = STAR_LAT_DEG;
    this.oceanSim.headingDeg = 180.0;
    this.oceanSim.solarRaDeg = 0.0;

    this._demoVerse = {
      ...this.oceanSim.getCurrentVerse(),
      weather: 'clear',
    };
    this.oceanSim.getCurrentVerse = () => this._demoVerse;

    // Core 3D Renderers (null labelLayerEl -> zero star name labels)
    this.skyRenderer = new SkyDomeRenderer(this.scene, null);
    this.oceanRenderer = new OceanRenderer(this.scene);
    this.vakaRenderer = new VakaRenderer(this.scene);
    this.worldCues = new WorldCuesRenderer(this.scene);
    this.worldCues.group.visible = false;

    // Supplemental nocturnal, twilight, and fish-splash lighting
    this.starlightHemi = new THREE.HemisphereLight(0x88b0f0, 0x162840, 0.0);
    this.scene.add(this.starlightHemi);

    this.moonRimLight = new THREE.DirectionalLight(0xa4c8ff, 0.0);
    this.moonRimLight.position.set(-14.0, 12.0, 8.0);
    this.scene.add(this.moonRimLight);

    this.deckWarmFill = new THREE.PointLight(0xffcb88, 0.0, 24.0, 1.35);
    this.deckWarmFill.position.set(-2.2, 3.2, 1.8);
    this.scene.add(this.deckWarmFill);

    this.fishSpotLight = new THREE.PointLight(0xbbe4ff, 0.0, 22.0, 1.25);
    this.fishSpotLight.position.set(-6.5, 5.2, 0.8);
    this.scene.add(this.fishSpotLight);

    this.horseStarSet = buildConstellationStarSet('the_horse');

    // Build cue assemblies
    this._buildCloudArmadaAndLapa();
    this._buildHuahineBackdrop();
    this._buildHomingBirdFlocks();
    this._buildLeapingFishSchool();

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this.elapsedSec = 0.0;
    this._activeStage = -1;
    this._activeCaptionId = null;
    this._bannerShown = false;
    this._subtitleShown = false;
    this._actionsShown = false;
    this._lastTimeMs = performance.now();

    this._bindEvents();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  _buildCloudArmadaAndLapa() {
    this.cloudsGroup = new THREE.Group();
    this.cloudsGroup.visible = false;
    this.scene.add(this.cloudsGroup);

    this.tradeClouds = [];
    const cloudCount = 24;
    const marchHeadingRad = Math.atan2(-0.56, -0.82);

    for (let i = 0; i < cloudCount; i += 1) {
      const archetypeKey =
        TRADE_CLOUD_VARIANT_KEYS[i % TRADE_CLOUD_VARIANT_KEYS.length];
      const sculpted = createSculptedCloudMesh(archetypeKey, { opacity: 0.98 });
      const holder = new THREE.Group();
      const scale = 0.82 + (i % 4) * 0.14;
      holder.scale.setScalar(scale);
      holder.rotation.y = marchHeadingRad + ((i % 5) - 2) * 0.16;
      holder.add(sculpted.mesh);
      this.cloudsGroup.add(holder);

      const col = i % 8;
      const tier = Math.floor(i / 8);
      const azDeg = 6.0 + col * 14.5 + (tier - 1) * 4.5;
      const azRad = (azDeg * Math.PI) / 180.0;
      const dist = 112.0 + tier * 64.0 + ((i * 19) % 24);
      const elevSlope = 0.16 + ((i * 3 + tier) % 4) * 0.06;

      const startX = Math.sin(azRad) * dist;
      const startZ = -Math.cos(azRad) * dist;
      const startY = 8.0 + dist * elevSlope;
      const speed = 16.0 + (i % 4) * 2.4;

      this.tradeClouds.push({
        holder,
        mat: sculpted.material,
        startX,
        startY,
        startZ,
        vx: -0.56 * speed,
        vz: -0.82 * speed,
      });
    }

    // Hero stationary lagoon-reflected te lapa cloud glowing turquoise on its underbelly
    const lapaSculpt = createSculptedCloudMesh('lapa', { opacity: 0.99 });
    this.lapaCloudHolder = new THREE.Group();
    this.lapaCloudHolder.position.set(56.0, 26.0, -132.0);
    this.lapaCloudHolder.scale.setScalar(1.65);
    this.lapaCloudHolder.add(lapaSculpt.mesh);
    this.lapaCloudMat = lapaSculpt.material;
    this.cloudsGroup.add(this.lapaCloudHolder);
  }

  _buildHuahineBackdrop() {
    this.huahineGroup = new THREE.Group();
    this.huahineGroup.visible = false;
    this.huahineGroup.position.set(
      HUAHINE_POS.x,
      HUAHINE_POS.y,
      HUAHINE_POS.z
    );
    this.huahineGroup.lookAt(0.0, HUAHINE_POS.y, 0.0);

    const huahineAssembly = createDetailedIslandAssembly('huahine');
    huahineAssembly.group.rotation.y = getIslandApproachOrientationRad('huahine');
    applyDetailedIslandAlpha(huahineAssembly, 1.0);
    this.huahineGroup.add(huahineAssembly.group);

    const peakSculpt = createSculptedCloudMesh('peak', { opacity: 0.94 });
    peakSculpt.mesh.position.set(0.0, 66.0, 0.0);
    peakSculpt.mesh.scale.setScalar(0.95);
    this.huahinePeakMat = peakSculpt.material;
    this.huahineGroup.add(peakSculpt.mesh);

    this.scene.add(this.huahineGroup);
  }

  _buildHomingBirdFlocks() {
    this.birdsGroup = new THREE.Group();
    this.birdsGroup.visible = false;
    this.scene.add(this.birdsGroup);

    this.birds = [];
    const flockSpecs = [
      { count: 7, species: 'white_tern', baseX: -2.0, baseY: 6.4, baseZ: -11.5, speed: 15.0, targetY: 22.0, scale: 1.55 },
      { count: 6, species: 'brown_booby', baseX: 10.0, baseY: 14.5, baseZ: -18.5, speed: 14.6, targetY: 48.0, scale: 1.72 },
      { count: 6, species: 'white_tern', baseX: 9.0, baseY: 4.2, baseZ: -15.5, speed: 16.0, targetY: 14.0, scale: 1.48 },
    ];

    flockSpecs.forEach((fs, fIdx) => {
      const dx = HUAHINE_POS.x - fs.baseX;
      const dy = fs.targetY - fs.baseY;
      const dz = HUAHINE_POS.z - fs.baseZ;
      const dLen = Math.hypot(dx, dy, dz) || 1.0;
      const ux = dx / dLen;
      const uy = dy / dLen;
      const uz = dz / dLen;

      const hLen = Math.hypot(ux, uz) || 1.0;
      const sideX = -uz / hLen;
      const sideZ = ux / hLen;

      const vx = ux * fs.speed;
      const vy = uy * fs.speed;
      const vz = uz * fs.speed;
      const yaw = Math.atan2(-vx, -vz);

      for (let i = 0; i < fs.count; i += 1) {
        const rank = i - (fs.count - 1) * 0.5;
        const vLag = Math.abs(rank) * 1.55 + (i % 2) * 0.45;
        const entry = this.worldCues.createSeabird(fs.species, { opaque: true });
        const holder = new THREE.Group();
        holder.scale.setScalar(fs.scale);
        holder.rotation.y = yaw;
        holder.add(entry.root);
        this.birdsGroup.add(holder);

        this.birds.push({
          holder,
          entry,
          phase: fIdx * 1.7 + i * 0.85,
          speedScale: 1.1 + (i % 3) * 0.08,
          startX: fs.baseX + sideX * rank * 1.35 - ux * vLag,
          startY: fs.baseY + (i % 3) * 0.42 - Math.abs(rank) * 0.12,
          startZ: fs.baseZ + sideZ * rank * 1.35 - uz * vLag,
          vx,
          vy,
          vz,
        });
      }
    });
  }

  _buildLeapingFishSchool() {
    this.fishGroup = new THREE.Group();
    this.fishGroup.visible = false;
    this.scene.add(this.fishGroup);

    const ringGeo = new THREE.RingGeometry(0.14, 0.28, 20);
    ringGeo.rotateX(-Math.PI * 0.5);

    this.fish = [];
    const slots = [
      { x: -4.4, z: 2.4, dirZ: -1.0, phase: 0.2, speed: 3.3, height: 1.62, dist: 3.1, scale: 1.3 },
      { x: -5.6, z: 0.9, dirZ: -1.0, phase: 1.25, speed: 3.15, height: 1.82, dist: 3.4, scale: 1.36 },
      { x: -4.1, z: -0.9, dirZ: -1.0, phase: 2.35, speed: 3.5, height: 1.48, dist: 2.9, scale: 1.22 },
      { x: -6.3, z: 3.1, dirZ: -1.0, phase: 3.2, speed: 3.2, height: 1.74, dist: 3.3, scale: 1.32 },
      { x: -5.0, z: -2.3, dirZ: -1.0, phase: 4.1, speed: 3.4, height: 1.56, dist: 3.0, scale: 1.25 },
      { x: -6.8, z: -0.3, dirZ: -1.0, phase: 5.0, speed: 3.1, height: 1.86, dist: 3.5, scale: 1.38 },
      { x: -4.6, z: 3.8, dirZ: -1.0, phase: 5.7, speed: 3.45, height: 1.52, dist: 3.1, scale: 1.24 },
      { x: -5.9, z: -1.6, dirZ: -1.0, phase: 0.8, speed: 3.25, height: 1.68, dist: 3.2, scale: 1.28 },
    ];

    for (const sl of slots) {
      const mesh = this.worldCues.createBonitoFish({ cloneMaterials: true });
      mesh.scale.setScalar(sl.scale);
      this.fishGroup.add(mesh);

      const splashMat = new THREE.MeshBasicMaterial({
        color: 0xdff4ff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const splash = new THREE.Mesh(ringGeo, splashMat);
      this.fishGroup.add(splash);

      this.fish.push({
        ...sl,
        mesh,
        tailPivot: mesh.userData.tailPivot || null,
        splash,
        splashMat,
      });
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    this.replayBtnEl?.addEventListener('click', () => {
      this.restart();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') {
        this.restart();
      } else if (e.key === 'Escape' && this.elapsedSec < T_SUNSET_START) {
        this.elapsedSec = T_SUNSET_START;
      }
    });
  }

  restart() {
    this.elapsedSec = 0.0;
    this._activeStage = -1;
    this._activeCaptionId = null;
    this._bannerShown = false;
    this._subtitleShown = false;
    this._actionsShown = false;
    this.captionEl?.classList.remove('visible');
    this.bannerEl?.classList.remove('visible');
    this.subtitleEl?.classList.remove('visible');
    this.actionsWrapEl?.classList.remove('visible');
  }

  _resolveStage(t) {
    if (t < T_SWOOP_START) return 0;   // 1. High midday open ocean
    if (t < T_WAKES_START) return 1;   // 2. Swoop behind stern ("observe")
    if (t < T_CLOUDS_START) return 2;  // 3. Ocean wakes & swells
    if (t < T_BIRDS_START) return 3;   // 4. Clouds + te lapa lagoon glow
    if (t < T_FISH_START) return 4;    // 5. Homing birds + Huahine
    if (t < T_STARS_START) return 5;   // 6. Leaping fish in dusk twilight
    if (t < T_SUNSET_START) return 6;  // 7. Pure starry night + The Horse reveal
    return 7;                          // 8. Sunset banner finale
  }

  _applyStageEnvironment(t, dtSec) {
    const stage = this._resolveStage(t);
    this._activeStage = stage;

    let solarHour = 12.2;
    let solarRaDeg = 0.0;
    let headingDeg = 180.0;
    let leewayOverride = null;
    let showClouds = false;
    let showBirds = false;
    let showFish = false;
    let fovTarget = 54.0;

    if (stage === 0 || stage === 1) {
      solarHour = 12.2;
      headingDeg = 180.0;
    } else if (stage === 2) {
      // Afternoon ocean wakes & swells with pronounced crosswind leeway angle
      solarHour = 14.4;
      headingDeg = 180.0;
      const u = smootherstep(T_WAKES_START, T_CLOUDS_START, t);
      leewayOverride = lerp(9.5, 14.5, u);
    } else if (stage === 3) {
      // Golden afternoon marching trade clouds + turquoise lagoon-lit te lapa cloud
      solarHour = 16.4;
      headingDeg = 180.0;
      showClouds = true;
    } else if (stage === 4) {
      // Crisp over-shoulder morning sun illuminating Huahine & white terns
      solarHour = 9.55;
      headingDeg = 180.0;
      showBirds = true;
    } else if (stage === 5) {
      // Deep blue twilight with silver Pacific Bonito leaping next to the port hull
      solarHour = 18.42;
      headingDeg = 180.0;
      showFish = true;
    } else if (stage === 6) {
      // Pure starlit midnight facing North (heading 0) with The Horse rising ahead
      const localT = t - T_STARS_START;
      const targetLstDeg = 20.5 + localT * 0.45;
      const deltaLst = ((targetLstDeg - STAR_SOLAR_RA_DEG) % 360.0 + 360.0) % 360.0;
      solarHour =
        ((12.0 + deltaLst / GameConstants.SKY_ROTATION_DEG_PER_HOUR) % 24.0 + 24.0) %
        24.0;
      solarRaDeg = STAR_SOLAR_RA_DEG;
      headingDeg = 0.0;
      fovTarget = 62.0;
    } else {
      // Golden sunset behind the canoe (exact intro.html hero alignment)
      const duskElapsed = Math.max(0.0, t - T_SUNSET_START);
      solarHour = Math.min(
        DUSK_END_SOLAR_HOUR,
        DUSK_START_SOLAR_HOUR + duskElapsed * IN_GAME_SOLAR_HOURS_PER_SEC
      );
      headingDeg = 180.0;
      fovTarget = 52.0;
    }

    if (Math.abs(this.camera.fov - fovTarget) > 0.05) {
      this.camera.fov = fovTarget;
      this.camera.updateProjectionMatrix();
    }

    this.oceanSim.headingDeg = headingDeg;
    this.oceanSim.solarRaDeg = solarRaDeg;
    this.oceanSim.solarHour = solarHour;
    this.oceanSim._refreshEnvironment(dtSec);

    if (leewayOverride !== null) {
      this.oceanSim.leewayDeg = leewayOverride;
    }

    // Crystal clear sky across all stages
    this.skyRenderer.curSeaFog = 0.0;
    this.skyRenderer.curCurtain = 0.0;
    this.skyRenderer.curOvercast = 0.0;
    this.oceanRenderer.curSeaFog = 0.0;

    // Update Stage 3: Trade clouds + turquoise te lapa lagoon cloud
    this.cloudsGroup.visible = showClouds;
    if (showClouds) {
      const localT = t - T_CLOUDS_START;
      for (const tc of this.tradeClouds) {
        tc.holder.position.set(
          tc.startX + tc.vx * localT,
          tc.startY,
          tc.startZ + tc.vz * localT
        );
        updateCloudMaterialUniforms(tc.mat, {
          sunDir: CLOUD_SUN_DIR,
          daylight: 0.72,
          twilight: 0.48,
          opacity: 0.96,
          lapaGlow: 0.0,
          elapsedSec: t,
        });
      }
      if (this.lapaCloudMat) {
        updateCloudMaterialUniforms(this.lapaCloudMat, {
          sunDir: CLOUD_SUN_DIR,
          daylight: 0.68,
          twilight: 0.45,
          opacity: 0.99,
          lapaGlow: 1.0,
          elapsedSec: t,
        });
      }
    }

    // Update Stage 4: Sculpted Huahine + Homing Seabird Flocks
    this.huahineGroup.visible = showBirds;
    this.birdsGroup.visible = showBirds;
    if (showBirds) {
      const sun = this.oceanSim.sunState;
      const sunVec = altAzToDirectionVec3(
        sun.altDeg,
        sun.azDeg,
        this.oceanSim.headingDeg
      );
      if (this.huahinePeakMat) {
        updateCloudMaterialUniforms(this.huahinePeakMat, {
          sunDir: sunVec,
          daylight: sun.daylightFactor,
          twilight: sun.twilightFactor,
          opacity: 0.94,
          lapaGlow: 0.0,
          elapsedSec: t,
        });
      }

      const localT = t - T_BIRDS_START;
      for (const b of this.birds) {
        this.worldCues.animateSeabird(b.entry, t, b.phase, b.speedScale);
        b.holder.position.set(
          b.startX + b.vx * localT,
          b.startY + b.vy * localT + b.entry.bobY * 2.2 + Math.sin(t * 1.9 + b.phase) * 0.14,
          b.startZ + b.vz * localT
        );
      }
    }

    // Update Stage 5: Leaping Pacific Bonito Fish
    this.fishGroup.visible = showFish;
    this.fishSpotLight.intensity = showFish ? 3.4 : 0.0;
    if (showFish) {
      for (const f of this.fish) {
        const cycle = (t * f.speed + f.phase) % (Math.PI * 2.0);
        const sinC = Math.sin(cycle);
        const inAir = sinC > -0.18;
        f.mesh.visible = inAir;

        if (inAir) {
          const u = cycle / Math.PI;
          const arcZ = f.z + (u - 0.5) * f.dist * f.dirZ;
          const arcY = sinC * f.height;
          f.mesh.position.set(f.x, arcY, arcZ);
          f.mesh.rotation.set(0.0, Math.PI * 0.5, Math.cos(cycle) * 0.72);
          if (f.tailPivot) {
            f.tailPivot.rotation.y = Math.sin(t * 22.0 + f.phase * 2.7) * 0.34;
          }
        }

        const distEntry = Math.abs(cycle - 0.08);
        const distExit = Math.abs(cycle - Math.PI);
        const splashAge =
          cycle < 1.15
            ? Math.max(0.0, cycle)
            : cycle >= Math.PI && cycle < Math.PI + 1.25
              ? cycle - Math.PI
              : -1.0;

        if (splashAge >= 0.0) {
          const splashZ =
            distEntry < distExit
              ? f.z - 0.5 * f.dist * f.dirZ
              : f.z + 0.5 * f.dist * f.dirZ;
          const normAge = splashAge / 1.2;
          f.splash.visible = true;
          f.splash.position.set(f.x, 0.06, splashZ);
          f.splash.scale.setScalar(0.65 + normAge * 3.4);
          f.splashMat.opacity = (1.0 - normAge) * (1.0 - normAge) * 0.65;
        } else {
          f.splash.visible = false;
        }
      }
    }

    // Balance nocturnal / twilight / starlight fill on the Crimson Kura canoe
    const daylight = this.oceanSim.sunState.daylightFactor;
    const twilight = this.oceanSim.sunState.twilightFactor;
    const nightAmt = clamp01(1.0 - daylight);
    this.starlightHemi.intensity = stage === 6 ? 0.65 : 0.25 * nightAmt;
    this.moonRimLight.intensity = (stage === 6 ? 1.05 : 0.85) * nightAmt;
    this.deckWarmFill.intensity =
      (stage === 6 ? 1.0 : 0.45) * nightAmt + 0.95 * twilight;
  }

  _updateCamera(t) {
    const stage = this._activeStage;
    const hull = this.oceanSim.hullState;
    const gentleBobY = hull ? hull.heaveM * 0.22 : 0.0;

    if (stage === 0) {
      // 1. Wide establishing drift across empty sapphire Pacific
      const u = smootherstep(0.0, T_SWOOP_START, t);
      this._camPos.set(
        lerp(-45.0, -34.0, u),
        lerp(19.5, 14.8, u) + gentleBobY * 0.5,
        lerp(-50.0, -38.0, u)
      );
      this._camLook.set(0.0, lerp(1.8, 2.2, u) + gentleBobY * 0.4, 0.0);
    } else if (stage === 1) {
      // 2. Sweeping arc down behind the stern and wayfinder ("observe")
      const u = smootherstep(T_SWOOP_START, T_WAKES_START, t);
      const startAngle = Math.atan2(-34.0, -38.0);
      const startRadius = Math.hypot(-34.0, -38.0);
      const angle = lerp(startAngle, 0.0, u);
      const radius = lerp(startRadius, 9.2, u);
      this._camPos.set(
        Math.sin(angle) * radius - 0.55 * u,
        lerp(14.8, 2.65, u) + gentleBobY * (0.5 + 0.4 * u),
        Math.cos(angle) * radius
      );
      this._camLook.set(
        lerp(0.0, -0.1, u),
        lerp(2.2, 2.45, u) + gentleBobY * 0.6,
        lerp(0.0, -12.0, u)
      );
    } else if (stage === 2) {
      // 3. Elevated aft-quarter view showcasing foaming twin-hull wake & leeway swells
      const u = smootherstep(T_WAKES_START, T_CLOUDS_START, t);
      this._camPos.set(
        lerp(-8.2, -11.4, u),
        lerp(5.8, 6.6, u) + gentleBobY * 0.35,
        lerp(-1.5, 5.2, u)
      );
      this._camLook.set(
        lerp(1.2, 2.4, u),
        lerp(0.4, 0.2, u),
        lerp(22.0, 28.0, u)
      );
    } else if (stage === 3) {
      // 4. Low port-quarter looking up past crimson sails at marching clouds & turquoise te lapa
      const u = smootherstep(T_CLOUDS_START, T_BIRDS_START, t);
      this._camPos.set(
        lerp(-14.2, -16.2, u),
        lerp(2.3, 2.45, u) + gentleBobY * 0.4,
        lerp(9.6, 5.2, u)
      );
      this._camLook.set(
        lerp(10.0, 14.5, u),
        lerp(11.0, 12.6, u) + gentleBobY * 0.3,
        lerp(-22.0, -26.0, u)
      );
    } else if (stage === 4) {
      // 5. Port-beam framing sculpted Huahine & homing White Terns / Brown Boobies
      const u = smootherstep(T_BIRDS_START, T_FISH_START, t);
      this._camPos.set(
        lerp(-15.4, -16.4, u),
        lerp(2.55, 2.4, u) + gentleBobY * 0.4,
        lerp(4.4, 1.4, u)
      );
      this._camLook.set(
        lerp(6.5, 9.0, u),
        lerp(4.8, 5.4, u) + gentleBobY * 0.3,
        lerp(-9.5, -11.0, u)
      );
    } else if (stage === 5) {
      // 6. Intimate low-water port close-up of silver Pacific Bonito leaping beside the hull
      const u = smootherstep(T_FISH_START, T_STARS_START, t);
      this._camPos.set(
        lerp(-12.2, -11.4, u),
        lerp(2.15, 1.95, u) + gentleBobY * 0.45,
        lerp(3.2, -1.8, u)
      );
      this._camLook.set(
        lerp(-3.6, -4.0, u),
        lerp(1.25, 1.15, u) + gentleBobY * 0.25,
        lerp(0.6, -0.4, u)
      );
    } else if (stage === 6) {
      // 7. Stern-port low-water stargazing view framing The Horse cleanly above the crimson sails
      const u = smootherstep(T_STARS_START, T_SUNSET_START, t);
      this._camPos.set(
        lerp(-4.2, -6.2, u),
        2.2 + gentleBobY * 0.45,
        lerp(21.1, 20.6, u)
      );
      this._camLook.set(
        lerp(-0.8, -1.2, u),
        11.8 + gentleBobY * 0.3,
        -16.0
      );
    } else {
      // 8. Golden sunset profile finale with subtle living sea-camera breathing
      const settle = smootherstep(T_SUNSET_START, T_SUNSET_START + 2.5, t);
      this._camPos.set(
        -16.8,
        2.35 + gentleBobY * 0.45 + Math.sin(t * 0.55) * 0.08 * settle,
        0.35 + Math.cos(t * 0.38) * 0.16 * settle
      );
      this._camLook.set(0.6, 3.85 + gentleBobY * 0.35, -0.25);
    }

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  _resolveStarReveal(t) {
    if (this._activeStage !== 6) return null;
    const localT = t - T_STARS_START;
    const dur = T_SUNSET_START - T_STARS_START;
    if (localT < 0.5 || localT > dur - 0.1) return null;

    const linesIn = smootherstep(0.5, 1.8, localT);
    const linesOut = 1.0 - smootherstep(dur - 0.9, dur - 0.1, localT);
    const linesAlpha = linesIn * linesOut;

    const cutoutIn = smootherstep(1.6, 2.9, localT);
    const cutoutOut = 1.0 - smootherstep(dur - 1.1, dur - 0.25, localT);
    const silhouetteAlpha = cutoutIn * cutoutOut;

    return { linesAlpha, silhouetteAlpha };
  }

  _updateOverlays(t) {
    let activeBeat = null;
    for (const beat of CAPTION_BEATS) {
      if (t >= beat.startSec && t <= beat.endSec) {
        activeBeat = beat;
        break;
      }
    }

    const targetId = activeBeat ? activeBeat.id : null;
    if (targetId !== this._activeCaptionId) {
      this._activeCaptionId = targetId;
      if (activeBeat) {
        if (this.captionKickerEl) this.captionKickerEl.textContent = activeBeat.kicker;
        if (this.captionLineEl) this.captionLineEl.textContent = activeBeat.line;
        if (this.captionSubEl) this.captionSubEl.textContent = activeBeat.sub;
        this.captionEl?.classList.add('visible');
      } else {
        this.captionEl?.classList.remove('visible');
      }
    }

    if (!this._bannerShown && t >= T_BANNER_IN) {
      this._bannerShown = true;
      this.bannerEl?.classList.add('visible');
    }
    if (!this._subtitleShown && t >= T_SUBTITLE_IN) {
      this._subtitleShown = true;
      this.subtitleEl?.classList.add('visible');
    }
    if (!this._actionsShown && this._activeStage === 7) {
      const sunAltDeg = this.oceanSim.sunState?.altDeg ?? 90.0;
      if (t >= T_ACTIONS_IN || sunAltDeg <= SUN_HORIZON_TOUCH_ALT_DEG) {
        this._actionsShown = true;
        this.actionsWrapEl?.classList.add('visible');
      }
    }
  }

  _tick(nowMs) {
    const rawDt = (nowMs - this._lastTimeMs) * 0.001;
    this._lastTimeMs = nowMs;
    const dtSec = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedSec += dtSec;
    const t = this.elapsedSec;

    // 1. Advance continuous wave physics & active stage environment
    this.oceanSim.elapsedRealSec = t;
    this._applyStageEnvironment(t, dtSec);

    // 2. Position camera for current beat
    this._updateCamera(t);

    // 3. Update SkyDomeRenderer (staged lines -> cutout reveal only during Stars beat)
    const starReveal = this._resolveStarReveal(t);
    const skyOverrides = starReveal
      ? {
          forceClearSky: true,
          showLines: false,
          showAnimalSilhouettes: false,
          showStarLabels: false,
          shimmerStarIds: this.horseStarSet,
          guidedIntro: {
            unlockKey: 'the_horse',
            constellationId: 'the_horse',
            starIds: this.horseStarSet,
            linesAlpha: starReveal.linesAlpha,
            silhouetteAlpha: starReveal.silhouetteAlpha,
            labelsAlpha: 0.0,
          },
        }
      : {
          forceClearSky: true,
          showLines: false,
          showAnimalSilhouettes: false,
          showStarLabels: false,
        };

    const steerSubtle = Math.sin(t * 0.82) * 0.12;
    this.skyRenderer.update(
      dtSec,
      t,
      this.oceanSim,
      Difficulty.EASY,
      this.camera,
      skyOverrides,
      null,
      this.gameState
    );

    if (starReveal && starReveal.silhouetteAlpha > 0.005) {
      const cutout = this.skyRenderer.constellationCutouts?.the_horse;
      if (cutout?.mesh?.visible && cutout.uniforms?.uOpacity) {
        const starVis = this.oceanSim.sunState?.starVisibility ?? 1.0;
        cutout.uniforms.uOpacity.value =
          CUTOUT_PEAK_OPACITY * starVis * starReveal.silhouetteAlpha;
      }
    }

    this.oceanRenderer.update(dtSec, t, this.oceanSim, false, 0.0, null);
    this.vakaRenderer.update(dtSec, t, this.oceanSim, this.gameState, steerSubtle, {
      showPlayerOnCanoe: true,
      difficultyOverride: Difficulty.MEDIUM,
      playerOpacity: 1.0,
      lookYawDeg: Math.sin(t * 0.5) * 9.0,
    });

    // 4. Update captions & sunset finale banner
    this._updateOverlays(t);

    if (!this._webglContextLost) {
      this.renderer.render(this.scene, this.camera);
    }
    requestAnimationFrame(this._tick);
  }
}

window.__KAVENGA_WAYFINDING__ = new KavengaWayfindingDirector();
setScreenWakeLock(true);
initPWA({ warmAudioUrls: ['./assets/audio/tide.mp3'] });
