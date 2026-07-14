import { LitElement, html, css } from 'https://esm.run/lit@3';
import { LiveSelectionController } from './vendor/swc-controllers/live-selection-controller.js';
import {
    FocusgroupNavigationController,
    focusgroupNavigationActiveChange,
} from './vendor/swc-controllers/focusgroup-navigation-controller.js';
import { SlotAttributePropagationController } from './vendor/swc-controllers/slot-attribute-propagation-controller.js';

/**
 * <my-radiogroup-live> — EXPERIMENT: the same coordination as `<my-radiogroup>`,
 * but with `SelectionController` swapped for `LiveSelectionController`
 * (adobe/spectrum-web-components — 2nd-gen/packages/core/controllers/live-selection-controller,
 * merged to main) to test the README's claim that it is the wrong fit for a
 * radio group. Kept side by side with `my-radiogroup.js` / `my-radio.js` (the
 * recommended pair) rather than behind a flag, so the two architectures are
 * easy to diff.
 *
 * What had to change to make LiveSelectionController fit at all (see
 * `my-radio-live.js` for the item side):
 *
 *   • No centralized click/keydown activation. `LiveSelectionController` only
 *     *reacts* to an item that already selected itself — it never decides who
 *     gets selected. Each `<my-radio-live>` now owns its own click/Enter/Space
 *     handling and its own disabled-eligibility check.
 *   • No selection query API. There is no `getSelectedItems()` /
 *     `isSelected()` — this group re-derives `value` by scanning `#radios` for
 *     `.checked` after every change, instead of asking a controller.
 *   • No `setSelectedItem()`. Arrow-key selection-follows-focus calls
 *     `activeElement.select()` on the radio directly instead of going through
 *     the selection controller.
 *   • No cache to resync. Coordinated reset just calls `refresh()` (dedupe any
 *     double-checked state) and re-derives `value` from the DOM — actually
 *     *simpler* than the recommended variant's `setSelectedItem(checked, {silent:true})`
 *     resync, because there is no cache that could have drifted from the DOM
 *     in the first place.
 *
 * What did NOT get simpler: activation and eligibility moved out of one
 * controller and into every item, which is more code, not less, and is
 * exactly the tradeoff the README's `LiveSelectionController` section predicts
 * for "the host is the single source of truth" cases like a radio group.
 */
class MyRadioGroupLive extends LitElement {
    static properties = {
        name:  { type: String, reflect: true },
        value: { type: String },
    };

    static styles = css`
        :host { display: block; }
        .group { display: grid; gap: 0.25rem; }
    `;

    #internals = this.attachInternals();
    #defaultInitialized = false;
    #ownerForm = null;

    #selection = new LiveSelectionController(this, {
        getItems: () => this.#radios,
        readSelected: (radio) => radio.checked,
        deselect: (radio) => radio.deselect(),
        observeEvent: 'my-radio-select',
        mode: 'single',
    });

    #focus = new FocusgroupNavigationController(this, {
        getItems: () => this.#radios,
        direction: 'vertical',
        wrap: true,
        skipDisabled: true,
    });

    #namePropagation = new SlotAttributePropagationController(this, {
        attribute: 'name',
        getValue: () => this.name,
        selector: 'my-radio-live',
    });

    constructor() {
        super();
        this.name = '';
        this.value = '';
        this.#internals.role = 'radiogroup';
    }

    get #radios() {
        const slot = this.renderRoot?.querySelector('slot');
        if (!slot) return [];
        return slot
            .assignedElements()
            .filter((el) => el.localName === 'my-radio-live');
    }

    connectedCallback() {
        super.connectedCallback();
        this.addEventListener('my-radio-select', this.#onRadioSelect);
        this.addEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
        this.#ownerForm = this.closest('form');
        this.#ownerForm?.addEventListener('reset', this.#onFormReset);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeEventListener('my-radio-select', this.#onRadioSelect);
        this.removeEventListener(focusgroupNavigationActiveChange, this.#onActiveChange);
        this.#ownerForm?.removeEventListener('reset', this.#onFormReset);
        this.#ownerForm = null;
    }

    firstUpdated() {
        const slot = this.renderRoot.querySelector('slot');
        slot.addEventListener('slotchange', () => {
            this.#namePropagation.propagate();
            this.#selection.refresh();
            this.#focus.refresh();
            this.#initDefault();
            this.#syncActiveToSelection();
            this.#syncValueFromDom();
        });
        this.#namePropagation.propagate();
        this.#initDefault();
        this.#syncActiveToSelection();
        this.#syncValueFromDom();
    }

    #syncActiveToSelection() {
        const sel = this.#radios.find((r) => r.checked);
        if (sel) this.#focus.setActiveItem(sel);
    }

    #syncValueFromDom() {
        const sel = this.#radios.find((r) => r.checked);
        const next = sel ? sel.value : '';
        if (next !== this.value) {
            this.value = next;
            this.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    // No setSelectedItem() to call — LiveSelectionController exposes no
    // imperative selection API, so the group drives the radio directly.
    #onActiveChange = (event) => {
        const { activeElement, source } = event.detail;
        if (activeElement && source === 'keyboard' && !activeElement.checked) {
            activeElement.select();
        }
    };

    // The radio that just selected itself already flipped its own state
    // synchronously (see my-radio-live.js#select); LiveSelectionController's
    // sibling deselect is deferred one microtask, but reading `value` off the
    // event target directly needs no wait.
    #onRadioSelect = (event) => {
        const target = event.composedPath()[0];
        if (!(target instanceof HTMLElement) || !this.#radios.includes(target)) return;
        this.#focus.setActiveItem(target);
        if (target.value !== this.value) {
            this.value = target.value;
            this.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    // Honor an initial `checked` radio as the group default. Unlike the
    // recommended variant, there is no cache to seed — refresh() just dedupes
    // if more than one radio started `checked`.
    #initDefault() {
        if (this.#defaultInitialized) return;
        this.#defaultInitialized = true;
        this.#selection.refresh();
        const def = this.#radios.find((r) => r.checked);
        if (def) this.#focus.setActiveItem(def);
    }

    // After the form reset settles (radios have run formResetCallback), dedupe
    // any invalid multi-checked state and re-derive `value` from the DOM.
    #onFormReset = () => queueMicrotask(() => {
        this.#selection.refresh();
        this.#syncActiveToSelection();
        this.#syncValueFromDom();
    });

    render() {
        return html`<div class="group"><slot></slot></div>`;
    }
}

customElements.define('my-radiogroup-live', MyRadioGroupLive);
