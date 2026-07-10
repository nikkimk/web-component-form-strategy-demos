/**
 * FieldAssociationController
 *
 * Encapsulates the ElementInternals API surface shared by all form-associated
 * field components (textfield, checkbox, combobox, …).
 *
 * The host element must:
 *   - declare  static formAssociated = true
 *   - call     this.#fieldAssoc.setValue()  whenever its value changes
 *   - delegate formResetCallback()    to restore the field using defaultValue
 *   - delegate formDisabledCallback() so ancestor <fieldset disabled> / form
 *     disabling cascades to the field (see below)
 *
 * The host cannot delegate attachInternals() or static formAssociated —
 * those must stay on the element class itself.
 */
export class FieldAssociationController {
    #internals;
    #defaultValue;
    #formDisabled = false;
    #onDisabledChange;

    /**
     * @param {ElementInternals} internals                Result of attachInternals() on the host.
     * @param {object}           [options]
     * @param {string|null}      [options.defaultValue='']
     * @param {(disabled: boolean) => void} [options.onDisabledChange]
     *        Called when the cascaded (form/fieldset) disabled state flips, so the
     *        host can re-sync its inner control and FormData participation.
     */
    constructor(internals, { defaultValue = '', onDisabledChange = null } = {}) {
        this.#internals         = internals;
        this.#defaultValue      = defaultValue ?? '';
        this.#onDisabledChange  = onDisabledChange;
    }

    // ── Disabled cascade ─────────────────────────────────────────────────────
    /**
     * True when the owning <form> or an ancestor <fieldset disabled> has disabled
     * this field. Combine with the host's own `disabled` attribute to compute the
     * field's effective disabled state:
     *
     *     const disabled = this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled;
     */
    get formDisabled() { return this.#formDisabled; }

    /**
     * Delegate the host's formDisabledCallback(disabled) here.
     *
     * The platform invokes formDisabledCallback() on a form-associated custom
     * element whenever it is disabled — or re-enabled — because an ancestor
     * <fieldset disabled> (or the owning form) changed. This is a standard,
     * broadly-supported custom-elements lifecycle hook — NOT a Platform-Provided
     * Behavior: the browser calls it today with no spec work pending. The controller
     * records the cascaded state and notifies the host (via onDisabledChange) so it
     * can update its inner control and FormData participation.
     */
    formDisabledCallback(disabled) {
        if (this.#formDisabled === disabled) return;
        this.#formDisabled = disabled;
        this.#onDisabledChange?.(disabled);
    }

    // ── Default value ────────────────────────────────────────────────────────
    get defaultValue()    { return this.#defaultValue; }
    set defaultValue(val) { this.#defaultValue = val ?? ''; }

    // ── Form value ───────────────────────────────────────────────────────────
    /**
     * Set the current form value. Pass null to exclude from FormData —
     * used for unchecked checkboxes, disabled fields, and unselected pickers.
     */
    setValue(val) { this.#internals.setFormValue(val); }

    // ── Form introspection (pass-throughs) ───────────────────────────────────
    get form()              { return this.#internals.form; }
    get validity()          { return this.#internals.validity; }
    get validationMessage() { return this.#internals.validationMessage; }
    get willValidate()      { return this.#internals.willValidate; }
    checkValidity()         { return this.#internals.checkValidity(); }
    reportValidity()        { return this.#internals.reportValidity(); }
}
