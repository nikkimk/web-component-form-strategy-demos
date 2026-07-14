import { LitElement, html, css } from 'https://esm.run/lit@3';
import { FieldAssociationController } from './field-association-controller.js';

/**
 * <my-radio-live> — EXPERIMENT. A radio for the `LiveSelectionController` variant
 * of the radio group (see `my-radiogroup-live.js`).
 *
 * `LiveSelectionController` is stateless: it does not drive click/keydown
 * activation and does not decide who gets selected — it only *deselects
 * siblings* after an item has already selected itself and told the group about
 * it. That means everything `SelectionController` centralizes for `<my-radio>`
 * (click/Enter/Space hit-testing, disabled/hidden eligibility, calling
 * `selectItem`) has to move into the item itself here:
 *
 *   • `#onActivate` / `#onKeydown` — this radio decides, on its own click or
 *     Enter/Space, whether it may select itself (disabled check included —
 *     `SelectionController.isSelectableItem` has no equivalent to call into).
 *   • `select()` now dispatches `my-radio-select` (bubbles + composed) so the
 *     group's `LiveSelectionController` can observe the change and deselect
 *     whichever radio was previously checked.
 *
 * Form-value correctness still holds — `select()` is the only place that calls
 * `fieldAssoc.setValue(value)`, `deselect()` the only place that calls
 * `setValue(null)` — but the *ordering* is different from the recommended
 * variant: this radio's own state flips synchronously on click; the previously
 * selected sibling's `deselect()` runs on a deferred microtask (see
 * `LiveSelectionController`'s `handleEvent`). For one microtask, both radios
 * can read as `checked` at the same time. See the README for whether this
 * transient double-selected window matters in practice.
 */
class MyRadioLive extends LitElement {
    static formAssociated = true;

    static properties = {
        value:    { type: String },
        checked:  { type: Boolean, reflect: true },
        disabled: { type: Boolean, reflect: true },
    };

    static styles = css`
        :host {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.25rem;
            cursor: pointer;
            outline: none;
            width: fit-content;
        }
        :host([disabled]) { cursor: not-allowed; opacity: 0.45; }
        :host(:focus-visible) .dot,
        :host(:focus) .dot {
            outline: 2px solid #d6409f;
            outline-offset: 2px;
        }
        .dot {
            inline-size: 1.15rem;
            block-size: 1.15rem;
            border: 2px solid #555;
            border-radius: 50%;
            background: #fff;
            position: relative;
            flex: none;
        }
        :host([checked]) .dot { border-color: #d6409f; }
        :host([checked]) .dot::after {
            content: '';
            position: absolute;
            inset: 3px;
            border-radius: 50%;
            background: #d6409f;
        }
        @media (prefers-color-scheme: dark) {
            .dot { background: #333; border-color: #aaa; }
            :host([checked]) .dot { border-color: #f0a8dd; }
            :host([checked]) .dot::after { background: #f0a8dd; }
        }
        .label { user-select: none; }
    `;

    #internals  = this.attachInternals();
    #fieldAssoc = new FieldAssociationController(this.#internals);
    #defaultChecked = false;

    constructor() {
        super();
        this.value = '';
        this.checked = false;
        this.disabled = false;
        this.#internals.role = 'radio';
    }

    connectedCallback() {
        super.connectedCallback();
        this.#defaultChecked = this.hasAttribute('checked');
        this.#reflectState();
        this.addEventListener('click', this.#onActivate);
        this.addEventListener('keydown', this.#onKeydown);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('click', this.#onActivate);
        this.removeEventListener('keydown', this.#onKeydown);
    }

    #onKeydown = (event) => {
        if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
        event.preventDefault();
        this.#onActivate();
    };

    // Hand-rolled: SelectionController's isSelectableItem (disabled/hidden/inert
    // filtering) has no equivalent in LiveSelectionController.
    #onActivate = () => {
        if (this.disabled || this.checked) return;
        this.select();
    };

    /** Self-selects and announces the change for the group's LiveSelectionController. */
    select() {
        this.checked = true;
        this.#internals.ariaChecked = 'true';
        this.#fieldAssoc.setValue(this.value);
        this.dispatchEvent(new Event('my-radio-select', { bubbles: true, composed: true }));
    }

    /** Driven by the group's LiveSelectionController when a sibling is selected. */
    deselect() {
        this.checked = false;
        this.#internals.ariaChecked = 'false';
        this.#fieldAssoc.setValue(null);
    }

    /** Restore this radio's own default; the group re-syncs after reset. */
    formResetCallback() {
        this.checked = this.#defaultChecked;
        this.#internals.ariaChecked = String(this.#defaultChecked);
        this.#fieldAssoc.setValue(
            this.#defaultChecked && !this.disabled ? this.value : null
        );
    }

    /** Cascade disabled from an ancestor <fieldset disabled> / owning form. */
    formDisabledCallback(disabled) {
        this.disabled = disabled;
        this.#internals.ariaDisabled = String(disabled);
        if (disabled) this.#fieldAssoc.setValue(null);
        else if (this.checked) this.#fieldAssoc.setValue(this.value);
    }

    get defaultChecked() { return this.#defaultChecked; }

    updated() { this.#reflectState(); }

    #reflectState() {
        const label = this.textContent.trim();
        if (label) this.#internals.ariaLabel = label;
        this.#internals.ariaChecked  = String(this.checked);
        this.#internals.ariaDisabled = String(this.disabled);
    }

    render() {
        return html`<span class="dot" aria-hidden="true"></span><span class="label"><slot></slot></span>`;
    }
}

customElements.define('my-radio-live', MyRadioLive);
