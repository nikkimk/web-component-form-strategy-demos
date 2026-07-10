/**
 * <my-fieldset>
 *
 * A styled, shadow-DOM fieldset that matches the encapsulation model of the other
 * components in this repo: a `<slot name="legend">` for the group label and a
 * default slot for the grouped fields.
 *
 * Two things are worth calling out, because they are easy to conflate:
 *
 * 1. LEGEND NAMING is structural. A `<legend>` names its group through the browser
 *    accessible-name algorithm — the same mechanism a native <fieldset>/<legend>
 *    uses. It has nothing to do with the aria-labelledby / ariaLabelledByElements
 *    machinery the LabellingController builds out for individual fields. Do not try
 *    to wire a group legend through the LabellingController; it does not apply.
 *
 * 2. DISABLED CASCADE is NOT automatic for a custom container. The platform invokes
 *    formDisabledCallback() on form-associated descendants only for a native
 *    <fieldset disabled> (and for form disabling). A custom element gets no such
 *    cascade for the elements slotted into it — slotted light-DOM fields are not
 *    DOM descendants of the shadow <fieldset>. So this element replicates the
 *    cascade by walking its form-associated descendants and invoking the very same
 *    formDisabledCallback() lifecycle hook the browser would. Those fields route it
 *    through FieldAssociationController exactly as they do for a native fieldset —
 *    a single integration point regardless of where the disabled state originates.
 */
class MyFieldset extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
    }

    static get observedAttributes() { return ['disabled']; }

    get disabled() { return this.hasAttribute('disabled'); }
    set disabled(val) {
        if (val) this.setAttribute('disabled', '');
        else this.removeAttribute('disabled');
    }

    attributeChangedCallback(name) {
        if (name === 'disabled') this.#cascade();
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <fieldset class="my-fieldset" part="fieldset">
                <legend class="my-fieldset-legend" part="legend">
                    <slot name="legend"></slot>
                </legend>
                <div class="my-fieldset-body">
                    <slot></slot>
                </div>
            </fieldset>
        `;

        // Re-cascade whenever the grouped fields change (including initial
        // assignment and any that upgrade after we first connect).
        this.shadowRoot.querySelector('slot:not([name])')
            ?.addEventListener('slotchange', () => this.#cascade());

        this.#cascade();
    }

    // Replicate the native <fieldset disabled> cascade for slotted fields.
    #cascade() {
        // The shadow <fieldset disabled> is visual only here (border/legend, and
        // any native controls that live *inside* the shadow root). It does not
        // reach the slotted light-DOM fields — those are handled explicitly below.
        const fs = this.shadowRoot?.querySelector('fieldset');
        if (fs) fs.disabled = this.disabled;

        for (const field of this.#formAssociatedDescendants()) {
            // Effective disabled = any ancestor <my-fieldset disabled>, mirroring
            // how native fieldset disabling is additive across nesting: re-enabling
            // an outer group must not re-enable a field an inner group still disables.
            const disabled = field.closest('my-fieldset[disabled]') !== null;
            field.formDisabledCallback(disabled);
        }
    }

    #formAssociatedDescendants() {
        return [...this.querySelectorAll('*')].filter(
            el => el.localName.includes('-') && typeof el.formDisabledCallback === 'function'
        );
    }
}

customElements.define('my-fieldset', MyFieldset);
