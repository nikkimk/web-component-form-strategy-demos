/**
 * VENDORED — do not edit here.
 *
 * Transpiled (TypeScript → ESM JS, types stripped) from Adobe Spectrum Web Components,
 * merged to main:
 *   https://github.com/adobe/spectrum-web-components/tree/main/2nd-gen/packages/core/controllers/live-selection-controller
 *
 * The source imports Lit `type`-only (ReactiveController / ReactiveElement), so this
 * build has no runtime Lit dependency; it runs against any host implementing
 * addController() + the reactive-controller lifecycle (Lit provides this).
 *
 * Unlike SelectionController (cache-authoritative — see selection-controller.js),
 * LiveSelectionController is stateless: items own their own selected-ish state and
 * dispatch an event when it changes; the controller only enforces mutual exclusion
 * by deselecting siblings after the fact. It provides no click/keydown activation,
 * no eligibility (disabled/hidden) filtering, and no selection query API
 * (getSelectedItems / isSelected) — see radio-group-controller-live.js and
 * my-radio-live.js for what a consumer must add back to use it for a radio group.
 *
 * Copyright 2026 Adobe. All rights reserved. Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

class LiveSelectionController {
  host;
  options;
  constructor(host, options) {
    this.host = host;
    this.options = { mode: "single", ...options };
    host.addController(this);
  }
  // ──────────────────────
  //     LIFECYCLE
  // ──────────────────────
  hostConnected() {
    this.host.addEventListener(this.options.observeEvent, this.handleEvent);
  }
  hostDisconnected() {
    this.host.removeEventListener(this.options.observeEvent, this.handleEvent);
  }
  // ──────────────────────
  //     PUBLIC API
  // ──────────────────────
  /**
   * Reads the current selected state of every item and enforces the active mode. In
   * `'single'` mode, the first selected item is kept and all subsequent selected
   * items are deselected. In `'multiple'` mode, this is a no-op.
   */
  refresh() {
    if (this.currentMode !== "single") {
      return;
    }
    let foundSelected = false;
    for (const item of this.options.getItems()) {
      if (this.options.readSelected(item)) {
        if (foundSelected) {
          this.options.deselect(item);
        } else {
          foundSelected = true;
        }
      }
    }
  }
  // ──────────────────────
  //     IMPLEMENTATION
  // ──────────────────────
  get currentMode() {
    const { mode } = this.options;
    return typeof mode === "function" ? mode() : mode;
  }
  handleEvent = (event) => {
    if (this.currentMode !== "single") {
      return;
    }
    const source = event.composedPath()[0];
    if (!(source instanceof HTMLElement)) {
      return;
    }
    queueMicrotask(() => {
      if (this.currentMode !== "single") {
        return;
      }
      if (!this.options.readSelected(source)) {
        return;
      }
      const items = this.options.getItems();
      if (!items.includes(source)) {
        return;
      }
      for (const item of items) {
        if (item !== source && this.options.readSelected(item)) {
          this.options.deselect(item);
        }
      }
    });
  };
}
export {
  LiveSelectionController
};
