/**
 * <textfield-host-refs>
 *
 * Host-role textfield. `role="textbox"` lives on the host via ElementInternals;
 * the inner input surface is presentational. The label and help containers are
 * component-owned spans in the shadow DOM, each wrapping a named slot for the
 * text. Because the host references those shadow spans, the ID targets stay
 * inside the shadow root and are wired with `internals.ariaLabelledByElements`.
 *
 * The same component also supports page-level labels: add `label-target` /
 * `help-target` attributes pointing at light-DOM element IDs and those are
 * wired with `host.ariaLabelledByElements` instead.
 */
import {
    SplitSurfaceAriaController,
    shadowLabelHelpMarkup,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    flattenedText,
} from './form-field-base.js';

class TextfieldHostRefs extends HTMLElement {
    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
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
                ${shadowLabelHelpMarkup()}
                <div class="textfield-input" part="input" aria-hidden="true"></div>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'textbox',
            resolveRefs: () =>
                resolveSplitSurfaceFieldRefs(this, {
                    shadowLabelElements: flattenedText(this.#labelEl) ? [this.#labelEl] : [],
                    shadowDescriptionElements: flattenedText(this.#helpEl) ? [this.#helpEl] : [],
                }),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();
        this.#unwatch = watchSlottedFieldRefs(this, () => this.#ariaController.resync());
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
    }

    #afterSync() {
        // Hide the shadow containers when empty (e.g. page-label mode).
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'textbox', ...this.#ariaController.getRefs() });
    }
}

customElements.define('textfield-host-refs', TextfieldHostRefs);
