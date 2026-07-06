/**
 * SlottedFieldAriaController
 *
 * Wire label / help text that the **app author slotted in** from light DOM.
 * Slotted nodes stay in the light tree even though they render inside the
 * component, so they are wired through the host element (via the underlying
 * SplitSurfaceAriaController). Re-syncs whenever slot assignment changes.
 *
 * See docs/controllers/slotted-field-aria-controller.md for the full contract.
 */

import { SplitSurfaceAriaController } from './split-surface-aria-controller.js';

export class SlottedFieldAriaController {
    #host;
    #internals;
    #role;
    #labelSlot;
    #helpSlot;
    #focusable;
    #controls;
    #onRefsChange;
    #onSync;

    #inner = null;
    #unwatch = () => {};

    constructor({
        host,
        internals,
        role,
        labelSlot = 'label',
        helpSlot = 'help-text',
        focusable = true,
        controls = [],
        onRefsChange,
        onSync,
    }) {
        this.#host = host;
        this.#internals = internals;
        this.#role = role;
        this.#labelSlot = labelSlot;
        this.#helpSlot = helpSlot;
        this.#focusable = focusable;
        this.#controls = controls;
        this.#onRefsChange = onRefsChange;
        this.#onSync = onSync;
    }

    connect() {
        this.#inner = new SplitSurfaceAriaController({
            host: this.#host,
            internals: this.#internals,
            role: this.#role,
            focusable: this.#focusable,
            controls: this.#controls,
            resolveRefs: () => ({
                labelElements: this.#assigned(this.#labelSlot),
                descriptionElements: this.#assigned(this.#helpSlot),
            }),
            onRefsChange: this.#onRefsChange,
            onSync: this.#onSync,
        });
        this.#inner.connect();

        const slotEls = [this.#labelSlot, this.#helpSlot]
            .map((name) => this.#host.shadowRoot?.querySelector(`slot[name="${name}"]`))
            .filter(Boolean);
        const onChange = () => this.#inner.resync();
        slotEls.forEach((s) => s.addEventListener('slotchange', onChange));
        this.#unwatch = () => slotEls.forEach((s) => s.removeEventListener('slotchange', onChange));
        return this;
    }

    resync() {
        this.#inner?.resync();
    }

    getRefs() {
        return this.#inner?.getRefs() ?? { labelElements: [], descriptionElements: [] };
    }

    disconnect() {
        this.#unwatch();
        this.#inner?.disconnect();
    }

    #assigned(slotName) {
        const slot = this.#host.shadowRoot?.querySelector(`slot[name="${slotName}"]`);
        return slot ? slot.assignedElements({ flatten: true }) : [];
    }
}
