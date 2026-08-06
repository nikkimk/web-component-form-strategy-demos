import { LabellingController, LABELLING_DEBUG_HTML, applyLabellingDebug } from './labelling-controller.js';
import { FieldAssociationController } from './field-association-controller.js';

class CheckboxForm extends HTMLElement {
    static formAssociated = true;

    #internals      = this.attachInternals();
    #labelling      = new LabellingController({ onUpdate: () => this.#updateDebug() });
    #fieldAssoc     = new FieldAssociationController(this.#internals, {
        onDisabledChange: () => this.#syncDisabled(),
    });
    #inputEl        = null;
    #defaultChecked = false;

    constructor() { super(); this.attachShadow({ mode: 'open', delegatesFocus: true }); }

    static get observedAttributes() {
        return ['accessible-labelledby', 'accessible-describedby', 'checked', 'value', 'disabled'];
    }

    attributeChangedCallback(name, _, val) {
        if (name === 'accessible-labelledby')  this.accessibleLabelledby  = val ?? '';
        if (name === 'accessible-describedby') this.accessibleDescribedby = val ?? '';
        if (name === 'checked')  { this.#defaultChecked = val !== null; this.#syncChecked(); }
        if (name === 'disabled') this.#syncDisabled();
        // 'value' attribute change updates what gets submitted but not the default checked state
    }

    // ── Labelling ────────────────────────────────────────────────────────────
    get accessibleLabelledby()  { return this.#labelling.accessibleLabelledby; }
    get accessibleDescribedby() { return this.#labelling.accessibleDescribedby; }
    set accessibleLabelledby(val)  { this.#labelling.accessibleLabelledby  = val; }
    set accessibleDescribedby(val) { this.#labelling.accessibleDescribedby = val; }

    // ── Checkbox state ───────────────────────────────────────────────────────
    get checked() { return this.#inputEl?.checked ?? false; }
    set checked(val) {
        if (this.#inputEl) this.#inputEl.checked = Boolean(val);
        this.#updateFormValue();
    }

    // The value submitted when checked — mirrors native checkbox behaviour
    get value() { return this.getAttribute('value') ?? 'on'; }
    set value(val) { this.setAttribute('value', val); this.#updateFormValue(); }

    // ── Form introspection ───────────────────────────────────────────────────
    get form()              { return this.#fieldAssoc.form; }
    get validity()          { return this.#fieldAssoc.validity; }
    get validationMessage() { return this.#fieldAssoc.validationMessage; }
    get willValidate()      { return this.#fieldAssoc.willValidate; }
    checkValidity()         { return this.#fieldAssoc.checkValidity(); }
    reportValidity()        { return this.#fieldAssoc.reportValidity(); }

    formResetCallback() {
        if (this.#inputEl) this.#inputEl.checked = this.#defaultChecked;
        this.#updateFormValue();
    }

    // Cascade disabled from an ancestor <fieldset disabled> or the owning form.
    formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }

    connectedCallback() {
        this.#defaultChecked = this.hasAttribute('checked');

        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="field-host">
                <span id="label" class="field-label" hidden><slot name="label"></slot></span>
                <div class="checkbox-native-surface">
                    <input id="role" type="checkbox" class="checkbox-input-native" part="input" />
                </div>
                <span id="description" class="field-help" hidden><slot name="description"></slot></span>
                <div class="debug" part="debug">
                    <p class="debug-heading">Debug</p>
                    <dl class="debug-list">${LABELLING_DEBUG_HTML}</dl>
                </div>
            </div>
        `;

        this.#inputEl = this.shadowRoot.querySelector('#role');
        this.#inputEl.checked = this.#defaultChecked;
        this.#inputEl.addEventListener('change', () => this.#updateFormValue());
        this.#syncDisabled();
        this.#updateFormValue();
        this.#labelling.connect(this.shadowRoot);
    }

    // Effective disabled = own attribute OR cascaded from form / <fieldset disabled>.
    get #disabled() { return this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled; }

    // Unchecked or disabled → null (excluded from FormData), matching native checkbox
    #updateFormValue() {
        this.#fieldAssoc.setValue(
            (this.#inputEl?.checked && !this.#disabled) ? this.value : null
        );
    }

    #syncChecked() {
        if (this.#inputEl) this.#inputEl.checked = this.#defaultChecked;
        this.#updateFormValue();
    }

    #syncDisabled() {
        if (this.#inputEl) this.#inputEl.disabled = this.#disabled;
        this.#updateFormValue();
    }

    #updateDebug() { applyLabellingDebug(this.shadowRoot, this.#labelling.debugInfo); }
}

customElements.define('checkbox-form', CheckboxForm);
