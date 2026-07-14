/**
 * VENDORED — do not edit here.
 *
 * Transpiled (TypeScript → ESM JS, types stripped) from Adobe Spectrum Web Components,
 * merged to main:
 *   https://github.com/adobe/spectrum-web-components/tree/main/2nd-gen/packages/core/controllers/slot-attribute-propagation
 *
 * The source imports Lit `type`-only (ReactiveController / ReactiveElement), so this
 * build has no runtime Lit dependency; it runs against any host implementing
 * addController() + the reactive-controller lifecycle (Lit provides this).
 *
 * Copyright 2026 Adobe. All rights reserved. Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

class SlotAttributePropagationController {
  _host;
  _options;
  _previousValue;
  constructor(host, options) {
    this._host = host;
    this._options = options;
    host.addController(this);
  }
  hostDisconnected() {
    this._previousValue = void 0;
  }
  hostUpdated() {
    const value = this._options.getValue();
    if (value !== this._previousValue) {
      this._previousValue = value;
      this._propagateToSlot(value);
    }
  }
  /**
   * Propagates the current value to all matching assigned elements.
   * Call this from the host's `slotchange` event handler.
   */
  propagate() {
    this._propagateToSlot(this._options.getValue());
  }
  _propagateToSlot(value) {
    const slot = this._resolveSlot();
    if (!slot) {
      return;
    }
    const assigned = slot.assignedElements({ flatten: true });
    const targets = this._options.selector
      ? assigned.filter((el) => el.matches(this._options.selector))
      : assigned;
    for (const el of targets) {
      el.setAttribute(this._options.attribute, value);
    }
  }
  _resolveSlot() {
    const root = this._host.shadowRoot;
    if (!root) {
      return null;
    }
    const { slotName } = this._options;
    return slotName
      ? root.querySelector(`slot[name="${slotName}"]`)
      : root.querySelector("slot:not([name])");
  }
}
export {
  SlotAttributePropagationController
};
