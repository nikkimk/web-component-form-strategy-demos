import { LitElement, html, css } from 'https://esm.run/lit@3';
import { SelectionController } from './vendor/swc-controllers/selection-controller.js';
import {
    FocusgroupNavigationController,
    focusgroupNavigationActiveChange,
} from './vendor/swc-controllers/focusgroup-navigation-controller.js';

/**
 * <my-radiogroup> — the RadioGroupController composition, made concrete.
 *
 * This is not a new primitive. It wires three existing controllers:
 *   • SelectionController  (adobe/spectrum-web-components#6487) — sibling discovery
 *     + mutual exclusion (mode: 'single') + click/Enter/Space activation.
 *   • FocusgroupNavigationController (#6494) — roving tabindex + arrow/Home/End.
 *   • per-radio FieldAssociationController (this repo) — form value + reset.
 *
 * The crux (form correctness): SelectionController's selectItem / deselectItem
 * hooks drive each <my-radio>'s FieldAssociationController, so exactly one radio
 * ever reports a value and FormData can never carry two entries for one group.
 *
 * Interaction model: selection follows focus for KEYBOARD moves only (arrows),
 * per the radio APG pattern — distinct from combobox, which decouples an
 * active-descendant highlight from focus. Pointer clicks and Enter/Space are
 * handled by SelectionController directly.
 *
 * The SWC controllers are Lit ReactiveControllers; this host is a LitElement so
 * it can consume them as-is (host.addController via ReactiveElement).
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
    #selection;
    #focus;
    #defaultInitialized = false;
    #ownerForm = null;

    constructor() {
        super();
        this.name = '';
        this.value = '';
        this.#internals.role = 'radiogroup';

        this.#selection = new SelectionController(this, {
            getItems: () => this.#radios,
            mode: 'single',
            keydownActivation: true, // Enter / Space selects the focused radio
            selectItem:   (radio) => radio.select(),
            deselectItem: (radio) => radio.deselect(),
            onSelectionChange: ({ selectedItems }) => {
                const sel = selectedItems[0] ?? null;
                const nextValue = sel ? sel.value : '';
                // Keep the roving tab stop on the current selection.
                if (sel) this.#focus?.setActiveItem(sel);
                if (nextValue !== this.value) {
                    this.value = nextValue;
                    this.dispatchEvent(new Event('change', { bubbles: true }));
                }
            },
        });

        this.#focus = new FocusgroupNavigationController(this, {
            getItems: () => this.#radios,
            direction: 'vertical',
            wrap: true,
            skipDisabled: true,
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
        this.addEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
        // Coordinated reset: each <my-radio> restores its own default via
        // formResetCallback, but the group must resync SelectionController's cache
        // to the post-reset DOM so it stays authoritative. The group is not itself
        // form-associated, so it observes the owning form's reset event.
        this.#ownerForm = this.closest('form');
        this.#ownerForm?.addEventListener('reset', this.#onFormReset);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
        this.#ownerForm?.removeEventListener('reset', this.#onFormReset);
        this.#ownerForm = null;
    }

    firstUpdated() {
        const slot = this.renderRoot.querySelector('slot');
        slot.addEventListener('slotchange', () => {
            this.#propagateName();
            this.#selection.refresh();
            this.#focus.refresh();
            this.#initDefault();
            this.#syncActiveToSelection();
        });
        this.#propagateName();
        this.#initDefault();
        this.#syncActiveToSelection();
    }

    // Park the roving tab stop on the current selection so Tab enters the group
    // at the checked radio (APG). Runs after focusgroup.refresh(), which would
    // otherwise re-park to the first item.
    #syncActiveToSelection() {
        const sel = this.#selection.getSelectedItems()[0];
        if (sel) this.#focus.setActiveItem(sel);
    }

    updated(changed) {
        if (changed.has('name')) this.#propagateName();
    }

    // Selection-follows-focus, KEYBOARD only. Ignore 'focus' (Tab/pointer entry —
    // pointer selection is SelectionController's job), 'refresh', 'programmatic'
    // (our own setActiveItem) — this is why we read the event's `source`, which
    // onActiveItemChange doesn't expose.
    #onActiveChange = (event) => {
        const { activeElement, source } = event.detail;
        if (activeElement && source === 'keyboard') {
            this.#selection.setSelectedItem(activeElement);
        }
    };

    // Honor an initial `checked` radio as the group default (silent = no event,
    // no veto) and park the roving tab stop on it so Tab enters at the selection.
    #initDefault() {
        if (this.#defaultInitialized) return;
        const def = this.#radios.find((r) => r.defaultChecked);
        if (def) {
            this.#defaultInitialized = true;
            this.#selection.setSelectedItem(def, { silent: true });
            this.#focus.setActiveItem(def);
        }
    }

    // After the form reset settles (radios have run formResetCallback), resync the
    // selection cache to whatever is actually checked — the default radio, or
    // nothing. `silent` bypasses the single-mode "can't clear" guard and fires no
    // change event.
    #onFormReset = () => queueMicrotask(() => {
        const checked = this.#radios.find((r) => r.checked) ?? null;
        this.#selection.setSelectedItem(checked, { silent: true });
        this.value = checked ? checked.value : '';
        this.#syncActiveToSelection();
    });

    #propagateName() {
        if (!this.name) return;
        for (const radio of this.#radios) radio.setAttribute('name', this.name);
    }

    render() {
        return html`<div class="group"><slot></slot></div>`;
    }
}

customElements.define('my-radiogroup', MyRadioGroup);
