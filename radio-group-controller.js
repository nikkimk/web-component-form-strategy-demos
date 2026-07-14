import { SelectionController } from './vendor/swc-controllers/selection-controller.js';
import {
    FocusgroupNavigationController,
    focusgroupNavigationActiveChange,
} from './vendor/swc-controllers/focusgroup-navigation-controller.js';
import { SlotAttributePropagationController } from './vendor/swc-controllers/slot-attribute-propagation-controller.js';

/**
 * `RadioGroupController` — the composition named in the README's
 * "`RadioGroupController` (proposed)" section, extracted into a single reusable
 * class. This is not a new primitive; it wires three existing Lit
 * `ReactiveController`s:
 *
 *   • `SelectionController`  (adobe/spectrum-web-components#6487) — sibling
 *     discovery + mutual exclusion (`mode: 'single'`) + click/Enter/Space
 *     activation. Cache-authoritative: the group, not the radios, is the
 *     source of truth for "which one is selected" — see the README's
 *     `LiveSelectionController` write-up for why that authority model is what
 *     makes a radio group a different fit than an accordion or menu.
 *   • `FocusgroupNavigationController` (#6494) — roving tabindex + arrow/Home/End.
 *   • `SlotAttributePropagationController` — propagates the group's `name` onto
 *     every slotted `<my-radio>`, replacing hand-rolled slotchange bookkeeping.
 *
 * The crux (form correctness) is still the host's job, not this controller's:
 * `selectItem` / `deselectItem` must drive each radio's own
 * `FieldAssociationController` so exactly one radio ever reports a value and
 * `FormData` can never carry two entries for one group. See `my-radio.js`'s
 * `select()` / `deselect()`.
 *
 * Interaction model: selection follows focus for KEYBOARD moves only (arrows),
 * per the radio APG pattern — distinct from combobox, which decouples an
 * active-descendant highlight from focus. Pointer clicks and Enter/Space are
 * handled by `SelectionController` directly.
 *
 * Usage (see `my-radiogroup.js`):
 *
 * ```js
 * #group = new RadioGroupController(this, {
 *     getItems: () => this.#radios,
 *     getName:  () => this.name,
 *     onValueChange: (value) => { this.value = value; this.dispatchEvent(new Event('change')); },
 * });
 *
 * connectedCallback() { this.#group.connect(this.closest('form')); }
 * disconnectedCallback() { this.#group.disconnect(); }
 * firstUpdated() {
 *     slot.addEventListener('slotchange', () => this.#group.refresh());
 *     this.#group.refresh();
 * }
 * ```
 */
export class RadioGroupController {
    #host;
    #getItems;
    #onValueChange;
    #selection;
    #focus;
    #namePropagation;
    #defaultInitialized = false;
    #ownerForm = null;

    /**
     * @param {import('lit').ReactiveElement} host
     * @param {object} options
     * @param {() => HTMLElement[]} options.getItems - Returns the current slotted `<my-radio>` children.
     * @param {() => string} options.getName - Returns the group's current `name` to propagate to radios.
     * @param {(value: string) => void} options.onValueChange - Called whenever the resolved selected value changes.
     * @param {'vertical' | 'horizontal' | 'both'} [options.direction] - Arrow-key axis. Defaults to `'vertical'`.
     * @param {boolean} [options.wrap] - Whether arrow navigation wraps past the ends. Defaults to `true`.
     */
    constructor(host, options) {
        this.#host = host;
        this.#getItems = options.getItems;
        this.#onValueChange = options.onValueChange ?? (() => {});

        this.#selection = new SelectionController(host, {
            getItems: this.#getItems,
            mode: 'single',
            keydownActivation: true, // Enter / Space selects the focused radio
            selectItem: (radio) => radio.select(),
            deselectItem: (radio) => radio.deselect(),
            onSelectionChange: ({ selectedItems }) => {
                const sel = selectedItems[0] ?? null;
                // Keep the roving tab stop on the current selection.
                if (sel) this.#focus?.setActiveItem(sel);
                this.#onValueChange(sel ? sel.value : '');
            },
        });

        this.#focus = new FocusgroupNavigationController(host, {
            getItems: this.#getItems,
            direction: options.direction ?? 'vertical',
            wrap: options.wrap ?? true,
            skipDisabled: true,
        });

        this.#namePropagation = new SlotAttributePropagationController(host, {
            attribute: 'name',
            getValue: options.getName,
            selector: 'my-radio',
        });

        host.addEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
    }

    /**
     * Wire coordinated reset: each `<my-radio>` restores its own default via
     * `formResetCallback`, but the group must resync `SelectionController`'s cache
     * to the post-reset DOM so it stays authoritative. The group is not itself
     * form-associated, so it observes the owning form's `reset` event directly.
     *
     * @param {HTMLFormElement | null} ownerForm
     */
    connect(ownerForm) {
        this.#ownerForm = ownerForm ?? null;
        this.#ownerForm?.addEventListener('reset', this.#onFormReset);
    }

    disconnect() {
        this.#host.removeEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
        this.#ownerForm?.removeEventListener('reset', this.#onFormReset);
        this.#ownerForm = null;
    }

    /**
     * Re-syncs everything that depends on the current slotted item list: name
     * propagation, the selection cache, roving tabindex, the initial default
     * selection (once), and the roving tab stop. Call once after first render
     * and again on every `slotchange`.
     */
    refresh() {
        this.#namePropagation.propagate();
        this.#selection.refresh();
        this.#focus.refresh();
        this.#initDefault();
        this.#syncActiveToSelection();
    }

    /** The currently selected radio's value, or `''` if none is selected. */
    get value() {
        const sel = this.#selection.getSelectedItems()[0];
        return sel ? sel.value : '';
    }

    // Park the roving tab stop on the current selection so Tab enters the group
    // at the checked radio (APG). Runs after focusgroup.refresh(), which would
    // otherwise re-park to the first item.
    #syncActiveToSelection() {
        const sel = this.#selection.getSelectedItems()[0];
        if (sel) this.#focus.setActiveItem(sel);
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
        const def = this.#getItems().find((r) => r.defaultChecked);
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
        const checked = this.#getItems().find((r) => r.checked) ?? null;
        this.#selection.setSelectedItem(checked, { silent: true });
        this.#onValueChange(checked ? checked.value : '');
        this.#syncActiveToSelection();
    });
}
