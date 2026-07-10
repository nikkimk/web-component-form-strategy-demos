/**
 * VENDORED — do not edit here.
 *
 * Transpiled (TypeScript → ESM JS, types stripped) from Adobe Spectrum Web Components
 * PR #6487:
 *   https://github.com/adobe/spectrum-web-components/pull/6487
 *
 * The source imports Lit `type`-only (ReactiveController / ReactiveElement), so this
 * build has no runtime Lit dependency; it runs against any host implementing
 * addController() + the reactive-controller lifecycle (Lit provides this).
 *
 * Copyright 2026 Adobe. All rights reserved. Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

function deepestSelectionItemContaining(event, items) {
  const set = new Set(items);
  for (const node of event.composedPath()) {
    if (node instanceof HTMLElement && set.has(node)) {
      return node;
    }
  }
  return null;
}
class SelectionController {
  host;
  options;
  selectedItems = /* @__PURE__ */ new Set();
  clickListenerAttached = false;
  keydownListenerAttached = false;
  handleClickCapture = (event) => {
    if (event.button !== 0) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    const hit = deepestSelectionItemContaining(event, this.getScopedRawItems());
    if (!hit || !this.isSelectableItem(hit)) {
      return;
    }
    this.applyClickOrKey(hit);
  };
  handleKeyDownCapture = (event) => {
    if (!this.options.keydownActivation) {
      return;
    }
    const key = event.key || event.code;
    if (key !== "Enter" && key !== " " && key !== "Space") {
      return;
    }
    if (event.repeat) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    const hit = deepestSelectionItemContaining(event, this.getScopedRawItems());
    if (!hit || !this.isSelectableItem(hit)) {
      return;
    }
    event.preventDefault();
    this.applyClickOrKey(hit);
  };
  constructor(host, options) {
    this.host = host;
    this.options = {
      getItems: options.getItems,
      selectItem: options.selectItem,
      deselectItem: options.deselectItem,
      mode: options.mode ?? "single",
      defaultToFirstSelectable: options.defaultToFirstSelectable ?? false,
      keydownActivation: options.keydownActivation ?? false,
      onSelectionChange: options.onSelectionChange,
      confirmSelectionChange: options.confirmSelectionChange,
      isDisabled: options.isDisabled,
      isSelectable: options.isSelectable
    };
    host.addController(this);
  }
  /** Returns the current selection, a snapshot of the internal cache ordered by insertion. */
  currentSelection() {
    return Array.from(this.selectedItems);
  }
  /** Returns the current selection. See {@link SelectionController.currentSelection}. */
  getSelectedItems() {
    return this.currentSelection();
  }
  /** Returns **`true`** when {@link item} is currently selected. */
  isSelected(item) {
    return this.selectedItems.has(item);
  }
  /** Returns the current selection mode. */
  getMode() {
    return this.options.mode;
  }
  /**
   * Merges option deltas, normalizes selection for a mode change, and calls {@link refresh}.
   *
   * When switching from **`multiple`** to a single-item mode with more than one item selected,
   * only the first selected item is retained.
   */
  setOptions(partial) {
    const prevMode = this.options.mode;
    this.options = {
      ...this.options,
      ...partial,
      mode: partial.mode ?? this.options.mode,
      defaultToFirstSelectable: typeof partial.defaultToFirstSelectable === "boolean" ? partial.defaultToFirstSelectable : this.options.defaultToFirstSelectable,
      keydownActivation: typeof partial.keydownActivation === "boolean" ? partial.keydownActivation : this.options.keydownActivation,
      getItems: partial.getItems ?? this.options.getItems,
      selectItem: partial.selectItem ?? this.options.selectItem,
      deselectItem: partial.deselectItem ?? this.options.deselectItem,
      onSelectionChange: partial.onSelectionChange ?? this.options.onSelectionChange,
      confirmSelectionChange: partial.confirmSelectionChange ?? this.options.confirmSelectionChange,
      isDisabled: partial.isDisabled ?? this.options.isDisabled,
      isSelectable: partial.isSelectable ?? this.options.isSelectable
    };
    const nextMode = this.options.mode;
    const wasSingle = prevMode === "single" || prevMode === "single-toggle";
    const isNowSingle = nextMode === "single" || nextMode === "single-toggle";
    if (!wasSingle && isNowSingle) {
      const current = this.currentSelection();
      if (current.length > 1) {
        const [first] = current;
        const toRemove = current.slice(1);
        const candidate = first ? [first] : [];
        this.applySelectionTransition(candidate, toRemove, { force: true });
      }
    }
    this.syncListeners();
    this.refresh();
  }
  /**
   * Asserts {@link item} as the selection in single / single-toggle modes, or adds it to the
   * set in multiple mode. Disabled or ineligible items are rejected (returns **`false`**).
   *
   * Passing **`null`** clears the selection; in **`single`** mode this normally returns
   * **`false`** and leaves the selection unchanged (interactively, a mandatory single-select
   * group can't be emptied by clicking). Pass **`{ silent: true }`** to clear it anyway — for
   * example when an external property is explicitly reset to represent "nothing selected,"
   * which a consumer may legitimately want to allow even in `single` mode.
   *
   * Pass **`{ silent: true }`** to commit this transition without invoking
   * **`confirmSelectionChange`** — used to resync internal state from an external property change
   * without raising a vetoable transition. **`onSelectionChange`** still runs (see its docs for
   * why).
   */
  setSelectedItem(item, options) {
    if (item === null) {
      if (this.options.mode === "single" && !options?.silent) {
        return false;
      }
      return this.clearAll(options);
    }
    if (!this.getScopedRawItems().includes(item) || !this.isSelectableItem(item)) {
      return false;
    }
    const current = this.currentSelection();
    if (this.options.mode === "multiple") {
      if (current.includes(item)) {
        return true;
      }
      const next = [...current, item];
      return this.applySelectionTransition(next, [], options);
    }
    const toRemove = current.filter((el) => el !== item);
    return this.applySelectionTransition([item], toRemove, options);
  }
  /**
   * Toggles {@link item}: selects it when not selected, deselects when selected (mode allowing).
   *
   * - **`single`**: selects {@link item} (deselects previous); clicking the active item has no
   *   effect (returns **`false`**).
   * - **`single-toggle`**: selects {@link item} when deselected, deselects when selected.
   * - **`multiple`**: always toggles.
   *
   * @returns **`false`** when the item is ineligible or when the mode disallows the operation.
   *
   * Pass **`{ silent: true }`** to commit without invoking **`confirmSelectionChange`**.
   * **`onSelectionChange`** still runs.
   */
  toggleItem(item, options) {
    if (!this.getScopedRawItems().includes(item) || !this.isSelectableItem(item)) {
      return false;
    }
    const current = this.currentSelection();
    const isSelected = current.includes(item);
    if (isSelected) {
      if (this.options.mode === "single") {
        return false;
      }
      const next = current.filter((el) => el !== item);
      return this.applySelectionTransition(next, [item], options);
    } else {
      if (this.options.mode === "multiple") {
        const next = [...current, item];
        return this.applySelectionTransition(next, [], options);
      }
      const toRemove = current.filter((el) => el !== item);
      return this.applySelectionTransition([item], toRemove, options);
    }
  }
  /**
   * Selects all eligible items. Only meaningful in **`multiple`** mode; returns **`false`** in
   * single-item modes (does not throw).
   *
   * Pass **`{ silent: true }`** to commit without invoking **`confirmSelectionChange`**.
   * **`onSelectionChange`** still runs.
   */
  selectAll(options) {
    if (this.options.mode !== "multiple") {
      return false;
    }
    const current = this.currentSelection();
    const eligible = this.getEligibleItems();
    const toAdd = eligible.filter((el) => !current.includes(el));
    if (toAdd.length === 0) {
      return true;
    }
    const next = [...current, ...toAdd];
    return this.applySelectionTransition(next, [], options);
  }
  /**
   * Deselects all items. Works in **`single-toggle`** and **`multiple`** modes. In **`single`**
   * mode, returns **`false`** and leaves the selection unchanged — unless **`{ silent: true }`**
   * is passed, which clears it anyway (see {@link SelectionController.setSelectedItem}).
   *
   * Pass **`{ silent: true }`** to commit without invoking **`confirmSelectionChange`**.
   * **`onSelectionChange`** still runs.
   */
  clearAll(options) {
    if (this.options.mode === "single" && !options?.silent) {
      return false;
    }
    const current = this.currentSelection();
    if (current.length === 0) {
      return true;
    }
    return this.applySelectionTransition([], current, options);
  }
  /**
   * Re-applies bookkeeping after structural changes: removes stale selections, collapses an
   * over-selected single-item mode down to one, and selects the first eligible item when
   * **`defaultToFirstSelectable`** is **`true`** and nothing is selected (single-item modes only).
   * When nothing is currently eligible, no default selection is forced.
   *
   * Pass **`{ silent: true }`** to commit these transitions without invoking
   * **`confirmSelectionChange`** — used to resync internal state from an external property change
   * without raising a vetoable transition. **`onSelectionChange`** still runs — this is how
   * `swc-tabs` mirrors a silently-applied `defaultToFirstSelectable` selection into its own
   * `selected` property.
   */
  refresh(options) {
    const silent = options?.silent ?? false;
    const scoped = this.getScopedRawItems();
    const current = this.currentSelection();
    const stale = current.filter(
      (el) => !el.isConnected || scoped.length > 0 && !scoped.includes(el)
    );
    if (stale.length > 0) {
      const next = current.filter((el) => !stale.includes(el));
      this.applySelectionTransition(next, stale, { silent, force: true });
    }
    const isSingle = this.options.mode === "single" || this.options.mode === "single-toggle";
    if (isSingle && this.options.defaultToFirstSelectable && // Recomputed rather than reusing `current`: the step above may have
    // just changed what's actually selected.
    this.currentSelection().length === 0) {
      const eligible = this.getEligibleItems();
      if (eligible.length > 0) {
        this.applySelectionTransition([eligible[0]], [], {
          silent,
          force: true
        });
      }
    }
  }
  hostConnected() {
    this.syncListeners();
    this.refresh({ silent: true });
  }
  hostDisconnected() {
    if (this.clickListenerAttached) {
      this.host.removeEventListener("click", this.handleClickCapture, true);
      this.clickListenerAttached = false;
    }
    if (this.keydownListenerAttached) {
      this.host.removeEventListener("keydown", this.handleKeyDownCapture, true);
      this.keydownListenerAttached = false;
    }
  }
  // ─────────────────────────
  //     PRIVATE
  // ─────────────────────────
  /** Applies the mode-appropriate selection logic for a pointer click or Enter/Space key. */
  applyClickOrKey(hit) {
    const mode = this.options.mode;
    const current = this.currentSelection();
    const isSelected = current.includes(hit);
    if (mode === "single") {
      if (isSelected) {
        return;
      }
      this.applySelectionTransition([hit], current);
    } else if (mode === "single-toggle") {
      if (isSelected) {
        this.applySelectionTransition([], [hit]);
      } else {
        this.applySelectionTransition([hit], current);
      }
    } else {
      if (isSelected) {
        const next = current.filter((el) => el !== hit);
        this.applySelectionTransition(next, [hit]);
      } else {
        const next = [...current, hit];
        this.applySelectionTransition(next, []);
      }
    }
  }
  /**
   * Applies the transition optimistically, then runs **`confirmSelectionChange`** (if any) and
   * reverts if it returns **`false`**.
   *
   * **This controller notifies only through callbacks — `onSelectionChange` and
   * `confirmSelectionChange` — never a DOM event.** A DOM event dispatched here would bubble
   * (composed) out of every host's shadow root whether or not the host's own consumers want it,
   * which is exactly the kind of internal-controller detail a component's public event surface
   * should not leak. A host that wants a public event dispatches its own from
   * `confirmSelectionChange` (see `swc-tabs`' `change`) or `onSelectionChange`, on its own terms.
   *
   * **Ordering matches native cancelable-event conventions, not a confirm-before-apply gate.**
   * Mutators, internal state, and the **`onSelectionChange`** mirror are all applied *before*
   * **`confirmSelectionChange`** runs, so a consumer's own cancelable event — typically dispatched
   * from inside **`confirmSelectionChange`** — sees the *new* state when read synchronously inside
   * its listener (e.g. a host's reflected selection property, or an item's own selected-ish
   * property). If **`confirmSelectionChange`** returns **`false`**, every one of those effects is
   * rolled back to **`priorItems`**, including a second **`onSelectionChange`** call so external
   * mirrors roll back too. Lit batches property updates into a microtask, so an
   * apply-then-synchronously-revert never paints the intermediate state.
   *
   * Because a revert restores **`priorItems`** exactly, **`selectItem`** / **`deselectItem`** (and
   * **`onSelectionChange`**) may run for a transition that a moment later turns out not to have
   * happened. Keep them idempotent and side-effect-light beyond reflecting state — safe for
   * something like setting an attribute, risky for something like an analytics call or a counter.
   *
   * **`silent`** and **`force`** both skip **`confirmSelectionChange`** — the only thing left for
   * either to skip, now that there is no DOM event. **`force`** (internal only — never exposed on
   * the public **`{ silent }`** options bag) exists for transitions that enforce this controller's
   * *own* invariants (removing a disconnected item, normalizing a mode switch, asserting
   * **`defaultToFirstSelectable`**, collapsing an over-selected single-item mode) rather than
   * representing a selection a consumer chose to make. Those must never be vetoable: reverting one
   * would leave the controller violating the very invariant it was enforcing (for example more
   * than one item selected while **`mode: 'single'`**, or a disconnected element still in the
   * selection set).
   */
  applySelectionTransition(next, removedItems, options) {
    const silent = options?.silent ?? false;
    const force = options?.force ?? false;
    const priorItems = this.currentSelection();
    const addedItems = next.filter((el) => !priorItems.includes(el));
    if (!silent && addedItems.length === 0 && removedItems.length === 0) {
      return true;
    }
    this.commit(next);
    this.options.onSelectionChange?.({
      selectedItems: next,
      addedItems,
      removedItems
    });
    if (!silent && !force && this.options.confirmSelectionChange) {
      const ok = this.options.confirmSelectionChange({
        candidateItems: next,
        priorItems
      });
      if (!ok) {
        this.commit(priorItems);
        this.options.onSelectionChange?.({
          selectedItems: priorItems,
          addedItems: removedItems,
          removedItems: addedItems
        });
        return false;
      }
    }
    return true;
  }
  /** Applies mutators for {@link next} and updates the cached selection to match. */
  commit(next) {
    this.applyMutators(next);
    this.selectedItems = new Set(next);
  }
  /**
   * Walks every scoped raw item and calls **`selectItem`** / **`deselectItem`** to align DOM
   * with **`next`**.
   */
  applyMutators(next) {
    const nextSet = new Set(next);
    for (const item of this.getScopedRawItems()) {
      if (nextSet.has(item)) {
        this.options.selectItem(item);
      } else {
        this.options.deselectItem(item);
      }
    }
  }
  /** Attaches or removes the capture-phase **`click`** / **`keydown`** listeners. */
  syncListeners() {
    if (!this.host.isConnected) {
      return;
    }
    if (!this.clickListenerAttached) {
      this.host.addEventListener("click", this.handleClickCapture, true);
      this.clickListenerAttached = true;
    }
    const wantKeydown = this.options.keydownActivation;
    if (wantKeydown && !this.keydownListenerAttached) {
      this.host.addEventListener("keydown", this.handleKeyDownCapture, true);
      this.keydownListenerAttached = true;
    } else if (!wantKeydown && this.keydownListenerAttached) {
      this.host.removeEventListener("keydown", this.handleKeyDownCapture, true);
      this.keydownListenerAttached = false;
    }
  }
  isNodeWithinHostScope(node) {
    if (!node) {
      return false;
    }
    const rootHost = this.host;
    let current = node;
    while (current) {
      if (current === rootHost) {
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
  getScopedRawItems() {
    return this.options.getItems().filter((el) => this.isNodeWithinHostScope(el));
  }
  isDisabledParticipant(participant) {
    if (this.options.isDisabled) {
      return this.options.isDisabled(participant);
    }
    if ("disabled" in participant) {
      if (participant.disabled) {
        return true;
      }
    }
    return participant.getAttribute("aria-disabled") === "true";
  }
  /**
   * Cheapest signals first, so the overwhelmingly common way SWC components exclude an item
   * (disabled, `hidden`, `inert`) never reaches the last check. `checkVisibility` is a native,
   * engine-optimized replacement for a hand-rolled `getComputedStyle` read, but it can still
   * force layout — worth reaching only when every cheaper property/attribute read has already
   * passed. `isSelectable` lets a consumer that can guarantee its items are never CSS-hidden (a
   * large or virtualized list) skip `checkVisibility` entirely.
   */
  isSelectableItem(participant) {
    if (this.options.isSelectable) {
      return this.options.isSelectable(participant);
    }
    if (!participant.isConnected) {
      return false;
    }
    if (participant.hidden || this.isDisabledParticipant(participant)) {
      return false;
    }
    if (participant.hasAttribute("inert") || participant.closest("[inert]")) {
      return false;
    }
    return participant.checkVisibility({ checkVisibilityCSS: true });
  }
  getEligibleItems() {
    return this.getScopedRawItems().filter((el) => this.isSelectableItem(el));
  }
}
export {
  SelectionController,
  deepestSelectionItemContaining
};
