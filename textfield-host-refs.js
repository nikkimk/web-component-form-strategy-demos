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
 * Value: the host's `value` reflects whatever is typed into the hidden input,
 * and is mirrored to the component's form value via `ElementInternals.setFormValue`
 * so it submits and resets alongside native fields. (The native `input` event is
 * `composed`, so it already bubbles out of the shadow root for host listeners.)
 *
 * KNOWN LIMITATION — the value is NOT exposed to the accessibility tree. A
 * textbox's accessible value only exists when the element carrying the role is
 * itself editable (`contenteditable`) or a native control; a static
 * `role="textbox"` on the host has no value, and mirroring text into a hidden
 * node does not create one. So a screen reader announces this field's name,
 * role, and description, but not its current text. This is an inherent
 * trade-off of "role on the host + aria-hidden native input": to expose a live
 * value you must instead let the native input own the role, or make the host
 * itself `contenteditable`.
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

class TextfieldHostRefs extends HTMLElement {
    static formAssociated = true;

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
                <span class="field-label" id="label" part="label"><slot name="label"></slot></span>
                <input
                    type="text"
                    class="textfield-input-native"
                    part="input"
                    aria-hidden="true"
                />
                <span class="field-help" id="description" part="help"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
        this.#inputEl = this.shadowRoot.querySelector('.textfield-input-native');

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
        this.#internals.setFormValue(this.#inputEl?.value ?? '');
    }

    #afterSync() {
        // Hide the shadow containers when empty (e.g. page-label mode).
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        logAriaRefs(this, { role: 'textbox', ...this.#ariaController.getRefs() });
    }
}

customElements.define('textfield-host-refs', TextfieldHostRefs);
