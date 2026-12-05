/**
 * 68-Second Grand Star-Path Sky Demo (`sky_demo.html`).
 *
 * Showcases the fully upgraded Tier-3 Vaka Moana with Crimson Kura red sails
 * gliding continuously across starlit Pacific swells beneath an initially pure,
 * unmarked Polynesian night sky. As a single unbroken polar crane-orbit sweeps
 * smoothly around the canoe, each of the 10 constellations reveals in turn:
 *   1. Constellation lines ease in first
 *   2. Luminous animal silhouette cutout eases in behind the lines
 *   3. Both hold clearly between the top title and the crimson-sailed canoe
 *   4. Both gently fade back to pure starlight before the next constellation
 *
 *   1. [ 0.6s –  6.2s]  The Shark (Mano)        — Rising in the East-Southeast
 *   2. [ 7.2s – 12.8s]  The Boar (Pua'a)        — Rising in the Northeast
 *   3. [13.8s – 19.4s]  The Horse               — Northern Star Path
 *   4. [20.4s – 26.0s]  The Gecko (Mo'o)        — Descending in the West
 *   5. [27.0s – 32.6s]  The Bull                — Path of the Setting Sun (WSW)
 *   6. [33.6s – 39.2s]  The Whale (Tohora)      — Sweeping the South-Southwest
 *   7. [40.2s – 45.8s]  The Sea Turtle (Honu)   — Southern Pivot + Milky Way
 *   8. [46.8s – 52.4s]  The Frigatebird ('Iwa)  — Soaring in the South-Southeast
 *   9. [53.4s – 59.0s]  The Crab                — High in the North-Northeast
 *  10. [60.0s – 66.4s]  The Rat (Kiore)         — Setting in the West
 *  11. [68.0s – ∞]      Serene wide starlit sailing hold with Replay option.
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
import { OceanSim } from './simulation/oceanSim.js';
import { SkyDomeRenderer } from './rendering/SkyDomeRenderer.js';
import { OceanRenderer } from './rendering/OceanRenderer.js';
import { VakaRenderer } from './rendering/VakaRenderer.js';

const DEMO_DURATION_SEC = 68.0;
const CRIMSON_KURA_SAIL_HEX = '#b83227';

// Tropical South Pacific latitude (-11.5 deg) where all 10 constellations
// shine cleanly above the horizon across a single midnight LST sweep.
const DEMO_LAT_DEG = -11.5;
// solarRaDeg = 238.0 keeps the Sun deep below the horizon (-45..-78 deg)
// across the entire LST sweep [14 deg -> 102 deg], ensuring 100% dark-sky starlight.
const DEMO_SOLAR_RA_DEG = 238.0;

// Constant-radius polar crane orbit around the sailing canoe
const ORBIT_RADIUS_M = 21.5;
const LOOK_DIST_M = 16.0;

// High-visibility animal cutout peak opacity (boosted cleanly above in-game 0.25)
const CUTOUT_PEAK_OPACITY = 0.78;

// All 10 constellations in strictly monotonic counter-clockwise sky azimuth order
// (clockwise camera orbit around the crimson-sailed Vaka Moana — zero reversals!)
const CONSTELLATION_BEATS = Object.freeze([
  {
    id: 'the_shark',
    title: 'The Shark',
    subtitle: 'Mano of the Rising Tide',
    startSec: 0.6,
    endSec: 6.4,
    centerSec: 3.5,
    azDeg: 117.0,
    sideOffsetDeg: 10.0,
    lookY: 13.8,
    lstDeg: 14.3,
  },
  {
    id: 'the_boar',
    title: 'The Boar',
    subtitle: "Pua'a of the Northern Swell",
    startSec: 7.2,
    endSec: 13.0,
    centerSec: 10.1,
    azDeg: 37.0,
    sideOffsetDeg: 16.0,
    lookY: 9.5,
    lstDeg: 20.0,
  },
  {
    id: 'the_horse',
    title: 'The Horse',
    subtitle: 'Northern Star Path',
    startSec: 13.8,
    endSec: 19.6,
    centerSec: 16.7,
    azDeg: -3.4, // 356.6 deg
    sideOffsetDeg: 14.0,
    lookY: 11.8,
    lstDeg: 21.5,
  },
  {
    id: 'the_gecko',
    title: 'The Gecko',
    subtitle: "Mo'o of the Western Sky",
    startSec: 20.4,
    endSec: 26.2,
    centerSec: 23.3,
    azDeg: -83.5, // 276.5 deg
    sideOffsetDeg: 8.0,
    lookY: 15.8,
    lstDeg: 26.0,
  },
  {
    id: 'the_bull',
    title: 'The Bull',
    subtitle: 'Path of the Setting Sun',
    startSec: 27.0,
    endSec: 32.8,
    centerSec: 29.9,
    azDeg: -101.3, // 258.7 deg
    sideOffsetDeg: -10.0,
    lookY: 15.6,
    lstDeg: 66.0,
  },
  {
    id: 'the_whale',
    title: 'The Whale',
    subtitle: 'Tohora of the Deep South',
    startSec: 33.6,
    endSec: 39.4,
    centerSec: 36.5,
    azDeg: -152.3, // 207.7 deg
    sideOffsetDeg: -10.0,
    lookY: 15.0,
    lstDeg: 72.0,
  },
  {
    id: 'the_sea_turtle',
    title: 'The Sea Turtle',
    subtitle: 'Southern Pivot of Honu',
    startSec: 40.2,
    endSec: 46.0,
    centerSec: 43.1,
    azDeg: -180.0, // 180.0 deg
    sideOffsetDeg: 18.0,
    lookY: 7.2,
    lstDeg: 78.0,
  },
  {
    id: 'the_frigatebird',
    title: 'The Frigatebird',
    subtitle: "'Iwa Above the Southern Horizon",
    startSec: 46.8,
    endSec: 52.6,
    centerSec: 49.7,
    azDeg: -198.4, // 161.6 deg
    sideOffsetDeg: 12.0,
    lookY: 14.2,
    lstDeg: 84.0,
  },
  {
    id: 'the_crab',
    title: 'The Crab',
    subtitle: 'Rising Above the Trade Swells',
    startSec: 53.4,
    endSec: 59.2,
    centerSec: 56.3,
    azDeg: -326.9, // 33.1 deg
    sideOffsetDeg: 10.0,
    lookY: 17.6,
    lstDeg: 90.0,
  },
  {
    id: 'the_rat',
    title: 'The Rat',
    subtitle: 'Kiore of the Western Horizon',
    startSec: 60.0,
    endSec: 66.4,
    centerSec: 63.2,
    azDeg: -458.8, // 261.2 deg
    sideOffsetDeg: -10.0,
    lookY: 16.8,
    lstDeg: 102.0,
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

class KavengaSkyDemoDirector {
  constructor() {
    this.container = document.getElementById('sky-demo-webgl');
    this.captionEl = document.getElementById('sky-caption');
    this.captionTitleEl = document.getElementById('sky-caption-title');
    this.captionSubEl = document.getElementById('sky-caption-sub');
    this.replayWrapEl = document.getElementById('sky-replay-wrap');
    this.replayBtnEl = document.getElementById('btn-sky-replay');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62.0,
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
    this.renderer.toneMappingExposure = 1.14;
    this._webglContextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._webglContextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._webglContextLost = false;
    });
    this.container.appendChild(this.renderer.domElement);

    // Fully upgraded Tier-3 Vaka Moana with Crimson Kura red sails.
    // Keep learnedConstellations empty so the sky begins pure & unmarked and ONLY
    // the currently focused constellation reveals its lines and animal cutout!
    this.gameState = new GameState();
    this.gameState.difficulty = Difficulty.EASY;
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
      DepartureWindow.EVENING,
      this.gameState
    );
    this.oceanSim.rationsRemaining = 8.0;
    this.oceanSim.pos.x = -9999.0;
    this.oceanSim.pos.y = -9999.0;
    this.oceanSim.detections = [];
    this.oceanSim.latDeg = DEMO_LAT_DEG;
    this.oceanSim.fromLatDeg = DEMO_LAT_DEG;
    this.oceanSim.toLatDeg = DEMO_LAT_DEG;
    this.oceanSim.headingDeg = 0.0;
    this.oceanSim.solarRaDeg = DEMO_SOLAR_RA_DEG;

    this._demoVerse = {
      ...this.oceanSim.getCurrentVerse(),
      weather: 'clear',
    };
    this.oceanSim.getCurrentVerse = () => this._demoVerse;

    // Core 3D Renderers (pass null for labelLayerEl so zero star name labels appear)
    this.skyRenderer = new SkyDomeRenderer(this.scene, null);
    this.oceanRenderer = new OceanRenderer(this.scene);
    this.vakaRenderer = new VakaRenderer(this.scene);

    // Balanced 360-degree nocturnal moonlight + warm deck lantern lighting so the
    // crimson-red sails and carved prows gleam richly from every angle of the orbit
    this.starlightHemi = new THREE.HemisphereLight(0x88b0f0, 0x162840, 0.65);
    this.scene.add(this.starlightHemi);

    this.moonRimLight = new THREE.DirectionalLight(0xaecfff, 1.05);
    this.moonRimLight.position.set(-16.0, 14.0, 10.0);
    this.scene.add(this.moonRimLight);

    this.prowMoonFill = new THREE.DirectionalLight(0x9ac0f5, 0.82);
    this.prowMoonFill.position.set(16.0, 12.0, -14.0);
    this.scene.add(this.prowMoonFill);

    this.deckWarmFill = new THREE.PointLight(0xffcb82, 1.05, 26.0, 1.3);
    this.deckWarmFill.position.set(0.0, 3.4, 1.2);
    this.scene.add(this.deckWarmFill);

    // Precompute star-id sets for all 10 constellations
    this.constellationStarSets = {};
    for (const beat of CONSTELLATION_BEATS) {
      this.constellationStarSets[beat.id] = buildConstellationStarSet(beat.id);
    }

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this.elapsedSec = 0.0;
    this._activeCaptionId = null;
    this._replayShown = false;
    this._lastTimeMs = performance.now();

    this._bindEvents();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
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
      }
    });
  }

  restart() {
    this.elapsedSec = 0.0;
    this._activeCaptionId = null;
    this._replayShown = false;
    this.captionEl?.classList.remove('visible');
    this.replayWrapEl?.classList.remove('visible');
  }

  /**
   * Smoothly interpolates (azDeg, sideOffsetDeg, lookY, lstDeg) across the 10
   * beats using quintic smootherstep between consecutive beat centers so the
   * camera lingers gently on each constellation, then glides effortlessly to
   * the next along a constant-radius circular orbit around the canoe.
   */
  _sampleTourTrack(t) {
    const first = CONSTELLATION_BEATS[0];
    const last = CONSTELLATION_BEATS[CONSTELLATION_BEATS.length - 1];

    if (t <= first.centerSec) {
      const lead = smootherstep(0.0, first.centerSec, t);
      return {
        azDeg: lerp(first.azDeg + 14.0, first.azDeg, lead),
        sideOffsetDeg: first.sideOffsetDeg,
        lookY: first.lookY,
        lstDeg: first.lstDeg,
      };
    }

    for (let i = 0; i < CONSTELLATION_BEATS.length - 1; i += 1) {
      const a = CONSTELLATION_BEATS[i];
      const b = CONSTELLATION_BEATS[i + 1];
      if (t <= b.centerSec) {
        const u = smootherstep(a.centerSec, b.centerSec, t);
        return {
          azDeg: lerp(a.azDeg, b.azDeg, u),
          sideOffsetDeg: lerp(a.sideOffsetDeg, b.sideOffsetDeg, u),
          lookY: lerp(a.lookY, b.lookY, u),
          lstDeg: lerp(a.lstDeg, b.lstDeg, u),
        };
      }
    }

    const postSec = Math.max(0.0, t - last.centerSec);
    return {
      azDeg: last.azDeg - postSec * 1.4,
      sideOffsetDeg: last.sideOffsetDeg,
      lookY: last.lookY,
      lstDeg: last.lstDeg + postSec * 0.25,
    };
  }

  /**
   * Evaluates the staged reveal envelope for the active constellation beat:
   *  - Lines ease in first:   [0.0s .. 1.25s]
   *  - Cutout eases in next:  [1.05s .. 2.35s]
   *  - Hold in full glory:    [2.35s .. dur - 1.1s]
   *  - Cutout & lines ease out smoothly back to pure unmarked stars
   */
  _resolveRevealState(t) {
    for (const beat of CONSTELLATION_BEATS) {
      if (t >= beat.startSec && t <= beat.endSec) {
        const localT = t - beat.startSec;
        const dur = beat.endSec - beat.startSec;

        const linesIn = smootherstep(0.0, 1.25, localT);
        const linesOut = 1.0 - smootherstep(dur - 0.95, dur, localT);
        const linesAlpha = linesIn * linesOut;

        const cutoutIn = smootherstep(1.05, 2.35, localT);
        const cutoutOut = 1.0 - smootherstep(dur - 1.2, dur - 0.2, localT);
        const silhouetteAlpha = cutoutIn * cutoutOut;

        return {
          beat,
          linesAlpha,
          silhouetteAlpha,
        };
      }
    }
    return null;
  }

  _updateCamera(t, track) {
    const hull = this.oceanSim.hullState;
    const gentleBobY = hull ? hull.heaveM * 0.24 : 0.0;

    const camAngleRad = ((track.azDeg + track.sideOffsetDeg) * Math.PI) / 180.0;
    const lookAngleRad = (track.azDeg * Math.PI) / 180.0;

    const settle = smootherstep(DEMO_DURATION_SEC - 1.5, DEMO_DURATION_SEC + 1.5, t);
    const camY =
      2.2 + gentleBobY * 0.45 + Math.sin(t * 0.55) * (0.06 + 0.08 * settle);

    this._camPos.set(
      -Math.sin(camAngleRad) * ORBIT_RADIUS_M,
      camY,
      Math.cos(camAngleRad) * ORBIT_RADIUS_M
    );
    this._camLook.set(
      Math.sin(lookAngleRad) * LOOK_DIST_M,
      track.lookY + gentleBobY * 0.3,
      -Math.cos(lookAngleRad) * LOOK_DIST_M
    );

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  _updateOverlays(t, activeBeat) {
    const targetId = activeBeat ? activeBeat.id : null;
    if (targetId !== this._activeCaptionId) {
      this._activeCaptionId = targetId;
      if (activeBeat) {
        if (this.captionTitleEl) this.captionTitleEl.textContent = activeBeat.title;
        if (this.captionSubEl) this.captionSubEl.textContent = activeBeat.subtitle;
        this.captionEl?.classList.add('visible');
      } else {
        this.captionEl?.classList.remove('visible');
      }
    }

    if (!this._replayShown && t >= DEMO_DURATION_SEC - 1.2) {
      this._replayShown = true;
      this.replayWrapEl?.classList.add('visible');
    }
  }

  _tick(nowMs) {
    const rawDt = (nowMs - this._lastTimeMs) * 0.001;
    this._lastTimeMs = nowMs;
    const dtSec = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedSec += dtSec;
    const t = this.elapsedSec;

    // 1. Sample unified polar orbit + smooth nocturnal star wheeling
    const track = this._sampleTourTrack(t);
    this.oceanSim.elapsedRealSec = t;
    const targetLstDeg = ((track.lstDeg % 360.0) + 360.0) % 360.0;
    const deltaLst = ((targetLstDeg - DEMO_SOLAR_RA_DEG) % 360.0 + 360.0) % 360.0;
    this.oceanSim.solarHour =
      ((12.0 + deltaLst / GameConstants.SKY_ROTATION_DEG_PER_HOUR) % 24.0 + 24.0) %
      24.0;
    this.oceanSim._refreshEnvironment(dtSec);

    // Keep sky crystal clear with zero fog/overcast
    this.skyRenderer.curSeaFog = 0.0;
    this.skyRenderer.curCurtain = 0.0;
    this.skyRenderer.curOvercast = 0.0;
    this.oceanRenderer.curSeaFog = 0.0;

    // 2. Update circular low-water crane camera around the crimson-sailed canoe
    this._updateCamera(t, track);

    // 3. Staged constellation reveal: pure unmarked sky until focus, then lines ease in,
    //    then high-visibility animal cutout eases in behind them (zero star labels)
    const reveal = this._resolveRevealState(t);
    const activeBeat = reveal ? reveal.beat : null;
    const activeStarSet = activeBeat
      ? this.constellationStarSets[activeBeat.id]
      : null;

    const skyOverrides = reveal
      ? {
          forceClearSky: true,
          showLines: false,
          showAnimalSilhouettes: false,
          showStarLabels: false,
          shimmerStarIds: activeStarSet,
          guidedIntro: {
            unlockKey: activeBeat.id,
            constellationId: activeBeat.id,
            starIds: activeStarSet,
            linesAlpha: reveal.linesAlpha,
            silhouetteAlpha: reveal.silhouetteAlpha,
            labelsAlpha: 0.0,
          },
        }
      : {
          forceClearSky: true,
          showLines: false,
          showAnimalSilhouettes: false,
          showStarLabels: false,
        };

    const steerSubtle = Math.sin(t * 0.78) * 0.12;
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

    // Boost the focused animal cutout's opacity so it stands out richly & unmistakably
    // between the top title and the crimson-sailed canoe while staying behind the stars
    if (reveal && reveal.silhouetteAlpha > 0.005) {
      const cutout = this.skyRenderer.constellationCutouts?.[activeBeat.id];
      if (cutout?.mesh?.visible && cutout.uniforms?.uOpacity) {
        const starVis = this.oceanSim.sunState?.starVisibility ?? 1.0;
        cutout.uniforms.uOpacity.value =
          CUTOUT_PEAK_OPACITY * starVis * reveal.silhouetteAlpha;
      }
    }

    this.oceanRenderer.update(dtSec, t, this.oceanSim, false, 0.0, null);
    this.vakaRenderer.update(dtSec, t, this.oceanSim, this.gameState, steerSubtle, {
      showPlayerOnCanoe: true,
      difficultyOverride: Difficulty.MEDIUM,
      playerOpacity: 1.0,
      lookYawDeg: Math.sin(t * 0.45) * 10.0,
    });

    // 4. Update constellation caption & Replay button
    this._updateOverlays(t, activeBeat);

    if (!this._webglContextLost) {
      this.renderer.render(this.scene, this.camera);
    }
    requestAnimationFrame(this._tick);
  }
}

window.__KAVENGA_SKY_DEMO__ = new KavengaSkyDemoDirector();
setScreenWakeLock(true);
initPWA({ warmAudioUrls: ['./assets/audio/tide.mp3'] });
