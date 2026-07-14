import { LitElement, html, css } from 'https://esm.run/lit@3';
import { RadioGroupController } from './radio-group-controller.js';

/**
 * <my-radiogroup> — thin host for the extracted `RadioGroupController`.
 *
 * All coordination (sibling discovery, mutual exclusion, roving tabindex,
 * arrow-key selection-follows-focus, name propagation, coordinated reset) lives
 * in `radio-group-controller.js`. See that file for the composition and the
 * README's `RadioGroupController` section for the architecture rationale.
 */
class MyRadioGroup extends LitElement {
    static properties = {
        name:  { type: String, reflect: true },
        value: { type: String },
    };

    static styles = css`
        :host { display: block; }
        .group { display: grid; gap: 0.25rem; }
    `;

    #internals = this.attachInternals();
    #group;

    constructor() {
        super();
        this.name = '';
        this.value = '';
        this.#internals.role = 'radiogroup';

        this.#group = new RadioGroupController(this, {
            getItems: () => this.#radios,
            getName:  () => this.name,
            onValueChange: (value) => {
                if (value !== this.value) {
                    this.value = value;
                    this.dispatchEvent(new Event('change', { bubbles: true }));
                }
            },
        });
    }

    get #radios() {
        const slot = this.renderRoot?.querySelector('slot');
        if (!slot) return [];
        return slot
            .assignedElements()
            .filter((el) => el.localName === 'my-radio');
    }

    connectedCallback() {
        super.connectedCallback();
        this.#group.connect(this.closest('form'));
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.#group.disconnect();
    }

    firstUpdated() {
        const slot = this.renderRoot.querySelector('slot');
        slot.addEventListener('slotchange', () => this.#group.refresh());
        this.#group.refresh();
    }

    render() {
        return html`<div class="group"><slot></slot></div>`;
    }
}

customElements.define('my-radiogroup', MyRadioGroup);
