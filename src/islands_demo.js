/**
 * Island-by-Island Helicopter Flyover Cinematic (`islands_demo.html`).
 *
 * Introduces Pacific islands one by one in dramatic helicopter orbit views with
 * fading island titles, flying across the open ocean for 2.0s between each island:
 *   1. Taha'a
 *   2. Manuae
 *   3. Maupiti
 *   4. Nuku Hiva
 *   5. Kiritimati
 *   6. Hawai'i    (only if already discovered in saved campaign progress)
 *   7. Rapa Nui   (only if already discovered in saved campaign progress)
 *
 * On whichever island is last, holds a continuous front-facing helicopter pass and
 * reveals the carved Kavenga banner, subtitle, and Start button.
 */

import * as THREE from 'three';
import { initPWA, setScreenWakeLock } from './pwa.js';
import {
  DepartureWindow,
  Difficulty,
} from './core/gameConstants.js';
import { GameState } from './core/gameState.js';
import { ISLANDS } from './data/islandsData.js';
import { SONGS } from './data/songsData.js';
import { OceanSim } from './simulation/oceanSim.js';
import {
  applyDetailedIslandAlpha,
  createDetailedIslandAssembly,
  disposeIslandAssembly,
  getIslandApproachOrientationRad,
  getIslandShoreRadiusM,
} from './rendering/IslandTerrainBuilder.js';
import { updateSharedFoliageWindTime } from './rendering/ProceduralTextures.js';
import { SkyDomeRenderer } from './rendering/SkyDomeRenderer.js';
import { OceanRenderer } from './rendering/OceanRenderer.js';
import { createFlyoverWildlifeLayer } from './rendering/WalkableIslandLifeBuilder.js';

const SAVE_STORAGE_KEY = 'kavenga_campaign_save_v1';

// Timing constants (seconds)
const ORBIT_DURATION_SEC = 4.6;
const FLIGHT_DURATION_SEC = 2.0;
const TITLE_FADE_IN_SEC = 0.45;
const TITLE_FADE_OUT_SEC = 3.85;
const OCEAN_LEG_FORWARD_Z = -450.0;
const OCEAN_LEG_SIDE_X = 230.0;
const NOON_SOLAR_HOUR = 12.0;

// Bespoke front-facing (+Z landing face) helicopter framing at bright tropical noon
const ISLAND_STOP_SPECS = Object.freeze({
  tahaa: {
    id: 'tahaa',
    name: "Taha'a",
    region: 'Society Islands',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: -16.6,
    orbitRadius: 118.0,
    startAngle: -0.52,
    sweepAngle: 1.04,
    altStart: 36.0,
    altEnd: 46.0,
    lookY: 11.0,
  },
  manuae: {
    id: 'manuae',
    name: 'Manuae',
    region: 'Society Atolls',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: -16.5,
    orbitRadius: 118.0,
    startAngle: 0.52,
    sweepAngle: -1.04,
    altStart: 34.0,
    altEnd: 44.0,
    lookY: 5.5,
  },
  maupiti: {
    id: 'maupiti',
    name: 'Maupiti',
    region: 'Society Islands',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: -16.4,
    orbitRadius: 114.0,
    startAngle: -0.50,
    sweepAngle: 1.00,
    altStart: 42.0,
    altEnd: 54.0,
    lookY: 14.0,
  },
  nuku_hiva: {
    id: 'nuku_hiva',
    name: 'Nuku Hiva',
    region: 'Marquesas',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: -8.9,
    orbitRadius: 122.0,
    startAngle: 0.50,
    sweepAngle: -1.00,
    altStart: 46.0,
    altEnd: 58.0,
    lookY: 16.0,
  },
  kiritimati: {
    id: 'kiritimati',
    name: 'Kiritimati',
    region: 'Northern Line Atolls',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: 1.9,
    orbitRadius: 116.0,
    startAngle: -0.48,
    sweepAngle: 0.96,
    altStart: 32.0,
    altEnd: 40.0,
    lookY: 4.5,
  },
  hawaii: {
    id: 'hawaii',
    name: "Hawai'i",
    region: 'Northern Mist Chain',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: 19.8,
    orbitRadius: 134.0,
    startAngle: 0.48,
    sweepAngle: -0.96,
    altStart: 48.0,
    altEnd: 60.0,
    lookY: 16.0,
  },
  rapa_nui: {
    id: 'rapa_nui',
    name: 'Rapa Nui',
    region: 'Uncharted South',
    solarHour: NOON_SOLAR_HOUR,
    latDeg: -27.1,
    orbitRadius: 112.0,
    startAngle: -0.48,
    sweepAngle: 0.96,
    altStart: 36.0,
    altEnd: 46.0,
    lookY: 10.0,
  },
});

const FINALE_SOLAR_HOUR = NOON_SOLAR_HOUR;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smootherstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Reads discovered islands from the saved Kavenga campaign state in localStorage.
 * Supports optional `?unlock=all` or `?unlock=hawaii,rapa_nui` query param for previewing.
 */
function readDiscoveredIslands() {
  const discovered = {};
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.discoveredIslands === 'object' && parsed.discoveredIslands) {
        Object.assign(discovered, parsed.discoveredIslands);
      }
    }
  } catch {
    // Ignore storage parse or security errors
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const unlock = (params.get('unlock') || '').toLowerCase();
    if (unlock === 'all') {
      discovered.hawaii = true;
      discovered.rapa_nui = true;
    } else if (unlock) {
      for (const token of unlock.split(',')) {
        const clean = token.trim();
        if (clean) discovered[clean] = true;
      }
    }
  } catch {
    // Ignore URL errors
  }

  return discovered;
}

function buildIslandItinerary() {
  const discovered = readDiscoveredIslands();
  const ids = ['tahaa', 'manuae', 'maupiti', 'nuku_hiva', 'kiritimati'];
  if (discovered.hawaii) ids.push('hawaii');
  if (discovered.rapa_nui) ids.push('rapa_nui');
  return ids.map((id) => ISLAND_STOP_SPECS[id]);
}

function evalHelicopterPose(spec, progress, centerX = 0, centerZ = 0) {
  const angle = spec.startAngle + spec.sweepAngle * progress;
  const r = spec.orbitRadius * (1.0 - 0.05 * Math.sin(progress * Math.PI));
  const y = lerp(spec.altStart, spec.altEnd, smootherstep(progress));
  const x = centerX + Math.sin(angle) * r;
  const z = centerZ + Math.cos(angle) * r;
  return {
    pos: new THREE.Vector3(x, y, z),
    look: new THREE.Vector3(centerX, spec.lookY, centerZ),
  };
}

class KavengaIslandsDirector {
  constructor() {
    this.container = document.getElementById('islands-webgl');
    this.titleCardEl = document.getElementById('island-title-card');
    this.titleRegionEl = document.getElementById('island-title-region');
    this.titleNameEl = document.getElementById('island-title-name');
    this.bannerEl = document.getElementById('islands-banner');
    this.subtitleEl = document.getElementById('islands-subtitle');
    this.startWrapEl = document.getElementById('islands-start-wrap');
    this.skipBtnEl = document.getElementById('btn-islands-skip');

    this.itinerary = buildIslandItinerary();
    this.currentIndex = 0;
    // Modes: 'orbit' | 'flight' | 'finale'
    this.mode = this.itinerary.length === 1 ? 'finale' : 'orbit';
    this.phaseSec = 0.0;
    this.elapsedSec = 0.0;
    this._lastTimeMs = performance.now();

    this._bannerShown = false;
    this._subtitleShown = false;
    this._startShown = false;
    this._titleVisible = false;
    this._shownTitleIslandId = null;

    // Three.js scene, camera & renderer
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      50.0,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      2400.0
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
    this.renderer.toneMappingExposure = 1.15;
    this._webglContextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._webglContextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._webglContextLost = false;
    });
    this.container.appendChild(this.renderer.domElement);

    // Lightweight OceanSim & GameState driving SkyDomeRenderer + OceanRenderer
    this.gameState = new GameState();
    this.gameState.difficulty = Difficulty.EASY;
    this.gameState.learnedConstellations = {};

    this.oceanSim = new OceanSim();
    this.oceanSim.startVoyage(
      SONGS.song_01,
      DepartureWindow.HIGH_NOON,
      this.gameState
    );
    this.oceanSim.pos.x = 0.0;
    this.oceanSim.pos.y = 0.0;
    this.oceanSim.detections = [];
    this.oceanSim.headingDeg = 0.0;
    this._clearVerse = {
      ...this.oceanSim.getCurrentVerse(),
      weather: 'clear',
    };
    this.oceanSim.getCurrentVerse = () => this._clearVerse;

    this.skyRenderer = new SkyDomeRenderer(this.scene, null);
    this.oceanRenderer = new OceanRenderer(this.scene);

    // Bright tropical midday fill light so volcanic flanks, lagoons & villages pop crisply
    this.hemiFill = new THREE.HemisphereLight(0xdcf0ff, 0x3b6978, 0.65);
    this.scene.add(this.hemiFill);

    // Active island assembly (at origin) and next island assembly (during 2s flight)
    this.activeIsland = null;
    this.nextIsland = null;
    this.flightOffset = new THREE.Vector3();
    this.flightStartPos = new THREE.Vector3();
    this.flightStartLook = new THREE.Vector3();
    this.flightEndPos = new THREE.Vector3();
    this.flightEndLook = new THREE.Vector3();

    this._mountActiveIsland(this.itinerary[0]);
    this._applyLightingForSpec(this.itinerary[0].solarHour, this.itinerary[0].latDeg, 0.016);
    this._updateCameraForOrbit(this.itinerary[0], 0.0);

    // Skip pill + Esc shortcut -> jump straight to final island with banner & Start
    this._onSkip = () => this.skipToFinale();
    this.skipBtnEl?.addEventListener('click', this._onSkip);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.skipToFinale();
      }
    });

    window.addEventListener('resize', () => this._onResize());

    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  _buildIslandAssembly(spec) {
    const asm = createDetailedIslandAssembly(spec.id);
    asm.group.rotation.y = getIslandApproachOrientationRad(spec.id);
    asm.group.position.set(0, 0, 0);
    applyDetailedIslandAlpha(asm, 1.0);
    this.scene.add(asm.group);

    // Attach canonical regional seabirds & scuttling coastal beach crabs
    asm.group.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const rayOrigin = new THREE.Vector3();
    const islandData = ISLANDS[spec.id];
    const birdSpecies = islandData?.birdSpecies || 'white_tern';
    const shoreRadiusM = getIslandShoreRadiusM(spec.id, islandData?.archetype);

    const sampleBeachHeight = (wx, wz) => {
      rayOrigin.set(wx, 40.0, wz);
      raycaster.set(rayOrigin, downDir);
      const hits = raycaster.intersectObject(asm.group, true);
      for (let i = 0; i < hits.length; i += 1) {
        const hit = hits[i];
        const mat = hit.object?.material;
        if (mat && mat.transparent && (mat.opacity ?? 1) < 0.7) continue;
        return hit.point.y;
      }
      return null;
    };

    const isAtoll = islandData?.archetype === 'coral_atoll';
    const birdCount =
      shoreRadiusM >= 65.0 ? 6 : shoreRadiusM >= 59.0 ? 5 : 4;
    const crabCount = isAtoll ? 4 : shoreRadiusM >= 63.0 ? 3 : 2;

    const wildlife = createFlyoverWildlifeLayer({
      islandId: spec.id,
      birdSpecies,
      shoreRadiusM,
      birdCount,
      crabCount,
      sampleBeachHeight,
    });
    // Wildlife lives in world-oriented island space (parented to a wrapper aligned with asm.group position)
    const wildlifeWrapper = new THREE.Group();
    wildlifeWrapper.position.copy(asm.group.position);
    wildlifeWrapper.add(wildlife.group);
    this.scene.add(wildlifeWrapper);
    asm._flyoverWildlife = wildlife;
    asm._flyoverWildlifeWrapper = wildlifeWrapper;

    return asm;
  }

  _disposeAssembly(asm) {
    if (!asm) return;
    if (asm._flyoverWildlifeWrapper) {
      this.scene.remove(asm._flyoverWildlifeWrapper);
      asm._flyoverWildlife?.dispose?.();
      asm._flyoverWildlife = null;
      asm._flyoverWildlifeWrapper = null;
    }
    this.scene.remove(asm.group);
    disposeIslandAssembly(asm);
  }

  _mountActiveIsland(spec) {
    this._disposeAssembly(this.activeIsland);
    this.activeIsland = this._buildIslandAssembly(spec);
  }

  _applyLightingForSpec(solarHour, latDeg, dtSec = 0.016) {
    this.oceanSim.latDeg = latDeg;
    this.oceanSim.fromLatDeg = latDeg;
    this.oceanSim.toLatDeg = latDeg;
    this.oceanSim.solarHour = solarHour;
    this.oceanSim._refreshEnvironment(dtSec);
    this.skyRenderer.curSeaFog = 0.0;
    this.skyRenderer.curCurtain = 0.0;
    this.skyRenderer.curOvercast = 0.0;
    this.oceanRenderer.curSeaFog = 0.0;
  }

  _setIslandTitle(spec, visible, lifted = false) {
    if (!this.titleCardEl) return;
    if (spec && this._shownTitleIslandId !== spec.id) {
      this._shownTitleIslandId = spec.id;
      if (this.titleRegionEl) this.titleRegionEl.textContent = spec.region;
      if (this.titleNameEl) this.titleNameEl.textContent = spec.name;
    }
    this.titleCardEl.classList.toggle('lifted', lifted);
    if (visible !== this._titleVisible) {
      this._titleVisible = visible;
      this.titleCardEl.classList.toggle('visible', visible);
    }
  }

  _beginFlightToNext() {
    const fromSpec = this.itinerary[this.currentIndex];
    const toSpec = this.itinerary[this.currentIndex + 1];
    if (!toSpec) {
      this.mode = 'finale';
      this.phaseSec = 0.0;
      return;
    }

    // Place the next island ahead along -Z, offset to the camera's exit side so the
    // 2-second ocean flight clears the departing island's flank and approaches the next
    // island's +Z front landing face directly over open water.
    const exitPose = evalHelicopterPose(fromSpec, 1.0, 0, 0);
    const sideSign = exitPose.pos.x >= 0 ? 1.0 : -1.0;
    this.flightSideSign = sideSign;
    this.flightOffset.set(sideSign * OCEAN_LEG_SIDE_X, 0.0, OCEAN_LEG_FORWARD_Z);

    this._disposeAssembly(this.nextIsland);
    this.nextIsland = this._buildIslandAssembly(toSpec);
    this.nextIsland.group.position.copy(this.flightOffset);
    if (this.nextIsland._flyoverWildlifeWrapper) {
      this.nextIsland._flyoverWildlifeWrapper.position.copy(this.flightOffset);
    }

    const entryPose = evalHelicopterPose(
      toSpec,
      0.0,
      this.flightOffset.x,
      this.flightOffset.z
    );

    this.flightStartPos.copy(exitPose.pos);
    this.flightStartLook.copy(exitPose.look);
    this.flightEndPos.copy(entryPose.pos);
    this.flightEndLook.copy(entryPose.look);

    this.mode = 'flight';
    this.phaseSec = 0.0;
    this._setIslandTitle(fromSpec, false, false);
  }

  _completeFlightArrival() {
    this.currentIndex += 1;
    // Promote nextIsland to origin and dispose previous island
    this._disposeAssembly(this.activeIsland);
    this.activeIsland = this.nextIsland;
    this.nextIsland = null;
    if (this.activeIsland) {
      this.activeIsland.group.position.set(0, 0, 0);
      if (this.activeIsland._flyoverWildlifeWrapper) {
        this.activeIsland._flyoverWildlifeWrapper.position.set(0, 0, 0);
      }
    }

    const isLast = this.currentIndex >= this.itinerary.length - 1;
    this.mode = isLast ? 'finale' : 'orbit';
    this.phaseSec = 0.0;

    if (isLast) {
      this.skipBtnEl?.classList.add('hidden');
    }
  }

  skipToFinale() {
    const lastIdx = this.itinerary.length - 1;
    const lastSpec = this.itinerary[lastIdx];

    if (this.currentIndex !== lastIdx || this.mode === 'flight') {
      this._disposeAssembly(this.nextIsland);
      this.nextIsland = null;
      this.currentIndex = lastIdx;
      this._mountActiveIsland(lastSpec);
    }

    this.mode = 'finale';
    this.phaseSec = Math.max(this.phaseSec, 3.2);
    this.skipBtnEl?.classList.add('hidden');

    this._setIslandTitle(lastSpec, true, true);
    this._revealFinaleUI(true);
  }

  _revealFinaleUI(immediate = false) {
    if (!this._bannerShown && (immediate || this.phaseSec >= 1.1)) {
      this._bannerShown = true;
      this.bannerEl?.classList.add('visible');
    }
    if (!this._subtitleShown && (immediate || this.phaseSec >= 2.0)) {
      this._subtitleShown = true;
      this.subtitleEl?.classList.add('visible');
    }
    if (!this._startShown && (immediate || this.phaseSec >= 2.7)) {
      this._startShown = true;
      this.startWrapEl?.classList.add('visible');
    }
  }

  _updateCameraForOrbit(spec, progress) {
    const pose = evalHelicopterPose(spec, progress, 0, 0);
    this.camera.position.copy(pose.pos);
    this.camera.lookAt(pose.look);
  }

  _updateCameraForFlight(u) {
    const ease = smootherstep(u);
    const pos = new THREE.Vector3().lerpVectors(
      this.flightStartPos,
      this.flightEndPos,
      ease
    );
    // Swoop down over the open ocean mid-flight for a dramatic helicopter skim
    const skimArc = Math.sin(u * Math.PI);
    pos.y = lerp(pos.y, 20.0, skimArc * 0.58);

    // Bow outward over open water on the exit flank so we never clip or fly behind hills
    pos.x += (this.flightSideSign || 1.0) * skimArc * 38.0;

    // Look ahead along the ocean horizon toward the approaching island
    const lookEase = smootherstep(clamp(u * 1.18, 0, 1));
    const look = new THREE.Vector3().lerpVectors(
      this.flightStartLook,
      this.flightEndLook,
      lookEase
    );
    look.y = lerp(look.y, 8.0, skimArc * 0.4);

    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  _updateCameraForFinale(spec, phaseSec) {
    // Gentle continuous helicopter sweep strictly across the front (+Z) landing face
    const maxAngle = 0.52;
    const startPhase = Math.asin(clamp(spec.startAngle / maxAngle, -1, 1));
    const angle = Math.sin(startPhase + phaseSec * 0.24) * maxAngle;
    const r = spec.orbitRadius * (1.02 + 0.04 * Math.sin(phaseSec * 0.22));
    const y = lerp(
      spec.altStart,
      spec.altEnd + 3.0,
      0.5 + 0.5 * Math.sin(phaseSec * 0.2 - Math.PI * 0.5)
    );
    this.camera.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    // Aim slightly above peak so the island frames cleanly between the top banner and bottom Start button
    this.camera.lookAt(0, spec.lookY + 2.5, 0);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _tick(nowMs) {
    const rawDt = (nowMs - this._lastTimeMs) * 0.001;
    this._lastTimeMs = nowMs;
    const dtSec = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedSec += dtSec;
    this.phaseSec += dtSec;

    this.oceanSim.elapsedRealSec = this.elapsedSec;
    updateSharedFoliageWindTime(this.elapsedSec);

    const curSpec = this.itinerary[this.currentIndex];
    let solarHour = curSpec.solarHour;
    let latDeg = curSpec.latDeg;

    if (this.mode === 'orbit') {
      const progress = clamp(this.phaseSec / ORBIT_DURATION_SEC, 0, 1);
      this._updateCameraForOrbit(curSpec, progress);

      const showTitle =
        this.phaseSec >= TITLE_FADE_IN_SEC && this.phaseSec <= TITLE_FADE_OUT_SEC;
      this._setIslandTitle(curSpec, showTitle, false);

      if (this.phaseSec >= ORBIT_DURATION_SEC) {
        this._beginFlightToNext();
      }
    } else if (this.mode === 'flight') {
      const nextSpec = this.itinerary[this.currentIndex + 1];
      const u = clamp(this.phaseSec / FLIGHT_DURATION_SEC, 0, 1);
      const ease = smootherstep(u);

      const targetHour =
        this.currentIndex + 1 === this.itinerary.length - 1
          ? FINALE_SOLAR_HOUR
          : nextSpec.solarHour;
      solarHour = lerp(curSpec.solarHour, targetHour, ease);
      latDeg = lerp(curSpec.latDeg, nextSpec.latDeg, ease);

      this._updateCameraForFlight(u);

      if (this.phaseSec >= FLIGHT_DURATION_SEC) {
        this._completeFlightArrival();
      }
    } else {
      // Finale: continuous golden-hour helicopter orbit around the last island
      const warmBlend = smootherstep(clamp(this.phaseSec / 2.2, 0, 1));
      solarHour = lerp(curSpec.solarHour, FINALE_SOLAR_HOUR, warmBlend);
      this._updateCameraForFinale(curSpec, this.phaseSec);

      // Show the last island's name, lifted cleanly above the Start button once revealed
      this._setIslandTitle(curSpec, this.phaseSec >= 0.35, this._startShown);
      this._revealFinaleUI(false);
    }

    this._applyLightingForSpec(solarHour, latDeg, dtSec);

    // Update sky & ocean
    this.skyRenderer.update(
      dtSec,
      this.elapsedSec,
      this.oceanSim,
      Difficulty.EASY,
      this.camera,
      {
        forceClearSky: true,
        showLines: false,
        showAnimalSilhouettes: false,
        showStarLabels: false,
      },
      null,
      this.gameState
    );

    // Anchor ocean mesh on whichever island is nearest so its calm-lagoon mask
    // keeps outer swells & wakes completely out of the inner turquoise lagoon.
    let oceanAnchorAsm = this.activeIsland;
    let oceanCenterX = 0.0;
    let oceanCenterZ = 0.0;
    if (this.mode === 'flight' && this.nextIsland && this.phaseSec >= FLIGHT_DURATION_SEC * 0.5) {
      oceanAnchorAsm = this.nextIsland;
      oceanCenterX = this.flightOffset.x;
      oceanCenterZ = this.flightOffset.z;
    }
    if (this.oceanRenderer.mesh) {
      this.oceanRenderer.mesh.position.x = oceanCenterX;
      this.oceanRenderer.mesh.position.z = oceanCenterZ;
    }
    const shoreWaveOpts = oceanAnchorAsm
      ? {
          shoreCalmRadiusM: oceanAnchorAsm.outerCalmRadiusM ?? 92.0,
          shoreReflectStrength: oceanAnchorAsm.isReeflessCliff ? 0.55 : 0.26,
        }
      : null;
    this.oceanRenderer.update(
      dtSec,
      this.elapsedSec,
      this.oceanSim,
      true,
      0.0,
      shoreWaveOpts
    );

    // Animate island surf, waterfalls, creeks & wildlife (seabirds + beach crabs)
    const daylight = this.oceanSim.sunState?.daylight ?? 0.9;
    const twilight = this.oceanSim.sunState?.twilight ?? 0.15;
    if (this.activeIsland?.update) {
      this.activeIsland.update(this.elapsedSec, { daylight, twilight, alpha: 1.0 });
    }
    if (this.activeIsland?._flyoverWildlife) {
      this.activeIsland._flyoverWildlife.update(this.elapsedSec);
    }
    if (this.nextIsland?.update) {
      this.nextIsland.update(this.elapsedSec, { daylight, twilight, alpha: 1.0 });
    }
    if (this.nextIsland?._flyoverWildlife) {
      this.nextIsland._flyoverWildlife.update(this.elapsedSec);
    }

    if (!this._webglContextLost) {
      this.renderer.render(this.scene, this.camera);
    }
    requestAnimationFrame(this._tick);
  }
}

window.__KAVENGA_ISLANDS_DEMO__ = new KavengaIslandsDirector();
setScreenWakeLock(true);
initPWA({ warmAudioUrls: ['./assets/audio/tide.mp3'] });
