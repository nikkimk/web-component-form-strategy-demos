/**
 * <checkbox-host-refs>
 *
 * Host-role checkbox. `role="checkbox"` and `aria-checked` live on the host via
 * ElementInternals; Space and click toggle it. The label and help containers
 * are component-owned shadow spans wrapping named slots, referenced by the host
 * through `internals.ariaLabelledByElements` (shadow) or, when `label-target` /
 * `help-target` point at page elements, `host.ariaLabelledByElements` (light).
 */
import {
    SplitSurfaceAriaController,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    flattenedText,
} from './form-field-base.js';

class CheckboxHostRefs extends HTMLElement {
    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
    #boxEl;
    #checked = false;
    #unwatch = () => {};

    constructor() {
        super();
        this.#internals = this.attachInternals();
        this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="control-surface">
                <span class="checkbox-surface" part="surface">
                    <span class="checkbox-box" part="box" aria-hidden="true"></span>
                    <span class="field-label checkbox-label-text" part="label"><slot name="label"></slot></span>
                </span>
                <span class="field-help" part="help"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
        this.#boxEl = this.shadowRoot.querySelector('.checkbox-box');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'checkbox',
            resolveRefs: () =>
                resolveSplitSurfaceFieldRefs(this, {
                    shadowLabelElements: flattenedText(this.#labelEl) ? [this.#labelEl] : [],
                    shadowDescriptionElements: flattenedText(this.#helpEl) ? [this.#helpEl] : [],
                }),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();
        this.#unwatch = watchSlottedFieldRefs(this, () => this.#ariaController.resync());

        this.#setChecked(this.hasAttribute('checked'));
        this.addEventListener('click', this.#onClick);
        this.addEventListener('keydown', this.#onKeyDown);
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
        this.removeEventListener('click', this.#onClick);
        this.removeEventListener('keydown', this.#onKeyDown);
    }

    get checked() {
        return this.#checked;
    }
    set checked(value) {
        this.#setChecked(Boolean(value));
    }

    #onClick = () => this.#setChecked(!this.#checked);
    #onKeyDown = (event) => {
        if (event.key === ' ' || event.key === 'Spacebar') {
            event.preventDefault();
            this.#setChecked(!this.#checked);
        }
    };

    #setChecked(value) {
        this.#checked = value;
        this.#internals.ariaChecked = String(value);
        this.#boxEl?.classList.toggle('is-checked', value);
        this.toggleAttribute('checked', value);
    }

    #afterSync() {
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'checkbox', ...this.#ariaController.getRefs() });
    }
}

customElements.define('checkbox-host-refs', CheckboxHostRefs);
