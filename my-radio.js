import { LitElement, html, css } from 'https://esm.run/lit@3';
import { FieldAssociationController } from './field-association-controller.js';

/**
 * <my-radio> — a single radio in a <my-radiogroup>.
 *
 * Host-role element: the ARIA role lives on the host via `ElementInternals`
 * (`internals.role = 'radio'`), not an inner shadow element. Radio is the case
 * where the host-role approach the repo otherwise avoids is actually clean —
 * a radio exposes no live value to AT (unlike a textbox), so `aria-checked` set
 * through `ElementInternals` is all that is needed. That also keeps the focusable
 * element, the role element, and the roving-tabindex participant as one node,
 * which is what the group's FocusgroupNavigationController manages.
 *
 * The radio never coordinates itself. It exposes `select()` / `deselect()` for
 * the group's SelectionController to drive, and delegates form value + reset to
 * FieldAssociationController exactly as every other field in this repo does.
 */
class MyRadio extends LitElement {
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
            outline: 2px solid #2680eb;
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
        :host([checked]) .dot { border-color: #2680eb; }
        :host([checked]) .dot::after {
            content: '';
            position: absolute;
            inset: 3px;
            border-radius: 50%;
            background: #2680eb;
        }
        @media (prefers-color-scheme: dark) {
            .dot { background: #333; border-color: #aaa; }
            :host([checked]) .dot { border-color: #6baaff; }
            :host([checked]) .dot::after { background: #6baaff; }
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
    }

    /** Driven by the group's SelectionController — do not call directly. */
    select() {
        this.checked = true;
        this.#internals.ariaChecked = 'true';
        this.#fieldAssoc.setValue(this.disabled ? null : this.value);
    }

    /** Driven by the group's SelectionController — do not call directly. */
    deselect() {
        this.checked = false;
        this.#internals.ariaChecked = 'false';
        this.#fieldAssoc.setValue(null);
    }

    /** Restore this radio's own default; the group re-syncs its cache after reset. */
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
        // Accessible name from the slotted label text. PoC shortcut — a
        // production radio would point internals.ariaLabelledByElements at the
        // slotted label element (the sanctioned cross-root pattern in this repo).
        const label = this.textContent.trim();
        if (label) this.#internals.ariaLabel = label;
        this.#internals.ariaChecked  = String(this.checked);
        this.#internals.ariaDisabled = String(this.disabled);
    }

    render() {
        return html`<span class="dot" aria-hidden="true"></span><span class="label"><slot></slot></span>`;
    }
}

customElements.define('my-radio', MyRadio);
