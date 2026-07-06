/**
 * <textfield-host-refs>
 *
 * Host-role textfield that keeps a **native `<input>` in its shadow DOM** for
 * real editing and form behavior. `role="textbox"` still lives on the host via
 * ElementInternals, and the label/help containers are component-owned shadow
 * spans wrapping named slots. Because the host references those shadow spans,
 * the ID targets stay inside the shadow root and are wired with
 * `internals.ariaLabelledByElements`.
 *
 * The inner input is `aria-hidden` so it doesn't duplicate the host's role in
 * the accessibility tree — it exists purely for editing/form behavior. The host
 * is the exposed textbox; `delegatesFocus` routes the host's tab stop to the input.
 *
 * Value exposure — a textbox's accessible value comes from the content of the
 * element that carries the role (the host). Since the editable input is
 * `aria-hidden`, we mirror what's typed into a **visually-hidden but NOT
 * aria-hidden** node inside the host, so it becomes the host textbox's value in
 * the accessibility tree. The label/help spans are `aria-hidden` (still
 * referenced through `internals` for name/description) so their text doesn't
 * leak into that value. The value is also mirrored to the component's form value
 * via `ElementInternals.setFormValue`.
 *
 * The same component also supports page-level labels: add `label-target` /
 * `help-target` attributes pointing at light-DOM element IDs and those are
 * wired with `host.ariaLabelledByElements`.
 */
import {
    SplitSurfaceAriaController,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    flattenedText,
} from './form-field-base.js';

const VISUALLY_HIDDEN =
    'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;';

class TextfieldHostRefs extends HTMLElement {
    static formAssociated = true;

    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
    #inputEl;
    #valueEl;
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
                <span class="field-label" id="label" part="label" aria-hidden="true"><slot name="label"></slot></span>
                <input
                    type="text"
                    class="textfield-input-native"
                    part="input"
                    aria-hidden="true"
                />
                <!-- Mirrors the typed value into the host textbox's accessible content. -->
                <span class="field-value" part="value" style="${VISUALLY_HIDDEN}"></span>
                <span class="field-help" id="description" part="help" aria-hidden="true"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
        this.#inputEl = this.shadowRoot.querySelector('.textfield-input-native');
        this.#valueEl = this.shadowRoot.querySelector('.field-value');

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'textbox',
            // The native <input> is the tab stop (delegatesFocus), so the host
            // itself does not take a separate tabindex.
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

        // Seed from the `value` attribute, then keep host value / form value in
        // sync with what is typed into the hidden input.
        this.#inputEl.value = this.getAttribute('value') ?? '';
        this.#syncValue();
        this.#inputEl.addEventListener('input', this.#onInput);
    }

    disconnectedCallback() {
        this.#unwatch();
        this.#ariaController?.disconnect();
        this.#inputEl?.removeEventListener('input', this.#onInput);
    }

    get value() {
        return this.#inputEl?.value ?? '';
    }
    set value(next) {
        if (this.#inputEl) this.#inputEl.value = next ?? '';
        this.#syncValue();
    }

    // Reset to the default (the `value` attribute) on form reset.
    formResetCallback() {
        if (this.#inputEl) this.#inputEl.value = this.getAttribute('value') ?? '';
        this.#syncValue();
    }

    #onInput = () => this.#syncValue();

    #syncValue() {
        const value = this.#inputEl?.value ?? '';
        // Expose the value to the accessibility tree as the host textbox's content…
        if (this.#valueEl) this.#valueEl.textContent = value;
        // …and to forms.
        this.#internals.setFormValue(value);
    }

    #afterSync() {
        // Hide the shadow containers when empty (e.g. page-label mode).
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'textbox', ...this.#ariaController.getRefs() });
    }
}

customElements.define('textfield-host-refs', TextfieldHostRefs);
