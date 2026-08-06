import { LabellingController, LABELLING_DEBUG_HTML, applyLabellingDebug } from './labelling-controller.js';
import { FieldAssociationController } from './field-association-controller.js';

class TextfieldForm extends HTMLElement {
    static formAssociated = true;

    #internals  = this.attachInternals();
    #labelling  = new LabellingController({ onUpdate: () => this.#updateDebug() });
    #fieldAssoc = new FieldAssociationController(this.#internals, {
        onDisabledChange: () => this.#syncDisabled(),
    });
    #inputEl    = null;

    constructor() { super(); this.attachShadow({ mode: 'open', delegatesFocus: true }); }

    static get observedAttributes() {
        return ['accessible-labelledby', 'accessible-describedby', 'value', 'disabled', 'required'];
    }

    attributeChangedCallback(name, _, val) {
        if (name === 'accessible-labelledby')  this.accessibleLabelledby  = val ?? '';
        if (name === 'accessible-describedby') this.accessibleDescribedby = val ?? '';
        if (name === 'value')    { this.#fieldAssoc.defaultValue = val ?? ''; this.#syncValue(); }
        if (name === 'disabled') this.#syncDisabled();
        if (name === 'required') this.#syncRequired();
    }

    // ── Labelling ────────────────────────────────────────────────────────────
    get accessibleLabelledby()  { return this.#labelling.accessibleLabelledby; }
    get accessibleDescribedby() { return this.#labelling.accessibleDescribedby; }
    set accessibleLabelledby(val)  { this.#labelling.accessibleLabelledby  = val; }
    set accessibleDescribedby(val) { this.#labelling.accessibleDescribedby = val; }

    // ── Form value ───────────────────────────────────────────────────────────
    get value() { return this.#inputEl?.value ?? ''; }
    set value(val) {
        if (this.#inputEl) this.#inputEl.value = val ?? '';
        this.#fieldAssoc.setValue(val ?? '');
    }

    // ── Form introspection ───────────────────────────────────────────────────
    get form()              { return this.#fieldAssoc.form; }
    get validity()          { return this.#fieldAssoc.validity; }
    get validationMessage() { return this.#fieldAssoc.validationMessage; }
    get willValidate()      { return this.#fieldAssoc.willValidate; }
    checkValidity()         { return this.#fieldAssoc.checkValidity(); }
    reportValidity()        { return this.#fieldAssoc.reportValidity(); }

    formResetCallback() { this.value = this.#fieldAssoc.defaultValue; }

    // Cascade disabled from an ancestor <fieldset disabled> or the owning form.
    formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="field-host">
                <span id="label" class="field-label" hidden><slot name="label"></slot></span>
                <input id="role" type="text" class="textfield-input-native" part="input" />
                <span id="description" class="field-help" hidden><slot name="description"></slot></span>
                <div class="debug" part="debug">
                    <p class="debug-heading">Debug</p>
                    <dl class="debug-list">${LABELLING_DEBUG_HTML}</dl>
                </div>
            </div>
        `;
        this.#inputEl = this.shadowRoot.querySelector('#role');
        this.#inputEl.value = this.#fieldAssoc.defaultValue;
        this.#fieldAssoc.setValue(this.#fieldAssoc.defaultValue);
        this.#inputEl.addEventListener('input', () => this.#fieldAssoc.setValue(this.#inputEl.value));
        this.#syncDisabled();
        this.#syncRequired();
        this.#labelling.connect(this.shadowRoot);
    }

    #syncValue() {
        if (!this.#inputEl) return;
        this.#inputEl.value = this.#fieldAssoc.defaultValue;
        this.#fieldAssoc.setValue(this.#fieldAssoc.defaultValue);
    }

    #syncDisabled() {
        // Effective disabled = own attribute OR cascaded from form / <fieldset disabled>.
        const disabled = this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled;
        if (this.#inputEl) this.#inputEl.disabled = disabled;
        this.#fieldAssoc.setValue(disabled ? null : (this.#inputEl?.value ?? ''));
    }

    #syncRequired() {
        if (this.#inputEl) this.#inputEl.required = this.hasAttribute('required');
    }

    #updateDebug() { applyLabellingDebug(this.shadowRoot, this.#labelling.debugInfo); }
}

customElements.define('textfield-form', TextfieldForm);
