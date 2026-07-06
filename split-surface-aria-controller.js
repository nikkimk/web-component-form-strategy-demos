/**
 * SplitSurfaceAriaController
 *
 * Wires label and help text for a field whose ARIA **role lives on the host**
 * (set through `ElementInternals`) while its label / description targets may
 * live in either the light DOM or the host's own shadow DOM.
 *
 *   - Light DOM targets  → `host.ariaLabelledByElements` / `ariaDescribedByElements`
 *   - Shadow DOM targets → `internals.ariaLabelledByElements` / `ariaDescribedByElements`
 *                          plus a mirrored `internals.ariaLabel` / `ariaDescription`
 *   - Shadow listbox     → `internals.ariaControlsElements` (combobox only)
 *
 * See docs/controllers/split-surface-aria-controller.md for the full contract.
 */

import {
    SUPPORTS_HOST_ELEMENT_REFS,
    SUPPORTS_INTERNALS_ELEMENT_REFS,
    SUPPORTS_INTERNALS_CONTROLS,
    partitionByRoot,
    collectText,
    ensureId,
} from './aria-ref-utils.js';
import { watchFieldRefText } from './field-ref-watchers.js';

export class SplitSurfaceAriaController {
    #host;
    #internals;
    #role;
    #focusable;
    #controls;
    #staticLabel;
    #staticDescription;
    #resolveRefs;
    #onRefsChange;
    #onSync;

    #textWatcher = null;
    #currentLabel = [];
    #currentDescription = [];

    constructor({
        host,
        internals,
        role,
        labelElements = [],
        descriptionElements = [],
        controls = [],
        resolveRefs,
        focusable = true,
        onRefsChange,
        onSync,
    }) {
        this.#host = host;
        this.#internals = internals;
        this.#role = role;
        this.#staticLabel = labelElements;
        this.#staticDescription = descriptionElements;
        this.#controls = controls;
        this.#resolveRefs = resolveRefs;
        this.#focusable = focusable;
        this.#onRefsChange = onRefsChange;
        this.#onSync = onSync;
    }

    connect() {
        // Role goes on the host via ElementInternals — no `role` attribute in
        // the light DOM, so authors can't accidentally trample it.
        if (this.#internals) this.#internals.role = this.#role;

        if (this.#focusable && !this.#host.hasAttribute('tabindex')) {
            this.#host.setAttribute('tabindex', '0');
        }

        // A shadow listbox can only be referenced through internals — a host
        // IDREF (or host.ariaControlsElements) cannot reach into the shadow root.
        if (this.#controls.length && SUPPORTS_INTERNALS_CONTROLS) {
            this.#internals.ariaControlsElements = this.#controls;
        }

        this.resync();

        this.#textWatcher = watchFieldRefText(
            () => [...this.#currentLabel, ...this.#currentDescription],
            () => this.resync()
        );
        return this;
    }

    resync() {
        const refs = this.#resolveRefs
            ? this.#resolveRefs()
            : { labelElements: this.#staticLabel, descriptionElements: this.#staticDescription };

        this.#currentLabel = (refs.labelElements ?? []).filter(Boolean);
        this.#currentDescription = (refs.descriptionElements ?? []).filter(Boolean);

        const label = partitionByRoot(this.#host, this.#currentLabel);
        const description = partitionByRoot(this.#host, this.#currentDescription);

        this.#wireHost('aria-labelledby', 'ariaLabelledByElements', label.light);
        this.#wireHost('aria-describedby', 'ariaDescribedByElements', description.light);

        this.#wireInternals('ariaLabelledByElements', 'ariaLabel', label.shadow);
        this.#wireInternals('ariaDescribedByElements', 'ariaDescription', description.shadow);

        this.#onRefsChange?.({
            labelElements: this.#currentLabel,
            descriptionElements: this.#currentDescription,
        });
        this.#onSync?.();
        this.#textWatcher?.resync();
    }

    getRefs() {
        return { labelElements: this.#currentLabel, descriptionElements: this.#currentDescription };
    }

    disconnect() {
        this.#textWatcher?.disconnect();
        this.#textWatcher = null;
    }

    // ── private ──────────────────────────────────────────────────────────────

    /** Light-DOM targets are same-tree with the host, so the host wires them. */
    #wireHost(attr, prop, lightElements) {
        if (SUPPORTS_HOST_ELEMENT_REFS) {
            this.#host[prop] = lightElements;
        } else if (lightElements.length) {
            const kind = attr === 'aria-labelledby' ? 'label' : 'desc';
            this.#host.setAttribute(attr, lightElements.map((el) => ensureId(el, kind)).join(' '));
        } else {
            this.#host.removeAttribute(attr);
        }
    }

    /**
     * Shadow-DOM targets are reached through internals. We always mirror their
     * text onto `internals.ariaLabel` / `ariaDescription` so the field still has
     * an accessible name where internals element reflection isn't supported yet.
     */
    #wireInternals(prop, textProp, shadowElements) {
        if (SUPPORTS_INTERNALS_ELEMENT_REFS) {
            this.#internals[prop] = shadowElements;
        }
        this.#internals[textProp] = collectText(shadowElements) || null;
    }
}
