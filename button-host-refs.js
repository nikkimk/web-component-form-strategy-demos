/**
 * <button-host-refs>
 *
 * Host-role button. `role="button"` lives on the host via ElementInternals;
 * Enter and Space activate it (dispatching a bubbling `activate` event). The
 * accessible name comes from a component-owned shadow label span wrapping the
 * `label` slot, and the optional help text from a `help-text` slot — both
 * referenced from the host through `internals.ariaLabelledByElements` /
 * `ariaDescribedByElements`. With `label-target` / `help-target` the host
 * points at page-level elements via `host.ariaLabelledByElements` instead.
 */
import {
    SplitSurfaceAriaController,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    flattenedText,
} from './form-field-base.js';

class ButtonHostRefs extends HTMLElement {
    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
    #activations = 0;
    #unwatch = () => {};

    constructor() {
        super();
        this.#internals = this.attachInternals();
        this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
        const variant = this.getAttribute('variant') === 'secondary' ? 'secondary' : 'primary';
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <span class="btn" part="button" data-variant="${variant}">
                <span class="field-label" part="label"
                      style="font-weight: inherit; display: inline;"><slot name="label">Button</slot></span>
            </span>
            <span class="field-help" part="help"><slot name="help-text"></slot></span>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'button',
            resolveRefs: () =>
                resolveSplitSurfaceFieldRefs(this, {
                    shadowLabelElements: flattenedText(this.#labelEl) ? [this.#labelEl] : [],
                    shadowDescriptionElements: flattenedText(this.#helpEl) ? [this.#helpEl] : [],
                }),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();
        this.#unwatch = watchSlottedFieldRefs(this, () => this.#ariaController.resync());

        this.addEventListener('click', this.#activate);
        this.addEventListener('keydown', this.#onKeyDown);
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
        this.removeEventListener('click', this.#activate);
        this.removeEventListener('keydown', this.#onKeyDown);
    }

    #onKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
            event.preventDefault();
            this.#activate();
        }
    };

    #activate = () => {
        this.#activations += 1;
        this.dispatchEvent(new CustomEvent('activate', { bubbles: true }));
        this.#afterSync();
    };

    #afterSync() {
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, {
            role: 'button',
            ...this.#ariaController.getRefs(),
        });
        const key = this.getAttribute('data-aria-log');
        const pre = key && document.querySelector(`pre.log[data-aria-log="${key}"]`);
        if (pre && this.#activations) pre.textContent += `\nactivated: ${this.#activations}×`;
    }
}

customElements.define('button-host-refs', ButtonHostRefs);
