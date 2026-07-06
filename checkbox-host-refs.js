/**
 * <checkbox-host-refs>
 *
 * Host-role checkbox that keeps a **native `<input type="checkbox">` in its
 * shadow DOM** for real toggling, focus, and form behavior. `role="checkbox"`
 * still lives on the host via ElementInternals, and `aria-checked` on the host
 * is kept in sync with the native input's `checked` state.
 *
 * The label and help containers are component-owned shadow spans wrapping named
 * slots, referenced from the host through `internals.ariaLabelledByElements`
 * (shadow) or, with `label-target` / `help-target`, `host.ariaLabelledByElements`
 * (light). The native input is `aria-hidden` so it doesn't duplicate the host's
 * checkbox role — the host is the exposed control. It stays wrapped in a
 * `<label>` so clicking the text toggles it; `delegatesFocus` routes focus to it.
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
    #inputEl;
    #unwatch = () => {};

    constructor() {
        super();
        this.attachShadow({ mode: 'open', delegatesFocus: true });
        this.#internals = this.attachInternals();
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="control-surface">
                <label class="checkbox-native-surface" part="surface">
                    <input type="checkbox" class="checkbox-input-native" part="input" aria-hidden="true" />
                    <span class="field-label checkbox-label-text" id="label" part="label"><slot name="label"></slot></span>
                </label>
                <span class="field-help" id="description" part="help"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
        this.#inputEl = this.shadowRoot.querySelector('.checkbox-input-native');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'checkbox',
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

        this.#inputEl.checked = this.hasAttribute('checked');
        this.#syncChecked();
        this.#inputEl.addEventListener('change', this.#onChange);
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
        this.#inputEl?.removeEventListener('change', this.#onChange);
    }

    get checked() {
        return this.#inputEl?.checked ?? false;
    }
    set checked(value) {
        if (this.#inputEl) this.#inputEl.checked = Boolean(value);
        this.#syncChecked();
    }

    #onChange = () => this.#syncChecked();

    // Mirror the native input's state onto the host role.
    #syncChecked() {
        const checked = this.#inputEl?.checked ?? false;
        this.#internals.ariaChecked = String(checked);
        this.toggleAttribute('checked', checked);
    }

    #afterSync() {
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'checkbox', ...this.#ariaController.getRefs() });
    }
}

customElements.define('checkbox-host-refs', CheckboxHostRefs);
