/**
 * <progressbar-host-refs>
 *
 * Host-role progress bar. `role="progressbar"` and the value state
 * (`aria-valuenow` / `aria-valuemin` / `aria-valuemax` / `aria-valuetext`) live
 * on the host via ElementInternals. It is not focusable. The label and help
 * containers are component-owned shadow spans wrapping named slots, referenced
 * through `internals.ariaLabelledByElements` (shadow) or, with `label-target` /
 * `help-target`, `host.ariaLabelledByElements` (light).
 *
 * Attributes: `value` (0–100).
 */
import {
    SplitSurfaceAriaController,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    flattenedText,
} from './form-field-base.js';

class ProgressbarHostRefs extends HTMLElement {
    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
    #fillEl;
    #valueEl;
    #unwatch = () => {};

    static get observedAttributes() {
        return ['value'];
    }

    constructor() {
        super();
        this.#internals = this.attachInternals();
        this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="control-surface progressbar-surface">
                <span class="field-label" part="label"><slot name="label"></slot></span>
                <div class="progressbar-track" part="track" aria-hidden="true">
                    <div class="progressbar-fill" part="fill"></div>
                </div>
                <span class="progressbar-value" part="value" aria-hidden="true"></span>
                <span class="field-help" part="help"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
        this.#fillEl = this.shadowRoot.querySelector('.progressbar-fill');
        this.#valueEl = this.shadowRoot.querySelector('.progressbar-value');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'progressbar',
            focusable: false,
            resolveRefs: () =>
                resolveSplitSurfaceFieldRefs(this, {
                    shadowLabelElements: flattenedText(this.#labelEl) ? [this.#labelEl] : [],
                    shadowDescriptionElements: flattenedText(this.#helpEl) ? [this.#helpEl] : [],
                }),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();
        this.#unwatch = watchSlottedFieldRefs(this, () => this.#ariaController.resync());

        this.#internals.ariaValueMin = '0';
        this.#internals.ariaValueMax = '100';
        this.#updateValue();
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
    }

    attributeChangedCallback() {
        if (this.#fillEl) this.#updateValue();
    }

    get value() {
        return Number(this.getAttribute('value') ?? 0);
    }
    set value(v) {
        this.setAttribute('value', String(v));
    }

    #updateValue() {
        const value = Math.max(0, Math.min(100, this.value));
        this.#internals.ariaValueNow = String(value);
        this.#internals.ariaValueText = `${value}%`;
        this.#fillEl.style.width = `${value}%`;
        this.#valueEl.textContent = `${value}%`;
    }

    #afterSync() {
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'progressbar', ...this.#ariaController.getRefs() });
    }
}

customElements.define('progressbar-host-refs', ProgressbarHostRefs);
