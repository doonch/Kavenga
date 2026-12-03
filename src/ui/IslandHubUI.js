/**
 * Unified 3-Station Shore Diorama UI for Kavenga: Songs of the Star Path.
 *
 * Pairs a clean right-docked 3-station shore panel with an unobstructed 3D view of the
 * canonical island & moored voyaging canoe (`ShoreDioramaRenderer`) on the left:
 *   1. `sanctuary` — 🌺 Elder & Marae / Wild Shore (mentor encounter, quest gifts, crew & route chants)
 *   2. `sand`      — 🐚 Sand Diagrams (interactive Stick-in-the-Sand wave, cloud, wake & post lessons)
 *   3. `vigil`     — ✨ Sky Vigil (elder-guided constellation teaching & Star-Stone Night Observatory)
 *
 * Strictly zero cardinal directions or degree numbers in all player-facing copy.
 */

import { Difficulty } from '../core/gameConstants.js';
import {
  CREW_CATALOG,
  POI_LABELS,
  getAvailableRoutesFromCurrentIsland,
  getLearnedSandLessonsList,
  getReiMiroRelicGuidance,
  interactWithIslandSanctuary,
  resolveCriticalNextStepDescriptor,
} from '../core/campaignManager.js';
import { getActiveObjectivesForDisplay } from '../core/objectivesManager.js';
import {
  CONSTELLATION_LESSONS,
  getAvailableConstellationLessonForIsland,
  getAvailableUnlearnedLessonForIsland,
} from '../data/constellationLessonsData.js';
import { ISLANDS, OCEAN_BASINS } from '../data/islandsData.js';
import { getSeenSandLessonIds, markSandLessonSeen } from './OnboardingTourUI.js';
import { SandCanvas } from './SandCanvas.js';

const TOTAL_SKY_TEACHINGS = Object.keys(CONSTELLATION_LESSONS).length;

export class IslandHubUI {
  constructor(rootEl, callbacks) {
    this.rootEl = rootEl;
    this.callbacks = callbacks;

    this.activeTab = 'sanctuary';
    this.selectedLessonId = null;
    this.lastSanctuaryResult = null;
    this._currentIslandSessionId = null;
    this._seenSandLessons = getSeenSandLessonIds();
    this._recentlyClearedObjectives = [];
    this.objectivesCollapsed = false;
    this.orbitCustomized = false;
    this._lightboxMentor = null;
    this.drawerDetent = 'mid'; // 'collapsed' | 'mid' | 'tall' (phone-only)
    this._drawerMidHeight = null;
    this._drawerTabsHeight = null;
    this._drawerTransitionTimer = null;

    this._buildDOM();
  }

  get drawerCollapsed() {
    return this.drawerDetent === 'collapsed';
  }

  _buildDOM() {
    this.rootEl.innerHTML = `
      <div class="shore-stage-layout">
        <!-- LEFT VIEWPORT OVERLAY: Collapsible Ashore Objectives + Camera Orbit Hint -->
        <div class="shore-viewport-overlay">
          <section class="shore-objectives-card hidden" id="hubObjectivesCard" aria-live="polite">
            <button class="shore-objectives-header" id="btnToggleHubObjectives" type="button">
              <span class="shore-objectives-heading" id="hubObjectivesHeading">✦ Objectives</span>
              <span class="shore-objectives-chevron" id="hubObjectivesChevron">▾</span>
            </button>
            <div class="shore-objectives-list" id="hubObjectivesList"></div>
          </section>

          <div class="shore-orbit-bar">
            <span class="shore-orbit-hint">
              <span class="shore-hint-desktop">Drag to orbit · Scroll to zoom</span>
              <span class="shore-hint-touch">Drag to orbit · Pinch to zoom</span>
            </span>
            <button
              class="secondary-btn small-btn shore-reset-orbit-btn hidden"
              id="btnResetShoreOrbit"
              type="button"
              title="Reset camera view"
            >
              ⟳ Reset View
            </button>
          </div>
        </div>

        <!-- RIGHT-DOCKED 3-STATION SHORE PANEL -->
        <aside class="island-hub-shell" aria-label="Island Shore Stations">
          <header class="hub-header">
            <div class="hub-act-badge" id="hubActBadge"></div>
            <div class="hub-title-row">
              <h1 class="hub-island-name" id="hubIslandName"></h1>
              <p class="hub-island-sub" id="hubIslandSubtitle"></p>
            </div>
          </header>

          <!-- 3 CLEAR, DISTINCT SHORE STATIONS WITH LIVE STATUS BADGES -->
          <nav class="hub-poi-tabs" role="tablist" aria-label="Shore Preparation Stations">
            <button class="poi-tab-btn active" data-tab="sanctuary" id="tabBtnSanctuary" role="tab" type="button">
              <span class="station-tab-main">
                <span class="station-tab-glyph" id="tabGlyphSanctuary">🌺</span>
                <span class="station-tab-label" id="tabLabelSanctuary">Elder</span>
              </span>
              <span class="station-badge hidden" id="badgeSanctuary"></span>
            </button>

            <button class="poi-tab-btn" data-tab="vigil" id="tabBtnVigil" role="tab" type="button">
              <span class="station-tab-main">
                <span class="station-tab-glyph">✨</span>
                <span class="station-tab-label">Sky Vigil</span>
              </span>
              <span class="station-badge hidden" id="badgeVigil"></span>
            </button>

            <button class="poi-tab-btn" data-tab="sand" id="tabBtnSand" role="tab" type="button">
              <span class="station-tab-main">
                <span class="station-tab-glyph">🐚</span>
                <span class="station-tab-label">Sand</span>
              </span>
              <span class="station-badge hidden" id="badgeSand"></span>
            </button>
          </nav>

          <main class="hub-content">
            <!-- STATION 1: ELDER & MARAE / WILD SHORE -->
            <section class="hub-panel" id="panelSanctuary" role="tabpanel">
              <div class="hub-card sanctuary-card" id="sanctuaryCard">
                <div class="sanctuary-encounter-layout" id="sanctuaryEncounterLayout">
                  <aside class="mentor-portrait-panel" id="sanctuaryPortraitPanel">
                    <button class="mentor-portrait-frame" id="btnEnlargeSanctuaryPortrait" type="button" title="View full portrait">
                      <img class="mentor-fullbody-img" id="sanctuaryMentorImg" alt="" />
                    </button>
                    <div class="mentor-portrait-caption">
                      <strong id="sanctuaryMentorName"></strong>
                      <span id="sanctuaryMentorRole"></span>
                    </div>
                  </aside>

                  <div class="sanctuary-dialogue-col">
                    <div class="sanctuary-eyebrow" id="sanctuaryPoiLabel"></div>
                    <h2 id="sanctuaryTitle"></h2>
                    <p class="sanctuary-speech" id="sanctuarySpeech"></p>
                    <ul class="sanctuary-rewards" id="sanctuaryRewards"></ul>
                  </div>
                </div>

                <!-- Voyaging Crewmate Encounter Card (Taha'a -> Tama, Ua Pou -> Moana, Hiva Oa -> Kahu) -->
                <div class="sanctuary-crew-card hidden" id="sanctuaryCrewCard">
                  <button class="sanctuary-crew-thumb-btn" id="btnEnlargeSanctuaryCrew" type="button" title="View full portrait">
                    <img class="sanctuary-crew-img" id="sanctuaryCrewImg" alt="" />
                  </button>
                  <div class="sanctuary-crew-meta">
                    <span class="sand-mentor-tag" id="sanctuaryCrewStatusTag">Voyaging Companion</span>
                    <strong id="sanctuaryCrewName"></strong>
                    <span id="sanctuaryCrewTrait"></span>
                  </div>
                </div>
              </div>
            </section>

            <!-- STATION 2: STAR-STONE SKY VIGIL -->
            <section class="hub-panel hidden" id="panelVigil" role="tabpanel">
              <div class="hub-card vigil-station-card">
                <div class="vigil-launch-copy">
                  <h3 id="shoreVigilTitle">Sky Vigil</h3>
                  <p id="shoreVigilDesc"></p>
                </div>

                <div class="vigil-progress-box">
                  <div class="vigil-progress-head">
                    <strong>Constellations</strong>
                    <span id="vigilLearnedCountPill">0 / 11</span>
                  </div>
                  <div class="vigil-learned-chips" id="vigilLearnedChips"></div>
                </div>
              </div>
            </section>

            <!-- STATION 3: STICK-IN-THE-SAND REFERENCE LOG -->
            <section class="hub-panel hidden" id="panelSand" role="tabpanel">
              <div class="hub-card sand-stage-card">
                <div class="sand-stage-header">
                  <div>
                    <span class="sand-mentor-tag" id="sandStageMentor"></span>
                    <h3 id="sandStageTitle">Stick-in-the-Sand Reference</h3>
                  </div>
                  <button class="secondary-btn small-btn" id="btnRedrawSand" type="button">Redraw</button>
                </div>
                <canvas id="shoreSandCanvas" width="520" height="350"></canvas>
                <p class="sand-narration-box" id="sandStageNarration"></p>
              </div>

              <div class="hub-card sand-list-card">
                <div class="sand-list-head">
                  <h4 id="sandPoiTitle">Reference Log · Carved Ocean Cues</h4>
                  <button class="sand-mentor-mini-btn hidden" id="btnEnlargeSandPortrait" type="button" title="Inspect teaching mentor portrait">
                    <img id="sandMentorImg" alt="" />
                    <span id="sandMentorCardName"></span>
                  </button>
                </div>
                <div class="lesson-list" id="hubLessonList"></div>
              </div>
            </section>
          </main>

          <!-- Always-Visible Pinned Hub Action Bar (Optional Secondary CTA + Critical CTA) -->
          <div class="hub-critical-cta-bar" id="hubCriticalCtaBar">
            <button class="secondary-btn full-width-btn hub-secondary-cta-btn hidden" id="btnHubSecondaryCta" type="button"></button>
            <button class="primary-btn full-width-btn hub-critical-cta-btn" id="btnHubCriticalCta" type="button"></button>
          </div>
        </aside>
      </div>

      <!-- Full-Body Character Portrait Lightbox Modal -->
      <div class="modal-backdrop hidden" id="mentorPortraitModal">
        <div class="mentor-lightbox-card">
          <div class="mentor-lightbox-header">
            <div>
              <div class="sanctuary-eyebrow" id="lightboxIslandLabel"></div>
              <h3 id="lightboxMentorName"></h3>
              <p class="mentor-lightbox-role" id="lightboxMentorRole"></p>
            </div>
            <button class="secondary-btn small-btn" id="btnClosePortraitModal" type="button">Close</button>
          </div>
          <div class="mentor-lightbox-stage">
            <img class="mentor-lightbox-img" id="lightboxMentorImg" alt="" />
          </div>
        </div>
      </div>
    `;

    this.shoreSandCanvas = new SandCanvas(
      this.rootEl.querySelector('#shoreSandCanvas')
    );

    // Station Tab Switching
    this.rootEl.querySelectorAll('.poi-tab-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.currentTarget.blur();
        const tabId = btn.getAttribute('data-tab');
        this.switchTab(tabId);
      });
    });

    // Top-left Objectives Card collapse toggle
    this.rootEl
      .querySelector('#btnToggleHubObjectives')
      .addEventListener('click', (e) => {
        e.currentTarget.blur();
        this.objectivesCollapsed = !this.objectivesCollapsed;
        this._renderObjectivesTracker();
      });

    // Reset 3D camera orbit button
    this.rootEl
      .querySelector('#btnResetShoreOrbit')
      .addEventListener('click', (e) => {
        e.currentTarget.blur();
        this.callbacks.onResetOrbit?.();
      });

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') {
          this.rootEl.classList.add('touch-detected');
        }
      },
      { passive: true }
    );

    // Portrait Lightbox triggers
    this.rootEl
      .querySelector('#btnEnlargeSanctuaryPortrait')
      .addEventListener('click', () => {
        const gs = this.callbacks.getGameState();
        const isl = ISLANDS[gs?.currentIslandId];
        if (isl?.mentorPortrait) {
          this.openPortraitModal(isl);
        }
      });
    this.rootEl
      .querySelector('#btnEnlargeSandPortrait')
      .addEventListener('click', () => {
        if (this._sandMentorIsland?.mentorPortrait) {
          this.openPortraitModal(this._sandMentorIsland);
        }
      });
    this.rootEl
      .querySelector('#btnEnlargeSanctuaryCrew')
      .addEventListener('click', () => {
        const gs = this.callbacks.getGameState();
        const isl = ISLANDS[gs?.currentIslandId];
        const crewId = isl?.rewards?.recruitsCrew;
        if (crewId) {
          this.openCrewPortraitModal(crewId);
        }
      });
    this.rootEl
      .querySelector('#btnClosePortraitModal')
      .addEventListener('click', () => {
        this.closePortraitModal();
      });
    this.rootEl
      .querySelector('#mentorPortraitModal')
      .addEventListener('click', (e) => {
        if (e.target.id === 'mentorPortraitModal') {
          this.closePortraitModal();
        }
      });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.rootEl.classList.contains('hidden')) {
        const modalEl = this.rootEl.querySelector('#mentorPortraitModal');
        if (modalEl && !modalEl.classList.contains('hidden')) {
          this.closePortraitModal();
        }
      }
    });

    // Redraw Sand button
    this.rootEl.querySelector('#btnRedrawSand').addEventListener('click', () => {
      this._renderSelectedShoreLesson(true);
    });

    // Standardized panel-local secondary CTA (shown above Critical CTA when active panel has a non-critical action)
    this.rootEl
      .querySelector('#btnHubSecondaryCta')
      .addEventListener('click', (e) => {
        e.currentTarget.blur();
        this._handleSecondaryCtaClick();
      });

    // Always-visible pinned critical-path CTA
    this.rootEl
      .querySelector('#btnHubCriticalCta')
      .addEventListener('click', (e) => {
        e.currentTarget.blur();
        this._handleCriticalCtaClick();
      });

    // Phone-only 3-detent bottom drawer drag/tap gesture from Hub header
    this._bindPhoneDrawerGestures();
    window.addEventListener('resize', () => {
      if (!this._isPhoneViewport() && this.drawerDetent !== 'mid') {
        this._setDrawerDetent('mid', { immediate: true });
      }
    });
  }

  _isPhoneViewport() {
    return (
      typeof window !== 'undefined' &&
      (window.innerWidth <= 540 ||
        (window.innerHeight <= 500 && window.innerWidth > window.innerHeight))
    );
  }

  _measureDrawerHeights() {
    const shellEl = this.rootEl.querySelector('.island-hub-shell');
    const layoutEl = this.rootEl.querySelector('.shore-stage-layout');
    const headerEl = this.rootEl.querySelector('.hub-header');
    const tabsEl = this.rootEl.querySelector('.hub-poi-tabs');
    const ctaBarEl = this.rootEl.querySelector('#hubCriticalCtaBar');
    if (!shellEl || !headerEl) return null;

    const shellStyle = getComputedStyle(shellEl);
    const padTop = parseFloat(shellStyle.paddingTop) || 0;
    const padBottom = parseFloat(shellStyle.paddingBottom) || 0;
    const headerH = headerEl.getBoundingClientRect().height;
    const criticalBtnEl = this.rootEl.querySelector('#btnHubCriticalCta');
    const ctaBarStyle = ctaBarEl ? getComputedStyle(ctaBarEl) : null;
    const ctaCollapsedH = criticalBtnEl
      ? criticalBtnEl.getBoundingClientRect().height +
        (parseFloat(ctaBarStyle?.paddingTop) || 0) +
        (parseFloat(ctaBarStyle?.borderTopWidth) || 0)
      : ctaBarEl
        ? ctaBarEl.getBoundingClientRect().height
        : 0;
    const collapsedH = Math.ceil(padTop + headerH + 8 + ctaCollapsedH + padBottom);

    if (this.drawerDetent !== 'collapsed' && tabsEl && tabsEl.offsetHeight > 0) {
      const ts = getComputedStyle(tabsEl);
      this._drawerTabsHeight = Math.ceil(
        tabsEl.getBoundingClientRect().height +
          (parseFloat(ts.marginTop) || 0) +
          (parseFloat(ts.marginBottom) || 0)
      );
    }
    const tabsFullH = this._drawerTabsHeight || 68;

    const layoutH = layoutEl
      ? Math.round(layoutEl.getBoundingClientRect().height)
      : Math.max(300, window.innerHeight - 20);
    const isLandscapePhone =
      window.innerHeight <= 500 && window.innerWidth > window.innerHeight;
    const tallH = Math.max(collapsedH + 120, layoutH - 48);

    let midH;
    if (isLandscapePhone) {
      midH = tallH;
    } else if (this.drawerDetent === 'mid') {
      const measured = Math.round(shellEl.getBoundingClientRect().height);
      midH = Math.min(tallH, Math.max(collapsedH + 40, measured));
      this._drawerMidHeight = midH;
    } else {
      const fallbackMid = Math.round(layoutH * 0.58);
      midH = Math.min(
        tallH,
        Math.max(collapsedH + 100, this._drawerMidHeight || fallbackMid)
      );
    }

    return { shellEl, tabsEl, collapsedH, midH, tallH, tabsFullH };
  }

  _resetDrawerInlineStyles(shellEl, tabsEl) {
    if (shellEl) {
      shellEl.classList.remove('drawer-dragging', 'drawer-animating');
      shellEl.style.height = '';
      shellEl.style.maxHeight = '';
    }
    if (tabsEl) {
      tabsEl.style.maxHeight = '';
      tabsEl.style.overflow = '';
      tabsEl.style.marginTop = '';
      tabsEl.style.marginBottom = '';
      tabsEl.style.opacity = '';
    }
  }

  _setDrawerCollapsed(collapsed, opts = {}) {
    this._setDrawerDetent(collapsed ? 'collapsed' : 'mid', opts);
  }

  _setDrawerDetent(
    detent,
    { fromHeight = null, immediate = false } = {}
  ) {
    const valid = detent === 'collapsed' || detent === 'tall' ? detent : 'mid';
    const next = this._isPhoneViewport() ? valid : 'mid';
    const shellEl = this.rootEl.querySelector('.island-hub-shell');
    const tabsEl = this.rootEl.querySelector('.hub-poi-tabs');
    if (!shellEl) return;

    const applyClasses = (state) => {
      shellEl.classList.toggle('hub-drawer-collapsed', state === 'collapsed');
      shellEl.classList.toggle('hub-drawer-tall', state === 'tall');
    };

    clearTimeout(this._drawerTransitionTimer);
    if (immediate) {
      this.drawerDetent = next;
      applyClasses(next);
      this._resetDrawerInlineStyles(shellEl, tabsEl);
      return;
    }

    const metrics = this._measureDrawerHeights();
    if (!metrics) {
      this.drawerDetent = next;
      applyClasses(next);
      return;
    }

    const { collapsedH, midH, tallH } = metrics;
    const heightFor = (state) =>
      state === 'collapsed' ? collapsedH : state === 'tall' ? tallH : midH;

    const startH = fromHeight !== null ? fromHeight : heightFor(this.drawerDetent);
    const endH = heightFor(next);

    this.drawerDetent = next;
    shellEl.classList.remove(
      'hub-drawer-collapsed',
      'hub-drawer-tall',
      'drawer-dragging'
    );
    this._resetDrawerInlineStyles(null, tabsEl);
    shellEl.style.height = `${Math.round(startH)}px`;
    shellEl.style.maxHeight = `${Math.round(startH)}px`;
    void shellEl.offsetHeight;

    shellEl.classList.add('drawer-animating');
    requestAnimationFrame(() => {
      shellEl.style.height = `${Math.round(endH)}px`;
      shellEl.style.maxHeight = `${Math.round(endH)}px`;
    });

    this._drawerTransitionTimer = setTimeout(() => {
      applyClasses(next);
      this._resetDrawerInlineStyles(shellEl, tabsEl);
    }, 240);
  }

  _bindPhoneDrawerGestures() {
    const headerEl = this.rootEl.querySelector('.hub-header');
    if (!headerEl) return;

    let activePointerId = null;
    let startY = 0;
    let startHeight = 0;
    let startDetent = 'mid';
    let moved = false;
    let lastDy = 0;
    let currentH = 0;
    let metrics = null;

    const finishDrag = (e) => {
      if (activePointerId !== e.pointerId) return;
      headerEl.releasePointerCapture?.(e.pointerId);
      activePointerId = null;

      if (!metrics) return;
      const { shellEl, tabsEl, collapsedH, midH, tallH } = metrics;
      const hasTall = tallH - midH >= 36;
      shellEl.classList.remove('drawer-dragging');
      this._resetDrawerInlineStyles(null, tabsEl);

      if (!moved) {
        if (startDetent === 'collapsed') {
          this._setDrawerDetent('mid', { fromHeight: collapsedH });
        } else if (startDetent === 'tall') {
          this._setDrawerDetent('mid', { fromHeight: tallH });
        } else {
          this._resetDrawerInlineStyles(shellEl, tabsEl);
        }
        return;
      }

      let targetDetent = 'mid';
      if (lastDy < -28) {
        // Dragged upward
        if (startDetent === 'collapsed') {
          targetDetent =
            hasTall && currentH > (midH + tallH) * 0.5 ? 'tall' : 'mid';
        } else {
          targetDetent = hasTall ? 'tall' : 'mid';
        }
      } else if (lastDy > 28) {
        // Dragged downward
        if (startDetent === 'tall') {
          targetDetent =
            currentH < (collapsedH + midH) * 0.5 ? 'collapsed' : 'mid';
        } else {
          targetDetent = 'collapsed';
        }
      } else {
        // Slow release: snap to nearest detent
        const candidates = [
          { state: 'collapsed', h: collapsedH },
          { state: 'mid', h: midH },
        ];
        if (hasTall) {
          candidates.push({ state: 'tall', h: tallH });
        }
        candidates.sort((a, b) => Math.abs(a.h - currentH) - Math.abs(b.h - currentH));
        targetDetent = candidates[0].state;
      }

      this._setDrawerDetent(targetDetent, { fromHeight: currentH });
    };

    headerEl.addEventListener('pointerdown', (e) => {
      if (!this._isPhoneViewport()) return;
      if (e.button !== undefined && e.button !== 0) return;

      clearTimeout(this._drawerTransitionTimer);
      metrics = this._measureDrawerHeights();
      if (!metrics) return;

      const { shellEl, collapsedH, midH, tallH } = metrics;
      activePointerId = e.pointerId;
      startY = e.clientY;
      startDetent = this.drawerDetent;
      startHeight =
        startDetent === 'collapsed'
          ? collapsedH
          : startDetent === 'tall'
            ? tallH
            : midH;
      currentH = startHeight;
      lastDy = 0;
      moved = false;

      shellEl.classList.remove(
        'hub-drawer-collapsed',
        'hub-drawer-tall',
        'drawer-animating'
      );
      shellEl.classList.add('drawer-dragging');
      shellEl.style.height = `${Math.round(startHeight)}px`;
      shellEl.style.maxHeight = `${Math.round(startHeight)}px`;
      headerEl.setPointerCapture?.(e.pointerId);
    });

    headerEl.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId || !metrics) return;
      const dy = e.clientY - startY;
      lastDy = dy;
      if (Math.abs(dy) > 5) {
        moved = true;
      }
      const { shellEl, tabsEl, collapsedH, tallH, tabsFullH } = metrics;
      currentH = Math.max(collapsedH, Math.min(tallH, startHeight - dy));
      shellEl.style.height = `${Math.round(currentH)}px`;
      shellEl.style.maxHeight = `${Math.round(currentH)}px`;

      const availMiddle = Math.max(0, currentH - collapsedH);
      if (tabsEl) {
        if (availMiddle >= tabsFullH) {
          this._resetDrawerInlineStyles(null, tabsEl);
        } else {
          const ratio = availMiddle / Math.max(1, tabsFullH);
          tabsEl.style.maxHeight = `${Math.round(availMiddle)}px`;
          tabsEl.style.overflow = 'hidden';
          tabsEl.style.marginTop = `${(ratio * 10).toFixed(1)}px`;
          tabsEl.style.marginBottom = `${(ratio * 10).toFixed(1)}px`;
          tabsEl.style.opacity = ratio.toFixed(2);
        }
      }
    });

    headerEl.addEventListener('pointerup', finishDrag);
    headerEl.addEventListener('pointercancel', finishDrag);
  }

  setOrbitCustomized(customized) {
    this.orbitCustomized = Boolean(customized);
    this.rootEl
      .querySelector('#btnResetShoreOrbit')
      ?.classList.toggle('hidden', !this.orbitCustomized);
  }

  _triggerSanctuaryInteraction() {
    const gs = this.callbacks.getGameState();
    if (!gs) return;
    this.lastSanctuaryResult = interactWithIslandSanctuary(gs);
    if (
      this.lastSanctuaryResult?.voiceId &&
      !(this.lastSanctuaryResult?.newlyRecruitedCrew?.length > 0) &&
      this.lastSanctuaryResult?.newlyUpgradedVakaTier !== 3
    ) {
      this.callbacks.onPlayVoice?.(this.lastSanctuaryResult.voiceId);
    }
    if (this.lastSanctuaryResult?.clearedObjectives?.length) {
      this.flashClearedObjectives(this.lastSanctuaryResult.clearedObjectives);
    }
    this.callbacks.onSanctuaryInteracted?.(this.lastSanctuaryResult);
  }

  flashClearedObjectives(clearedList) {
    if (!Array.isArray(clearedList) || clearedList.length === 0) return;
    for (const def of clearedList) {
      this._recentlyClearedObjectives.push(def);
    }
    this._renderObjectivesTracker();
    clearTimeout(this._clearedObjTimer);
    this._clearedObjTimer = setTimeout(() => {
      this._recentlyClearedObjectives = [];
      this._renderObjectivesTracker();
    }, 2800);
  }

  _renderObjectivesTracker() {
    const cardEl = this.rootEl.querySelector('#hubObjectivesCard');
    const listEl = this.rootEl.querySelector('#hubObjectivesList');
    const headEl = this.rootEl.querySelector('#hubObjectivesHeading');
    const chevEl = this.rootEl.querySelector('#hubObjectivesChevron');
    if (!cardEl || !listEl) return;

    const gs = this.callbacks.getGameState();
    const activeItems = getActiveObjectivesForDisplay(gs).filter(
      (item) => !this.callbacks.isObjectivePending?.(item.id)
    );
    const recentCleared = this._recentlyClearedObjectives || [];

    if (activeItems.length === 0 && recentCleared.length === 0) {
      cardEl.classList.add('hidden');
      cardEl.classList.remove('swipe-in-top');
      return;
    }

    const wasHidden = cardEl.classList.contains('hidden');
    cardEl.classList.remove('hidden');
    if (wasHidden) {
      cardEl.classList.remove('swipe-in-top');
      void cardEl.offsetWidth;
      cardEl.classList.add('swipe-in-top');
    }
    if (headEl) {
      headEl.textContent =
        activeItems.length > 0
          ? `✦ Objectives (${activeItems.length})`
          : '✦ Objective Cleared';
    }
    if (chevEl) {
      chevEl.textContent = this.objectivesCollapsed ? '▸' : '▾';
    }
    listEl.classList.toggle('hidden', this.objectivesCollapsed);
    if (this.objectivesCollapsed) return;

    listEl.innerHTML = '';

    for (const c of recentCleared) {
      const div = document.createElement('div');
      div.className = 'shore-obj-item cleared-flash';
      div.innerHTML = `
        <span class="shore-obj-check">✓</span>
        <div class="shore-obj-copy">
          <strong>${c.glyph || '✦'} ${c.title}</strong>
          <span class="shore-obj-cleared-tag">Objective Cleared</span>
        </div>
      `;
      listEl.appendChild(div);
    }

    for (const item of activeItems) {
      const swipeIn = Boolean(this.callbacks.consumeObjectiveSwipeIn?.(item.id));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shore-obj-item shore-obj-btn ${item.isHere ? 'is-local' : ''} ${
        item.hasRequiredCargo ? 'cargo-ready' : ''
      } ${swipeIn ? 'swipe-in-top' : ''}`;
      btn.title = item.isHere
        ? 'Go to Elder station'
        : 'Open Vaka & Routes';
      btn.innerHTML = `
        <span class="shore-obj-bullet" aria-hidden="true">${item.glyph || '✦'}</span>
        <div class="shore-obj-copy">
          <div class="shore-obj-title-row">
            <strong>${item.title}</strong>
            ${
              item.statusBadge
                ? `<span class="shore-obj-badge">${item.statusBadge}</span>`
                : ''
            }
          </div>
          <span class="shore-obj-detail">${item.detail}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (item.isHere) {
          this.switchTab('sanctuary');
        } else {
          this.callbacks.onOpenCanoeModal?.();
        }
      });
      listEl.appendChild(btn);
    }
  }

  _showCharacterLightbox({ eyebrow, name, role, portrait, alt }) {
    if (!portrait) return;
    this._lightboxMentor = { eyebrow, name, role, portrait };
    this.rootEl.querySelector('#lightboxIslandLabel').textContent = eyebrow;
    this.rootEl.querySelector('#lightboxMentorName').textContent = name;
    this.rootEl.querySelector('#lightboxMentorRole').textContent = role;
    const imgEl = this.rootEl.querySelector('#lightboxMentorImg');
    imgEl.src = portrait;
    imgEl.alt = alt || `${name} — full-body portrait in traditional attire`;
    this.rootEl.querySelector('#mentorPortraitModal').classList.remove('hidden');
  }

  openPortraitModal(isl) {
    if (!isl?.mentorPortrait) return;
    this._showCharacterLightbox({
      eyebrow: `${isl.name} · ${isl.subtitle}`,
      name: isl.mentorName,
      role: isl.mentorRole || 'Island Wayfinder',
      portrait: isl.mentorPortrait,
      alt: `${isl.mentorName} — full-body portrait in traditional attire on ${isl.name}`,
    });
  }

  openCrewPortraitModal(crewId) {
    const cr = CREW_CATALOG[crewId];
    if (!cr?.portrait) return;
    const homeIsl = ISLANDS[cr.homeIslandId];
    this._showCharacterLightbox({
      eyebrow: homeIsl
        ? `Voyaging Companion · Recruited on ${homeIsl.name}`
        : 'Voyaging Companion',
      name: cr.name,
      role: `${cr.role} — ${cr.traitText}`,
      portrait: cr.portrait,
      alt: `${cr.name} (${cr.role}) — full-body portrait in traditional attire`,
    });
  }

  closePortraitModal() {
    this._lightboxMentor = null;
    this.rootEl.querySelector('#mentorPortraitModal')?.classList.add('hidden');
  }

  show(initialTab = 'sanctuary') {
    const gs = this.callbacks.getGameState();
    const curIslId = gs?.currentIslandId || 'raiatea';

    // Reset per-visit state only when arriving on a different island
    if (this._currentIslandSessionId !== curIslId) {
      this._currentIslandSessionId = curIslId;
      this.lastSanctuaryResult = null;
      this.selectedLessonId = null;
    }

    this.rootEl.classList.remove('hidden');
    this.closePortraitModal();
    this._setDrawerDetent('mid', { immediate: true });

    const validTabs = ['sanctuary', 'sand', 'vigil'];
    const resolvedTab = validTabs.includes(initialTab) ? initialTab : 'sanctuary';
    this.switchTab(resolvedTab);
  }

  hide() {
    this.shoreSandCanvas.stopAnimation();
    this.closePortraitModal();
    this._setDrawerDetent('mid', { immediate: true });
    this.callbacks.onStopVoice?.();
    this.rootEl.classList.add('hidden');
  }

  switchTab(tabId) {
    const validTabs = ['sanctuary', 'sand', 'vigil'];
    const nextTab = validTabs.includes(tabId) ? tabId : 'sanctuary';
    const wasCollapsed = this.drawerDetent === 'collapsed';
    if (wasCollapsed) {
      this._setDrawerDetent('mid');
    }
    if (nextTab !== this.activeTab || nextTab !== 'sanctuary') {
      this.callbacks.onStopVoice?.();
    }
    this.activeTab = nextTab;

    this.rootEl.querySelectorAll('.poi-tab-btn').forEach((btn) => {
      const active = btn.getAttribute('data-tab') === nextTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.rootEl
      .querySelector('#panelSanctuary')
      .classList.toggle('hidden', nextTab !== 'sanctuary');
    this.rootEl
      .querySelector('#panelSand')
      .classList.toggle('hidden', nextTab !== 'sand');
    this.rootEl
      .querySelector('#panelVigil')
      .classList.toggle('hidden', nextTab !== 'vigil');

    if (nextTab !== 'sand') {
      this.shoreSandCanvas.stopAnimation();
    }

    this._seenSandLessons = getSeenSandLessonIds();
    this.refresh();

    if (nextTab === 'sand') {
      if (this.selectedLessonId && !this._seenSandLessons.has(this.selectedLessonId)) {
        this._seenSandLessons.add(this.selectedLessonId);
        markSandLessonSeen(this.selectedLessonId);
        this._refreshSandLessonsList();
        this._updateStationBadges();
      }
      this._renderSelectedShoreLesson(true);
      if (wasCollapsed) {
        setTimeout(() => this._scrollSandStageIntoView(), 260);
      }
    }

    this.callbacks.onStationChanged?.(nextTab);
  }

  refresh() {
    const gs = this.callbacks.getGameState();
    if (!gs) return;

    const isl = ISLANDS[gs.currentIslandId] || ISLANDS.raiatea;
    const basin = OCEAN_BASINS[isl.basinId];

    // Header
    const chartedMainCount = Object.keys(gs.discoveredIslands || {}).filter(
      (id) => !ISLANDS[id]?.isSecret
    ).length;
    this.rootEl.querySelector('#hubActBadge').textContent =
      `Act ${basin.act} · ${basin.name} · ${chartedMainCount}/16 Charted`;
    this.rootEl.querySelector('#hubIslandName').textContent = isl.name;
    const uninhabitedLabel = isl.isSecret
      ? 'Silent Stone-Guardian Isle'
      : 'Uninhabited Wild Atoll';
    this.rootEl.querySelector('#hubIslandSubtitle').textContent =
      `${isl.subtitle}${isl.mentorName ? ` · ${isl.mentorName}` : ` · ${uninhabitedLabel}`}`;

    // Station 1 tab title adapts naturally to inhabited vs wild / monolith shores
    this.rootEl.querySelector('#tabGlyphSanctuary').textContent = isl.isSecret
      ? '🗿'
      : isl.inhabited
        ? '🌺'
        : '🌴';
    this.rootEl.querySelector('#tabLabelSanctuary').textContent = isl.isSecret
      ? 'Moai Shore'
      : isl.inhabited
        ? 'Elder'
        : 'Rookery';

    const [, pSand] = isl.pois;
    this.rootEl.querySelector('#sandPoiTitle').textContent =
      (pSand && POI_LABELS[pSand]) || 'Carved Ocean Cue Diagrams';

    const criticalStep = this._resolveCriticalNextStep(gs);

    this._renderObjectivesTracker();
    this._refreshSanctuaryPanel();
    this._refreshSandLessonsList();
    this._refreshVigilPanel();
    this._updateStationBadges();
    this._refreshSecondaryCta(criticalStep);
    this._refreshCriticalCta(criticalStep);
  }

  _resolveCriticalNextStep(gs) {
    const isl = ISLANDS[gs.currentIslandId] || ISLANDS.raiatea;
    const routes = this._getAvailableRoutes();
    const unlearnedLocal = getAvailableUnlearnedLessonForIsland(gs, isl.id);
    const sel = this.callbacks.getSelectedRouteAndDeparture?.();
    const desc = resolveCriticalNextStepDescriptor(gs, {
      routes,
      selectedSong: sel?.song || null,
      lastSanctuaryResult: this.lastSanctuaryResult,
      unlearnedLocal,
    });

    if (desc.kind === 'sanctuary') {
      return {
        kind: desc.kind,
        label: desc.label,
        run: () => {
          if (this.activeTab !== 'sanctuary') {
            this.switchTab('sanctuary');
          }
          this._triggerSanctuaryInteraction();
          this.refresh();
        },
      };
    }

    if (desc.kind === 'vigil') {
      return {
        kind: desc.kind,
        label: desc.label,
        run: () => {
          this.callbacks.onOpenSkyVigil?.({
            islandId: isl.id,
            guidedLessonId: unlearnedLocal.id,
          });
        },
      };
    }

    if (desc.kind === 'sail') {
      const departure =
        sel?.song?.id === desc.song?.id && sel?.departure
          ? sel.departure
          : desc.song?.recommendedDeparture;
      return {
        kind: desc.kind,
        label: desc.label,
        run: () => {
          if (desc.song) {
            if (this.callbacks.onOpenVoyageConfirm) {
              this.callbacks.onOpenVoyageConfirm(desc.song, departure);
            } else {
              this.callbacks.onLaunchVoyage?.(desc.song, departure);
            }
          }
        },
      };
    }

    return {
      kind: 'canoe',
      label: desc.label,
      run: () => {
        this.callbacks.onOpenCanoeModal?.();
      },
    };
  }

  _resolveSecondaryPanelAction(gs, criticalStep = null) {
    const isl = ISLANDS[gs.currentIslandId] || ISLANDS.raiatea;
    const step = criticalStep || this._resolveCriticalNextStep(gs);

    if (this.activeTab === 'vigil' && step.kind !== 'vigil') {
      const unlearnedLocal = getAvailableUnlearnedLessonForIsland(gs, isl.id);
      return {
        label: unlearnedLocal
          ? `✨ Learn ${unlearnedLocal.title}`
          : '✨ Enter Sky Vigil',
        run: () => {
          this.callbacks.onOpenSkyVigil?.({
            islandId: isl.id,
            guidedLessonId: unlearnedLocal ? unlearnedLocal.id : undefined,
          });
        },
      };
    }

    if (this.activeTab === 'sanctuary' && step.kind !== 'sanctuary') {
      const activeObjs = getActiveObjectivesForDisplay(gs);
      const hasGiftHere = activeObjs.some((o) => o.isHere && o.hasRequiredCargo);
      let label;
      if (isl.inhabited && isl.mentorPortrait) {
        const relic = getReiMiroRelicGuidance(gs);
        if (isl.id === 'mangareva' && relic.needsRongo) {
          label = "Present Rei Miro & Mata'a to Elder Rongo";
        } else if (isl.id === 'hawaii' && relic.needsCouncil) {
          label = "Present Rei Miro & Mata'a to the Ancestral Council";
        } else {
          label = hasGiftHere
            ? `Present Offering to ${isl.mentorName}`
            : `Greet ${isl.mentorName}`;
        }
      } else {
        label = isl.isSecret
          ? 'Survey the Silent Moai Terrace'
          : 'Harvest Wild Rookery & Shallows';
      }
      return {
        label,
        run: () => {
          this._triggerSanctuaryInteraction();
          this.refresh();
        },
      };
    }

    return null;
  }

  _refreshSecondaryCta(precomputedStep = null) {
    const gs = this.callbacks.getGameState();
    const btn = this.rootEl.querySelector('#btnHubSecondaryCta');
    if (!gs || !btn) return;
    const action = this._resolveSecondaryPanelAction(gs, precomputedStep);
    this._currentSecondaryAction = action;
    if (action) {
      btn.textContent = action.label;
      btn.classList.remove('hidden');
    } else {
      btn.textContent = '';
      btn.classList.add('hidden');
    }
  }

  _handleSecondaryCtaClick() {
    const gs = this.callbacks.getGameState();
    if (!gs) return;
    const action = this._resolveSecondaryPanelAction(gs);
    action?.run?.();
  }

  _refreshCriticalCta(precomputedStep = null) {
    const gs = this.callbacks.getGameState();
    const btn = this.rootEl.querySelector('#btnHubCriticalCta');
    if (!gs || !btn) return;
    const step = precomputedStep || this._resolveCriticalNextStep(gs);
    this._currentCriticalStep = step;
    btn.textContent = step.label;
  }

  _handleCriticalCtaClick() {
    const gs = this.callbacks.getGameState();
    if (!gs) return;
    const step = this._resolveCriticalNextStep(gs);
    step.run();
  }

  _setBadge(el, text, variant) {
    if (!el) return;
    if (!text) {
      el.className = 'station-badge hidden';
      el.textContent = '';
      return;
    }
    el.className = `station-badge ${variant || 'badge-neutral'}`;
    el.textContent = text;
  }

  _updateStationBadges() {
    const gs = this.callbacks.getGameState();
    if (!gs) return;
    const isl = ISLANDS[gs.currentIslandId] || ISLANDS.raiatea;

    // 1. Elder / Sanctuary badge
    const activeObjs = getActiveObjectivesForDisplay(gs);
    const hasLocalActionObj = activeObjs.some((o) => o.isHere);
    if (hasLocalActionObj) {
      const hasReadyGift = activeObjs.some((o) => o.isHere && o.hasRequiredCargo);
      this._setBadge(
        this.rootEl.querySelector('#badgeSanctuary'),
        hasReadyGift ? 'Gift' : isl.inhabited ? 'Meet' : 'Gather',
        'badge-action'
      );
    } else if (this.lastSanctuaryResult || !isl.isSecret) {
      this._setBadge(
        this.rootEl.querySelector('#badgeSanctuary'),
        '✓',
        'badge-done'
      );
    } else {
      this._setBadge(this.rootEl.querySelector('#badgeSanctuary'), '', '');
    }

    // 3. Sand Reference Log badge
    this._seenSandLessons = getSeenSandLessonIds();
    const lessons = getLearnedSandLessonsList(gs);
    const localUnseen = (isl.sandLessons || []).some(
      (lid) => gs.learnedSandLessons?.[lid] && !this._seenSandLessons.has(lid)
    );
    if (localUnseen) {
      this._setBadge(
        this.rootEl.querySelector('#badgeSand'),
        'New',
        'badge-action'
      );
    } else if (lessons.length > 0) {
      this._setBadge(
        this.rootEl.querySelector('#badgeSand'),
        String(lessons.length),
        'badge-neutral'
      );
    } else {
      this._setBadge(this.rootEl.querySelector('#badgeSand'), '', '');
    }

    // 3. Sky Vigil badge
    const unlearnedLocal = getAvailableUnlearnedLessonForIsland(gs, isl.id);
    const localConstLesson = getAvailableConstellationLessonForIsland(gs, isl.id);
    if (unlearnedLocal) {
      this._setBadge(
        this.rootEl.querySelector('#badgeVigil'),
        'Teach',
        'badge-teach'
      );
    } else if (
      localConstLesson &&
      gs.hasLearnedConstellation(localConstLesson.unlockKey)
    ) {
      this._setBadge(this.rootEl.querySelector('#badgeVigil'), '✓', 'badge-done');
    } else {
      this._setBadge(this.rootEl.querySelector('#badgeVigil'), '', '');
    }
  }

  _refreshSanctuaryPanel() {
    const gs = this.callbacks.getGameState();
    const isl = ISLANDS[gs.currentIslandId] || ISLANDS.raiatea;
    const [, , pSanct] = isl.pois;
    this.rootEl.querySelector('#sanctuaryPoiLabel').textContent =
      POI_LABELS[pSanct || isl.pois[isl.pois.length - 1]] || isl.name;

    const layoutEl = this.rootEl.querySelector('#sanctuaryEncounterLayout');
    const portraitPanel = this.rootEl.querySelector('#sanctuaryPortraitPanel');

    if (isl.inhabited && isl.mentorPortrait) {
      layoutEl.classList.remove('no-mentor');
      portraitPanel.classList.remove('hidden');
      const imgEl = this.rootEl.querySelector('#sanctuaryMentorImg');
      imgEl.src = isl.mentorPortrait;
      imgEl.alt = `${isl.mentorName} — full-body portrait in traditional attire on ${isl.name}`;
      this.rootEl.querySelector('#sanctuaryMentorName').textContent =
        isl.mentorName;
      this.rootEl.querySelector('#sanctuaryMentorRole').textContent =
        isl.mentorRole || isl.subtitle;
    } else {
      layoutEl.classList.add('no-mentor');
      portraitPanel.classList.add('hidden');
    }

    const res = this.lastSanctuaryResult || {
      title: isl.mentorName
        ? `${isl.mentorName} Awaits`
        : isl.isSecret
          ? 'Silent Guardians of Rapa Nui'
          : 'Uninhabited Lagoon Outpost',
      speech: isl.inhabited
        ? `Step forward to speak with ${isl.mentorName}, exchange island gifts, and receive the next star-path chant.`
        : isl.isSecret
          ? 'Colossal volcanic-tuff Moai stand upright along the shore gazing out across the ocean swell.'
          : 'Explore the wild coral shallows and seabird rookery to gather rare voyage gifts.',
      rewardsList: [],
    };

    this.rootEl.querySelector('#sanctuaryTitle').textContent = res.title;
    this.rootEl.querySelector('#sanctuarySpeech').textContent = res.speech;
    this.rootEl.querySelector('#sanctuaryRewards').innerHTML = (
      res.rewardsList || []
    )
      .map((r) => `<li>✦ ${r}</li>`)
      .join('');

    // Crewmate Encounter Card on Taha'a, Ua Pou, Hiva Oa
    const crewCardEl = this.rootEl.querySelector('#sanctuaryCrewCard');
    const crewId = isl.rewards?.recruitsCrew;
    const crewObj = crewId ? CREW_CATALOG[crewId] : null;
    if (crewObj?.portrait) {
      crewCardEl.classList.remove('hidden');
      const isAboard = gs.recruitedCrew.includes(crewId);
      const crewImg = this.rootEl.querySelector('#sanctuaryCrewImg');
      crewImg.src = crewObj.portrait;
      crewImg.alt = `${crewObj.name} · ${crewObj.role}`;
      this.rootEl.querySelector('#sanctuaryCrewStatusTag').textContent = isAboard
        ? 'Voyaging Companion · Aboard Your Vaka'
        : 'Voyaging Companion Ashore';
      this.rootEl.querySelector('#sanctuaryCrewName').textContent =
        `${crewObj.name} · ${crewObj.role}`;
      this.rootEl.querySelector('#sanctuaryCrewTrait').textContent =
        crewObj.traitText;
    } else {
      crewCardEl.classList.add('hidden');
    }
  }

  _refreshSandLessonsList() {
    const gs = this.callbacks.getGameState();
    const curIsl = ISLANDS[gs?.currentIslandId] || ISLANDS.raiatea;
    const lessons = getLearnedSandLessonsList(gs);
    const listEl = this.rootEl.querySelector('#hubLessonList');
    const miniMentorBtn = this.rootEl.querySelector('#btnEnlargeSandPortrait');
    this._seenSandLessons = getSeenSandLessonIds();
    listEl.innerHTML = '';

    if (!lessons.length) {
      miniMentorBtn.classList.add('hidden');
      this._sandMentorIsland = null;
      return;
    }

    // Sort unseen current-shore lessons first, then seen current-shore lessons, keeping prior log in story order
    const ordered = lessons
      .map((les, idx) => ({ les, idx }))
      .sort((a, b) => {
        const aLocal = a.les.islandId === curIsl.id;
        const bLocal = b.les.islandId === curIsl.id;
        const aUnseen = aLocal && !this._seenSandLessons.has(a.les.id) ? 0 : aLocal ? 1 : 2;
        const bUnseen = bLocal && !this._seenSandLessons.has(b.les.id) ? 0 : bLocal ? 1 : 2;
        if (aUnseen !== bUnseen) return aUnseen - bUnseen;
        return a.idx - b.idx;
      })
      .map((entry) => entry.les);

    // Prefer selecting an unseen/local lesson first when arriving or unlocking a new diagram
    const unseenLocalMatch = ordered.find(
      (l) => l.islandId === curIsl.id && !this._seenSandLessons.has(l.id)
    );
    if (
      !this.selectedLessonId ||
      !ordered.some((l) => l.id === this.selectedLessonId) ||
      (unseenLocalMatch &&
        this.selectedLessonId !== unseenLocalMatch.id &&
        this.activeTab !== 'sand')
    ) {
      this.selectedLessonId = (unseenLocalMatch || ordered[0]).id;
    }

    for (const les of ordered) {
      const isLocal = les.islandId === curIsl.id;
      const isUnseen = isLocal && !this._seenSandLessons.has(les.id);
      const srcIslName = ISLANDS[les.islandId]?.name || les.islandId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lesson-choice-btn ${les.id === this.selectedLessonId ? 'selected' : ''}`;
      btn.innerHTML = `
        <div class="lesson-choice-row">
          <strong>${les.title}</strong>
          ${
            isUnseen
              ? '<span class="station-badge badge-action">New</span>'
              : isLocal
                ? '<span class="station-badge badge-neutral">This Shore</span>'
                : ''
          }
        </div>
        <span>${srcIslName} · ${les.mentor}</span>
      `;
      btn.addEventListener('click', () => {
        this.selectedLessonId = les.id;
        this._seenSandLessons.add(les.id);
        markSandLessonSeen(les.id);
        this._refreshSandLessonsList();
        this._updateStationBadges();
        this._renderSelectedShoreLesson(true);
      });
      listEl.appendChild(btn);
    }

    const activeLesson =
      lessons.find((l) => l.id === this.selectedLessonId) || ordered[0];
    const mentorIsl = activeLesson ? ISLANDS[activeLesson.islandId] : null;
    if (mentorIsl?.mentorPortrait) {
      this._sandMentorIsland = mentorIsl;
      miniMentorBtn.classList.remove('hidden');
      const imgEl = this.rootEl.querySelector('#sandMentorImg');
      imgEl.src = mentorIsl.mentorPortrait;
      imgEl.alt = mentorIsl.mentorName;
      this.rootEl.querySelector('#sandMentorCardName').textContent =
        mentorIsl.mentorName;
    } else {
      this._sandMentorIsland = null;
      miniMentorBtn.classList.add('hidden');
    }

    if (this.activeTab === 'sand') {
      this._renderSelectedShoreLesson(false);
    }
  }

  _renderSelectedShoreLesson(animate) {
    const gs = this.callbacks.getGameState();
    const lessons = getLearnedSandLessonsList(gs);
    const les = lessons.find((l) => l.id === this.selectedLessonId) || lessons[0];
    if (!les) return;

    this.rootEl.querySelector('#sandStageMentor').textContent =
      `Mentor: ${les.mentor}`;
    this.rootEl.querySelector('#sandStageTitle').textContent = les.title;
    this.rootEl.querySelector('#sandStageNarration').textContent = les.narration;
    this.shoreSandCanvas.renderLesson(les, { animate });
    if (animate) {
      this._scrollSandStageIntoView();
    }
    if (animate && (les.voiceId || les.id)) {
      this.callbacks.onPlayVoice?.(les.voiceId || les.id, { restart: true });
    }
  }

  _scrollSandStageIntoView() {
    const contentEl = this.rootEl.querySelector('.hub-content');
    const stageCard = this.rootEl.querySelector('.sand-stage-card');
    if (!contentEl || !stageCard) return;
    requestAnimationFrame(() => {
      stageCard.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
    });
  }

  _refreshVigilPanel() {
    const gs = this.callbacks.getGameState();
    const curIsl = ISLANDS[gs?.currentIslandId] || ISLANDS.raiatea;

    const localConstLesson = getAvailableConstellationLessonForIsland(
      gs,
      curIsl.id
    );
    const unlearnedLocal = getAvailableUnlearnedLessonForIsland(gs, curIsl.id);

    if (unlearnedLocal) {
      this.rootEl.querySelector('#shoreVigilTitle').textContent =
        `${unlearnedLocal.elderName} Introduces ${unlearnedLocal.title}`;
      this.rootEl.querySelector('#shoreVigilDesc').textContent =
        `Join ${unlearnedLocal.elderName} at the Star-Stone Ring to learn ${unlearnedLocal.title} for night sailing.`;
    } else if (localConstLesson) {
      this.rootEl.querySelector('#shoreVigilTitle').textContent =
        `${localConstLesson.title} — Learned`;
      this.rootEl.querySelector('#shoreVigilDesc').textContent =
        `Review learned constellations, practice sightings, or replay ${localConstLesson.elderName}'s teaching.`;
    } else {
      this.rootEl.querySelector('#shoreVigilTitle').textContent =
        `${curIsl.name} Sky Vigil`;
      this.rootEl.querySelector('#shoreVigilDesc').textContent =
        `Watch tonight's stars wheel overhead and review the constellations you have learned.`;
    }

    // Populate learned sky-teachings progress summary
    const allLessons = Object.values(CONSTELLATION_LESSONS);
    let learnedCount = 0;
    const chipsHtml = [];
    for (const les of allLessons) {
      const learned = gs.hasLearnedConstellation(les.unlockKey);
      if (learned) {
        learnedCount += 1;
        chipsHtml.push(
          `<span class="vigil-learned-chip learned">✦ ${les.title}</span>`
        );
      }
    }
    this.rootEl.querySelector('#vigilLearnedCountPill').textContent =
      `${learnedCount} / ${TOTAL_SKY_TEACHINGS}`;
    this.rootEl.querySelector('#vigilLearnedChips').innerHTML =
      chipsHtml.length > 0
        ? chipsHtml.join('')
        : '<span class="empty-note">Complete your first Guided Sky Vigil ashore to reveal ancestral sky animals at sea.</span>';
  }

  _getAvailableRoutes() {
    const gs = this.callbacks.getGameState();
    return getAvailableRoutesFromCurrentIsland(gs);
  }
}
