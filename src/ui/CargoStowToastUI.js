/**
 * Non-blocking Quest / Cargo Item Stow Indicator (`CargoStowToastUI`).
 *
 * When the player receives a quest or trade item, displays a compact item card
 * anchored next to `#btnShoreCanoeModal` (to the right on desktop/tablet, or
 * directly below when the boat button sits at top-left on phone viewports),
 * flashes it 3 times, then slides it underneath the boat button so players
 * intuitively learn where stowed items live.
 */

import { CARGO_CATALOG } from '../core/campaignManager.js';

const POP_MS = 260;
const FLASH_MS = 1950; // 3 crisp 650ms golden flashes
const SLIDE_MS = 560;
const PULSE_LEAD_MS = 240;
const PULSE_DUR_MS = 620;
const DEFER_POLL_MS = 260;
const NEXT_ITEM_GAP_MS = 180;

export class CargoStowToastUI {
  constructor({ anchorBtnEl, onOpenCanoeModal = null, shouldDefer = null } = {}) {
    this.anchorBtnEl = anchorBtnEl || null;
    this.onOpenCanoeModal = onOpenCanoeModal;
    this.shouldDefer = shouldDefer;

    this._queue = [];
    this._active = false;
    this._cardEl = null;
    this._timers = [];
  }

  enqueue(itemIds) {
    if (!Array.isArray(itemIds) || itemIds.length === 0) return;
    for (const id of itemIds) {
      if (id && !this._queue.includes(id)) {
        this._queue.push(id);
      }
    }
    if (!this._active) {
      this._pump();
    }
  }

  clear() {
    this._queue.length = 0;
    this._clearTimers();
    this._removeCard();
    this.anchorBtnEl?.classList.remove('cargo-received-pulse');
    this._active = false;
  }

  _schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    this._timers.push(id);
    return id;
  }

  _clearTimers() {
    for (const id of this._timers) clearTimeout(id);
    this._timers.length = 0;
  }

  _removeCard() {
    if (this._cardEl) {
      this._cardEl.remove();
      this._cardEl = null;
    }
  }

  _isAnchorVisible() {
    const btn = this.anchorBtnEl;
    if (!btn || btn.classList.contains('hidden')) return false;
    const rect = btn.getBoundingClientRect();
    return rect.width > 4 && rect.height > 4;
  }

  _pump() {
    if (this._queue.length === 0) {
      this._active = false;
      return;
    }
    this._active = true;

    // Wait cleanly if a full-screen splash (e.g. crew recruit) is open or the boat button is hidden
    if (this.shouldDefer?.() || !this._isAnchorVisible()) {
      this._schedule(() => this._pump(), DEFER_POLL_MS);
      return;
    }

    const itemId = this._queue.shift();
    this._playItem(itemId);
  }

  _playItem(itemId) {
    this._clearTimers();
    this._removeCard();

    const btn = this.anchorBtnEl;
    if (!btn) {
      this._active = false;
      return;
    }

    const item = CARGO_CATALOG[itemId] || { name: itemId };
    const btnRect = btn.getBoundingClientRect();
    const isTopAnchored = btnRect.top < window.innerHeight * 0.42;

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `cargo-stow-card ${isTopAnchored ? 'anchor-below' : 'anchor-right'}`;
    card.setAttribute('aria-label', `${item.name} stowed in Vaka`);
    card.innerHTML = `
      <span class="cargo-stow-thumb-wrap">
        <img class="cargo-stow-thumb" src="./assets/cargo/${itemId}.jpg" alt="" />
      </span>
      <span class="cargo-stow-meta">
        <span class="cargo-stow-kicker">Stowed in Vaka</span>
        <span class="cargo-stow-name">${item.name}</span>
      </span>
    `;

    card.addEventListener('click', () => {
      this.clear();
      this.onOpenCanoeModal?.();
    });

    document.body.appendChild(card);
    this._cardEl = card;

    // Position relative to the live boat button rect (works on desktop bottom-left & phone top-left)
    const cardRect = card.getBoundingClientRect();
    const margin = 10;
    let startLeft;
    let startTop;

    if (isTopAnchored) {
      startLeft = Math.max(
        8,
        Math.min(btnRect.left, window.innerWidth - cardRect.width - 8)
      );
      startTop = btnRect.bottom + margin;
    } else {
      startLeft = btnRect.right + margin + 2;
      startTop = btnRect.top + (btnRect.height - cardRect.height) * 0.5;
      startTop = Math.max(
        8,
        Math.min(startTop, window.innerHeight - cardRect.height - 8)
      );
    }

    card.style.left = `${Math.round(startLeft)}px`;
    card.style.top = `${Math.round(startTop)}px`;

    // Exact translation vector from the card's center straight underneath the boat button's center
    const btnCx = btnRect.left + btnRect.width * 0.5;
    const btnCy = btnRect.top + btnRect.height * 0.5;
    const cardCx = startLeft + cardRect.width * 0.5;
    const cardCy = startTop + cardRect.height * 0.5;
    card.style.setProperty('--stow-dx', `${Math.round(btnCx - cardCx)}px`);
    card.style.setProperty('--stow-dy', `${Math.round(btnCy - cardCy)}px`);

    // Phase 1: Pop in
    requestAnimationFrame(() => {
      if (this._cardEl !== card) return;
      card.classList.add('phase-pop');
    });

    // Phase 2: Flash 3 times
    this._schedule(() => {
      if (this._cardEl !== card) return;
      card.classList.remove('phase-pop');
      card.classList.add('phase-flash');
    }, POP_MS);

    // Phase 3: Slide underneath the boat button
    this._schedule(() => {
      if (this._cardEl !== card) return;
      card.classList.remove('phase-flash');
      card.classList.add('phase-slide');
    }, POP_MS + FLASH_MS);

    // Pulse the boat button as the card tucks underneath it
    this._schedule(() => {
      if (!this.anchorBtnEl) return;
      this.anchorBtnEl.classList.remove('cargo-received-pulse');
      void this.anchorBtnEl.offsetWidth;
      this.anchorBtnEl.classList.add('cargo-received-pulse');
      this._schedule(() => {
        this.anchorBtnEl?.classList.remove('cargo-received-pulse');
      }, PULSE_DUR_MS);
    }, POP_MS + FLASH_MS + PULSE_LEAD_MS);

    // Clean up and advance queue
    this._schedule(() => {
      if (this._cardEl === card) {
        this._removeCard();
      }
      this._schedule(() => this._pump(), NEXT_ITEM_GAP_MS);
    }, POP_MS + FLASH_MS + SLIDE_MS + 40);
  }
}
