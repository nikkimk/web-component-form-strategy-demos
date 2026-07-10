/**
 * VENDORED — do not edit here.
 *
 * Transpiled (TypeScript → ESM JS, types stripped) from Adobe Spectrum Web Components
 * PR #6494:
 *   https://github.com/adobe/spectrum-web-components/pull/6494
 *
 * The source imports Lit `type`-only (ReactiveController / ReactiveElement), so this
 * build has no runtime Lit dependency; it runs against any host implementing
 * addController() + the reactive-controller lifecycle (Lit provides this).
 *
 * Copyright 2026 Adobe. All rights reserved. Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

const DEFAULT_OPTIONS = {
  wrap: false,
  memory: true,
  skipDisabled: false
};
const GRID_ROW_TOLERANCE_PX = 6;
const focusgroupNavigationActiveChange = "swc-focusgroup-navigation-active-change";
class FocusgroupNavigationController {
  /**
   * Lit reactive host this controller is attached to.
   */
  host;
  /**
   * Effective options (defaults merged with the latest `setOptions` / constructor values).
   */
  options;
  /**
   * Capture-phase `keydown` listener reference for removal on disconnect.
   */
  boundKeydown = this.handleKeydown.bind(this);
  /**
   * Capture-phase `focusin` listener reference for removal on disconnect.
   */
  boundFocusin = this.handleFocusin.bind(this);
  /**
   * Capture-phase `focusout` listener reference for removal on disconnect.
   */
  boundFocusout = this.handleFocusout.bind(this);
  /**
   * Cached item for {@link FocusgroupNavigationOptions.memory} when the user moves focus
   * inside or out of the composite. Cleared when that node is no longer returned by
   * `getItems` or when the group becomes empty.
   */
  lastFocused = null;
  /**
   * Tracks the previously dispatched active item so that
   * {@link applyRovingTabindex} only fires the active-change event and
   * {@link FocusgroupNavigationOptions.onActiveItemChange} callback when the
   * active item actually changes.
   */
  previousActive = null;
  /**
   * Guard flag set during keyboard navigation so that the `focusin` triggered
   * by `item.focus()` does not redundantly call {@link applyRovingTabindex}.
   */
  isNavigating = false;
  /**
   * Cached result of {@link getEligibleItems}, populated on first access within
   * a refresh cycle and cleared at the start of each entry point
   * ({@link refresh}, {@link handleFocusin}, {@link handleKeydown}).
   */
  cachedEligibleItems = null;
  /**
   * Cached result of {@link buildRows}, populated on first access within a
   * keydown cycle and cleared alongside {@link cachedEligibleItems}.
   */
  cachedRows = null;
  // ─────────────────────────
  //     PUBLIC API
  // ─────────────────────────
  /**
   * Registers this instance on `host` via `addController` and merges `options` with defaults.
   *
   * @param host - Reactive element that owns the composite (arrow keys and tab order apply within its subtree).
   * @param options - `getItems`, `direction`, and optional behavior flags.
   */
  constructor(host, options) {
    this.host = host;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    host.addController(this);
  }
  /**
   * Merges `partial` into the current options and reapplies roving `tabindex` to the item set.
   *
   * @param partial - Fields to override; omitted keys keep their previous values.
   */
  setOptions(partial) {
    this.options = { ...this.options, ...partial };
    this.refresh();
  }
  /**
   * Returns the eligible managed item that currently participates in the sequential focus order
   * (`tabindex="0"`), or null if no eligible item has tab index zero.
   *
   * @returns The active roving item, or null.
   */
  getActiveItem() {
    for (const el of this.getEligibleItems()) {
      if (el.tabIndex === 0) {
        return el;
      }
    }
    return null;
  }
  /**
   * Re-queries `getItems()`, recomputes eligibility, and syncs roving `tabindex`.
   *
   * Call after the item list or item eligibility changes (for example after Lit
   * `updated()` or slot changes). When {@link FocusgroupNavigationOptions.memory} is true,
   * prefers the stored last-focused item if it is still eligible; otherwise keeps the
   * current active item or falls back to the first eligible item.
   */
  refresh() {
    this.cachedEligibleItems = null;
    this.cachedRows = null;
    const items = this.getEligibleItems();
    if (items.length === 0) {
      for (const el of this.getRawItems()) {
        el.tabIndex = -1;
      }
      this.lastFocused = null;
      if (this.previousActive !== null) {
        this.previousActive = null;
        this.dispatchActiveChange(null, "refresh");
        this.options.onActiveItemChange?.(null);
      }
      return;
    }
    const preferred = (this.options.memory && this.lastFocused && items.includes(this.lastFocused) ? this.lastFocused : null) ?? this.getActiveItem() ?? items[0];
    this.applyRovingTabindex(preferred, "refresh");
  }
  /**
   * Sets roving `tabindex` so `item` is the active tab stop (`tabindex="0"`) and others in the
   * group are `-1`. Does **not** call `focus()`. When {@link FocusgroupNavigationOptions.memory}
   * is true, updates the stored last-focused item so Tab re-entry can target this item.
   *
   * @param item - Item to mark active; must be returned by `getItems` and pass eligibility checks.
   * @returns False if `item` is not in the current eligible item list.
   */
  setActiveItem(item) {
    const items = this.getEligibleItems();
    if (!items.includes(item)) {
      return false;
    }
    this.applyRovingTabindex(item, "programmatic");
    if (this.options.memory) {
      this.lastFocused = item;
    }
    return true;
  }
  /**
   * Updates roving `tabindex` so the first **eligible** item (same set as arrow navigation)
   * whose typeahead label starts with `prefix` becomes the active tab stop (`tabindex="0"`).
   * Matching is **case-insensitive**. The label is the first non-empty of: trimmed
   * **`aria-label`**, trimmed text from **`aria-labelledby`** references (in order, space-joined),
   * or trimmed **`textContent`**. Search order matches arrow-key traversal.
   *
   * Does **not** call `focus()`. After this returns `true`, call `focus()` on
   * {@link FocusgroupNavigationController.getActiveItem} (for example `getActiveItem()?.focus()`),
   * often from a **microtask** when the caller runs from a pointer handler so focus is not
   * overwritten by the clicked control.
   *
   * Typical use: menu typeahead; wire `keydown` or `input` at the host and debounce as needed.
   *
   * @param prefix - String to match as a leading substring after `trim`; whitespace-only yields
   *   no match and returns `false`.
   * @returns True if a matching item was found and roving tabindex was applied.
   */
  focusFirstItemByTextPrefix(prefix) {
    const trimmed = prefix.trim();
    if (trimmed === "") {
      return false;
    }
    const needle = trimmed.toLowerCase();
    const items = this.getEligibleItems();
    const match = items.find((el) => {
      const label = this.getItemTypeaheadLabel(el).toLowerCase();
      return label.startsWith(needle);
    });
    if (!match) {
      return false;
    }
    this.applyRovingTabindex(match, "programmatic");
    return true;
  }
  /**
   * Lit `ReactiveController` hook: registers capture-phase listeners on `host` and runs
   * an initial {@link refresh}.
   */
  hostConnected() {
    this.previousActive = null;
    this.cachedEligibleItems = null;
    this.cachedRows = null;
    this.host.addEventListener("keydown", this.boundKeydown, true);
    this.host.addEventListener("focusin", this.boundFocusin, true);
    this.host.addEventListener("focusout", this.boundFocusout, true);
    this.refresh();
  }
  /**
   * Lit `ReactiveController` hook: removes listeners registered in {@link hostConnected}.
   */
  hostDisconnected() {
    this.host.removeEventListener("keydown", this.boundKeydown, true);
    this.host.removeEventListener("focusin", this.boundFocusin, true);
    this.host.removeEventListener("focusout", this.boundFocusout, true);
  }
  // ─────────────────────────
  //     IMPLEMENTATION
  // ─────────────────────────
  //
  // Which parts may become redundant under native `focusgroup` is summarized in the
  // “Native `focusgroup` (future)” comment block directly above the class declaration.
  /**
   * Resolves writing direction from the computed style of the host element.
   *
   * Uses `getComputedStyle` rather than walking `dir` attributes so that
   * CSS-inherited direction (the 2nd-gen default) is correctly detected.
   *
   * @returns True when horizontal arrow directions should follow RTL semantics.
   */
  isRtl() {
    return getComputedStyle(this.host).direction === "rtl";
  }
  /**
   * Whether `node` is the host or reachable from it by walking `parentNode` and
   * `ShadowRoot.host` (so shadow descendants count, including nested shadow roots).
   *
   * `Element.contains()` is not used because it returns false for nodes inside the
   * host's shadow tree, which would drop every item for typical Lit components.
   *
   * @param node - Node to test (may be null).
   * @returns True if `node` is in the host's shadow-inclusive subtree.
   */
  isNodeWithinHostScope(node) {
    if (!node) {
      return false;
    }
    const host = this.host;
    let current = node;
    while (current) {
      if (current === host) {
        return true;
      }
      const parent = current.parentNode;
      if (parent) {
        current = parent;
      } else if (current instanceof ShadowRoot) {
        current = current.host;
      } else {
        return false;
      }
    }
    return false;
  }
  /**
   * Items returned by `getItems` that lie within `host` (shadow-inclusive tree).
   *
   * @returns Candidates before eligibility filtering.
   */
  getRawItems() {
    return this.options.getItems().filter((el) => this.isNodeWithinHostScope(el));
  }
  /**
   * {@link getRawItems} filtered by {@link isNavigableItem}.
   *
   * @returns Items that participate in roving tabindex and arrow navigation.
   */
  getEligibleItems() {
    if (this.cachedEligibleItems) {
      return this.cachedEligibleItems;
    }
    this.cachedEligibleItems = this.getRawItems().filter(
      (el) => this.isNavigableItem(el)
    );
    return this.cachedEligibleItems;
  }
  /**
   * {@link buildRows} with per-cycle caching, cleared alongside
   * {@link cachedEligibleItems}.
   *
   * @param items - Eligible items to lay out as a grid.
   * @returns Cached row-major array of rows.
   */
  getRows(items) {
    if (this.cachedRows) {
      return this.cachedRows;
    }
    this.cachedRows = this.buildRows(items);
    return this.cachedRows;
  }
  /**
   * Whether `el` may participate in the focus group (connected, visible, not inert,
   * and not skipped when {@link FocusgroupNavigationOptions.skipDisabled} is true).
   *
   * @param el - Candidate from `getItems`.
   * @returns True if the element counts as navigable for this controller.
   */
  isNavigableItem(el) {
    if (!el.isConnected) {
      return false;
    }
    if (el.hasAttribute("inert") || el.closest("[inert]")) {
      return false;
    }
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") {
      return false;
    }
    if (this.options.skipDisabled && this.isDisabledForSkip(el)) {
      return false;
    }
    return true;
  }
  /**
   * Whether `el` should be treated as disabled for {@link FocusgroupNavigationOptions.skipDisabled}.
   *
   * @param el - Element to test.
   * @returns True if the native `disabled` property is true or `aria-disabled` is `"true"`.
   */
  isDisabledForSkip(el) {
    if ("disabled" in el && el.disabled) {
      return true;
    }
    return el.getAttribute("aria-disabled") === "true";
  }
  /**
   * String used for {@link focusFirstItemByTextPrefix}: prefers **`aria-label`**, then text from
   * **`aria-labelledby`** (IDs resolved in the shadow root or document), else **`textContent`**.
   * All branches are trimmed; empty strings fall through to the next source.
   */
  getItemTypeaheadLabel(el) {
    const fromAria = el.getAttribute("aria-label")?.trim();
    if (fromAria) {
      return fromAria;
    }
    const labelledBy = el.getAttribute("aria-labelledby")?.trim();
    if (labelledBy) {
      const root = el.getRootNode();
      const chunks = [];
      for (const id of labelledBy.split(/\s+/)) {
        if (!id) {
          continue;
        }
        const ref = root instanceof ShadowRoot ? root.getElementById(id) ?? el.ownerDocument.getElementById(id) : el.ownerDocument.getElementById(id);
        const t = ref?.textContent?.trim();
        if (t) {
          chunks.push(t);
        }
      }
      const joined = chunks.join(" ").trim();
      if (joined) {
        return joined;
      }
    }
    return el.textContent?.trim() ?? "";
  }
  /**
   * Whether `el` is natively disabled and therefore unable to receive focus
   * regardless of its `tabindex` value.
   */
  isNativelyDisabled(el) {
    return "disabled" in el && el.disabled === true;
  }
  /**
   * Sets `tabindex="-1"` on ineligible raw items, then assigns `tabindex="0"` to
   * `active` (or the first eligible item if `active` is not eligible) and `-1` to the rest.
   *
   * When `skipDisabled` is false, natively disabled items remain in the eligible list
   * for arrow navigation but are never chosen as the roving tab stop because they
   * cannot receive focus. The tab stop falls through to the nearest non-disabled item.
   *
   * Dispatches the active-change event and {@link FocusgroupNavigationOptions.onActiveItemChange}.
   *
   * @param active - Preferred item to mark as the single tab stop when eligible.
   * @param source - Why the active item is changing; included in the dispatched event detail.
   */
  applyRovingTabindex(active, source) {
    const items = this.getEligibleItems();
    const eligibleSet = new Set(items);
    for (const el of this.getRawItems()) {
      if (!eligibleSet.has(el)) {
        el.tabIndex = -1;
      }
    }
    if (items.length === 0) {
      return;
    }
    let safeActive = eligibleSet.has(active) ? active : items[0];
    if (this.isNativelyDisabled(safeActive)) {
      safeActive = items.find((el) => !this.isNativelyDisabled(el)) ?? safeActive;
    }
    for (const el of items) {
      if (el === safeActive) {
        el.tabIndex = 0;
      } else {
        el.tabIndex = -1;
      }
    }
    if (safeActive !== this.previousActive) {
      this.previousActive = safeActive;
      this.dispatchActiveChange(safeActive, source);
      this.options.onActiveItemChange?.(safeActive);
    }
  }
  /**
   * Dispatches {@link focusgroupNavigationActiveChange} on the reactive host with the given detail.
   *
   * @param activeElement - New active item, or null when clearing selection.
   * @param source - Why the active item changed.
   */
  dispatchActiveChange(activeElement, source) {
    this.host.dispatchEvent(
      new CustomEvent(
        focusgroupNavigationActiveChange,
        {
          bubbles: true,
          composed: true,
          detail: { activeElement, source }
        }
      )
    );
  }
  /**
   * Resolves the managed item that actually received focus inside the shadow tree.
   *
   * Same retargeting problem as {@link resolveManagedKeydownTarget}: listeners on
   * the shadow host see `event.target` retargeted to the host when focus lands on a
   * descendant inside the shadow root. Walk `composedPath()` and fall back to
   * `shadowRoot.activeElement` to find the real focused managed item.
   *
   * @param event - Focus event dispatched while focus moves into the composite.
   * @param items - Current eligible items from {@link getEligibleItems}.
   * @returns The managed element that received focus, or null.
   */
  resolveManagedFocusTarget(event, items) {
    if (items.length === 0) {
      return null;
    }
    const set = new Set(items);
    for (const node of event.composedPath()) {
      if (!(node instanceof HTMLElement)) {
        continue;
      }
      if (set.has(node)) {
        return node;
      }
      if (node === this.host) {
        break;
      }
    }
    const root = this.host.shadowRoot;
    const active = root?.activeElement;
    if (active instanceof HTMLElement && set.has(active)) {
      return active;
    }
    return null;
  }
  /**
   * Capture-phase `focusin` handler: syncs roving `tabindex` when focus moves to a managed item
   * (for example via pointer), and updates memory when enabled.
   *
   * @param event - Focus event whose target may be a group item.
   */
  handleFocusin(event) {
    if (this.isNavigating) {
      return;
    }
    this.cachedEligibleItems = null;
    this.cachedRows = null;
    const items = this.getEligibleItems();
    const target = this.resolveManagedFocusTarget(event, items);
    if (!target) {
      return;
    }
    this.applyRovingTabindex(target, "focus");
    if (this.options.memory) {
      this.lastFocused = target;
    }
  }
  /**
   * Capture-phase `focusout` handler: when focus leaves the host subtree, stores the
   * previous target for {@link FocusgroupNavigationOptions.memory}.
   *
   * @param event - Focus event; `relatedTarget` stays inside the host when moving between items.
   */
  handleFocusout(event) {
    const next = event.relatedTarget;
    if (next instanceof Node && this.isNodeWithinHostScope(next)) {
      return;
    }
    const target = event.target;
    if (this.options.memory && target instanceof HTMLElement && this.getRawItems().includes(target)) {
      this.lastFocused = target;
    }
    if (!this.options.memory) {
      this.cachedEligibleItems = null;
      this.cachedRows = null;
      const items = this.getEligibleItems();
      if (items.length > 0) {
        this.applyRovingTabindex(items[0], "focus");
      }
    }
  }
  /**
   * Resolves which managed item should receive arrow, Home, End, or grid Ctrl+Home / Ctrl+End
   * handling for this key event.
   *
   * Listeners on the shadow **host** often see a **retargeted** {@link KeyboardEvent.target}
   * (the host) while focus is on a descendant inside the shadow tree, so matching
   * `event.target` against `getItems()` fails. {@link Event.composedPath} still includes the
   * focused node; we also fall back to {@link ShadowRoot.activeElement} when needed.
   *
   * @param event - Keyboard event dispatched while focus is in this composite.
   * @param items - Current eligible items from {@link getEligibleItems}.
   * @returns The managed element to treat as keydown target, or null.
   */
  resolveManagedKeydownTarget(event, items) {
    if (items.length === 0) {
      return null;
    }
    const set = new Set(items);
    for (const node of event.composedPath()) {
      if (!(node instanceof HTMLElement)) {
        continue;
      }
      if (set.has(node)) {
        return node;
      }
      if (node === this.host) {
        break;
      }
    }
    const root = this.host.shadowRoot;
    const active = root?.activeElement;
    if (active instanceof HTMLElement && set.has(active)) {
      return active;
    }
    return null;
  }
  /**
   * Capture-phase `keydown` handler: arrow keys and Home/End move focus among eligible items
   * when the event target is managed; calls `preventDefault` when handling navigation.
   *
   * When {@link FocusgroupDirection | `direction`} is **`both`**, **ArrowLeft** / **ArrowRight**
   * and **ArrowUp** / **ArrowDown** all participate (see {@link navigateBothAxes}).
   *
   * When {@link FocusgroupDirection | `direction`} is **`grid`**, **Ctrl+Home** focuses the
   * first cell in the first row and **Ctrl+End** focuses the last cell in the last row (from
   * {@link buildRows}); other modifier combinations are ignored except plain Home/End.
   *
   * When {@link FocusgroupNavigationOptions.pageStep} is a non-zero finite number, **Page Up**
   * and **Page Down** are handled before arrow keys (see {@link navigatePage}).
   *
   * @param event - Keyboard event from the focused element inside the host.
   */
  handleKeydown(event) {
    if (event.defaultPrevented || event.altKey) {
      return;
    }
    this.cachedEligibleItems = null;
    this.cachedRows = null;
    const items = this.getEligibleItems();
    const target = this.resolveManagedKeydownTarget(event, items);
    if (!target) {
      return;
    }
    const isGrid = this.options.direction === "grid";
    const rows = isGrid ? this.getRows(items) : null;
    if (isGrid && event.ctrlKey && !event.metaKey && (event.key === "Home" || event.key === "End")) {
      if (rows.length > 0) {
        const firstRow = rows[0];
        const lastRow = rows[rows.length - 1];
        const boundary = event.key === "Home" ? firstRow?.[0] ?? null : lastRow?.[lastRow.length - 1] ?? null;
        if (boundary && boundary !== target) {
          event.preventDefault();
          this.moveKeyNavigationFocusTo(boundary);
        }
      }
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      return;
    }
    const pageMagnitude = this.getEffectivePageMagnitude();
    if (pageMagnitude !== null && (event.key === "PageUp" || event.key === "PageDown")) {
      const pageNext = this.navigatePage(
        items,
        target,
        event.key === "PageDown" ? pageMagnitude : -pageMagnitude,
        rows
      );
      if (pageNext && pageNext !== target) {
        event.preventDefault();
        this.moveKeyNavigationFocusTo(pageNext);
      }
      return;
    }
    const rtl = this.isRtl();
    let next = null;
    switch (this.options.direction) {
      case "horizontal":
        next = this.navigateLinear(items, target, event.key, "horizontal", rtl);
        break;
      case "vertical":
        next = this.navigateLinear(items, target, event.key, "vertical", rtl);
        break;
      case "both":
        next = this.navigateBothAxes(items, target, event.key, rtl);
        break;
      case "grid":
        next = this.navigateGrid(target, event.key, rtl, rows);
        break;
      default:
        break;
    }
    if (next && next !== target) {
      event.preventDefault();
      this.moveKeyNavigationFocusTo(next);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      if (isGrid) {
        const pos = this.findGridIndex(rows, target);
        if (!pos) {
          return;
        }
        const currentRow = rows[pos.row];
        if (!currentRow?.length) {
          return;
        }
        const boundary = event.key === "Home" ? currentRow[0] : currentRow[currentRow.length - 1];
        if (boundary && boundary !== target) {
          event.preventDefault();
          this.moveKeyNavigationFocusTo(boundary);
        }
      } else {
        if (items.length === 0) {
          return;
        }
        const boundary = event.key === "Home" ? items[0] : items[items.length - 1];
        if (boundary && boundary !== target) {
          event.preventDefault();
          this.moveKeyNavigationFocusTo(boundary);
        }
      }
    }
  }
  /**
   * Applies roving tabindex to `item` and moves DOM focus; used for keyboard navigation only.
   */
  moveKeyNavigationFocusTo(item) {
    this.isNavigating = true;
    try {
      const items = this.getEligibleItems();
      if (items.includes(item)) {
        this.applyRovingTabindex(item, "keyboard");
        if (this.options.memory) {
          this.lastFocused = item;
        }
        item.focus();
      }
    } finally {
      this.isNavigating = false;
    }
  }
  /**
   * Positive step count for {@link FocusgroupNavigationOptions.pageStep}, or null when page keys
   * are disabled.
   */
  getEffectivePageMagnitude() {
    const raw = this.options.pageStep;
    if (raw === void 0) {
      return null;
    }
    const n = Math.trunc(Number(raw));
    if (!Number.isFinite(n) || n === 0) {
      return null;
    }
    return Math.abs(n);
  }
  /**
   * Target for **Page Up** / **Page Down** when {@link getEffectivePageMagnitude} is set.
   *
   * @param items - Eligible items.
   * @param current - Focused item.
   * @param signedDelta - `+magnitude` for Page Down or `-magnitude` for Page Up (items for
   *   linear modes, rows for `grid`).
   */
  navigatePage(items, current, signedDelta, rows) {
    if (this.options.direction === "grid") {
      return this.navigatePageGridRows(current, signedDelta, rows);
    }
    return this.navigatePageLinearItems(items, current, signedDelta);
  }
  /**
   * Page Up/Down along `getItems()` order (used for `horizontal`, `vertical`, and `both`).
   */
  navigatePageLinearItems(items, current, deltaIdx) {
    const idx = items.indexOf(current);
    if (idx < 0 || items.length === 0) {
      return null;
    }
    let nextIdx = idx + deltaIdx;
    if (this.options.wrap) {
      const len = items.length;
      nextIdx = (nextIdx % len + len) % len;
    } else {
      nextIdx = Math.max(0, Math.min(items.length - 1, nextIdx));
    }
    return items[nextIdx] ?? null;
  }
  /**
   * Page Up/Down by whole rows in `grid` mode (column clamped per {@link navigateGrid}).
   */
  navigatePageGridRows(current, rowDelta, grid) {
    if (grid.length === 0) {
      return null;
    }
    const pos = this.findGridIndex(grid, current);
    if (!pos) {
      return null;
    }
    const { row, col } = pos;
    let nextRow = row + rowDelta;
    if (this.options.wrap) {
      const n = grid.length;
      nextRow = (nextRow % n + n) % n;
    } else {
      nextRow = Math.max(0, Math.min(grid.length - 1, nextRow));
    }
    const targetRow = grid[nextRow];
    if (!targetRow?.length) {
      return null;
    }
    const clampedCol = Math.min(col, targetRow.length - 1);
    return targetRow[clampedCol] ?? null;
  }
  /**
   * Computes the next focus target for linear {@link FocusgroupDirection} modes.
   *
   * @param items - Eligible items in traversal order.
   * @param current - Currently focused item.
   * @param key - `KeyboardEvent.key` value.
   * @param mode - `horizontal` (inline axis) or `vertical` (block axis).
   * @param rtl - When true, horizontal Left/Right swap forward/backward.
   * @returns Next item, or null if the key is not a navigation key or movement is blocked.
   */
  navigateLinear(items, current, key, mode, rtl) {
    const idx = items.indexOf(current);
    if (idx < 0) {
      return null;
    }
    let delta = 0;
    if (mode === "horizontal") {
      if (key === "ArrowLeft") {
        delta = rtl ? 1 : -1;
      } else if (key === "ArrowRight") {
        delta = rtl ? -1 : 1;
      }
    } else {
      if (key === "ArrowUp") {
        delta = -1;
      } else if (key === "ArrowDown") {
        delta = 1;
      }
    }
    if (delta === 0) {
      return null;
    }
    let nextIdx = idx + delta;
    if (this.options.wrap) {
      nextIdx = (nextIdx + items.length) % items.length;
    } else if (nextIdx < 0 || nextIdx >= items.length) {
      return null;
    }
    return items[nextIdx] ?? null;
  }
  /**
   * Computes the next focus target when {@link FocusgroupDirection | `direction`} is **`both`**:
   * inline arrows use the same deltas as {@link navigateLinear} `horizontal` mode; **ArrowUp** /
   * **ArrowDown** step backward / forward in `getItems()` order (not flipped by `dir`).
   *
   * @param items - Eligible items in traversal order.
   * @param current - Currently focused item.
   * @param key - `KeyboardEvent.key` value.
   * @param rtl - When true, horizontal Left/Right swap forward/backward.
   * @returns Next item, or null if the key is not handled or movement is blocked.
   */
  navigateBothAxes(items, current, key, rtl) {
    const idx = items.indexOf(current);
    if (idx < 0) {
      return null;
    }
    let delta = 0;
    if (key === "ArrowLeft") {
      delta = rtl ? 1 : -1;
    } else if (key === "ArrowRight") {
      delta = rtl ? -1 : 1;
    } else if (key === "ArrowUp") {
      delta = -1;
    } else if (key === "ArrowDown") {
      delta = 1;
    }
    if (delta === 0) {
      return null;
    }
    let nextIdx = idx + delta;
    if (this.options.wrap) {
      nextIdx = (nextIdx + items.length) % items.length;
    } else if (nextIdx < 0 || nextIdx >= items.length) {
      return null;
    }
    return items[nextIdx] ?? null;
  }
  /**
   * Computes the next focus target for `grid` {@link FocusgroupDirection} mode using
   * row clustering and column indices.
   *
   * @param current - Currently focused item.
   * @param key - `KeyboardEvent.key` value.
   * @param rtl - When true, horizontal Left/Right swap column direction within a row.
   * @param grid - Pre-built row grid from {@link buildRows}.
   * @returns Next cell item, or null if the key is not handled or movement is blocked.
   */
  navigateGrid(current, key, rtl, grid) {
    const pos = this.findGridIndex(grid, current);
    if (!pos) {
      return null;
    }
    const { row, col } = pos;
    const rowItems = grid[row] ?? [];
    let nextRow = row;
    let nextCol = col;
    switch (key) {
      case "ArrowLeft":
        nextCol = rtl ? col + 1 : col - 1;
        break;
      case "ArrowRight":
        nextCol = rtl ? col - 1 : col + 1;
        break;
      case "ArrowUp":
        nextRow = row - 1;
        break;
      case "ArrowDown":
        nextRow = row + 1;
        break;
      default:
        return null;
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      if (nextCol >= 0 && nextCol < rowItems.length) {
        return rowItems[nextCol] ?? null;
      }
      if (this.options.wrap && rowItems.length > 0) {
        const wrappedCol = (nextCol + rowItems.length) % rowItems.length;
        return rowItems[wrappedCol] ?? null;
      }
      return null;
    }
    if (nextRow < 0 || nextRow >= grid.length) {
      if (this.options.wrap && grid.length > 0) {
        nextRow = (nextRow + grid.length) % grid.length;
      } else {
        return null;
      }
    }
    const targetRow = grid[nextRow];
    if (!targetRow?.length) {
      return null;
    }
    const clampedCol = Math.min(col, targetRow.length - 1);
    return targetRow[clampedCol] ?? null;
  }
  /**
   * Groups `items` into rows by similar `getBoundingClientRect().top`, then sorts each row by `left`.
   *
   * @param items - Eligible elements to lay out as a grid.
   * @returns Row-major array of rows; each row is left-to-right.
   */
  buildRows(items) {
    const rows = [];
    for (const el of items) {
      const top = el.getBoundingClientRect().top;
      let row = rows.find(
        (r) => Math.abs(r.top - top) <= GRID_ROW_TOLERANCE_PX
      );
      if (!row) {
        row = { top, elements: [] };
        rows.push(row);
      }
      row.elements.push(el);
    }
    rows.sort((a, b) => a.top - b.top);
    return rows.map(
      (r) => r.elements.sort(
        (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left
      )
    );
  }
  /**
   * Locates `el` in a row-major grid built by {@link buildRows}.
   *
   * @param grid - Rows of elements.
   * @param el - Element to find.
   * @returns Row and column indices, or null if absent.
   */
  findGridIndex(grid, el) {
    for (let r = 0; r < grid.length; r++) {
      const c = grid[r].indexOf(el);
      if (c !== -1) {
        return { row: r, col: c };
      }
    }
    return null;
  }
}
export {
  FocusgroupNavigationController,
  focusgroupNavigationActiveChange
};
