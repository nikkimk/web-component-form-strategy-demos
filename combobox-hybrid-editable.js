import { LabellingController, LABELLING_DEBUG_HTML, applyLabellingDebug } from './labelling-controller.js';

const SUPPORTS_ACTIVE_DESCENDANT_ELEMENT = 'ariaActiveDescendantElement' in Element.prototype;

// Editable combobox with list autocomplete (APG pattern:
// https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/),
// extended to accept slotted role="group" option groups the same way
// combobox-hybrid.js does. Unlike that select-only combobox, the role
// lives on a real <input> (a labelable, editable control), so typing
// filters the option list by prefix match instead of toggling a fixed list.
class ComboboxHybridEditable extends HTMLElement {
    #labelling   = new LabellingController({ onUpdate: () => this.#updateDebug() });
    #inputEl     = null;
    #listboxEl   = null;
    #options     = [];
    #groups      = [];
    #open        = false;
    #activeIndex = -1; // -1 = no option highlighted; visual focus stays in the textbox

    constructor() { super(); this.attachShadow({ mode: 'open', delegatesFocus: true }); }

    static get observedAttributes() { return ['accessible-labelledby', 'accessible-describedby']; }
    attributeChangedCallback(name, _, val) {
        if (name === 'accessible-labelledby')  this.accessibleLabelledby  = val ?? '';
        if (name === 'accessible-describedby') this.accessibleDescribedby = val ?? '';
    }

    get accessibleLabelledby()  { return this.#labelling.accessibleLabelledby; }
    get accessibleDescribedby() { return this.#labelling.accessibleDescribedby; }
    set accessibleLabelledby(val)  { this.#labelling.accessibleLabelledby  = val; }
    set accessibleDescribedby(val) { this.#labelling.accessibleDescribedby = val; }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="field-host">
                <label id="label" for="role" class="field-label" hidden><slot name="label"></slot></label>
                <input
                    id="role"
                    type="text"
                    class="combobox-editable-input"
                    part="input"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded="false"
                    aria-controls="listbox"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="Type to filter&hellip;"
                />
                <ul id="listbox" class="combobox-listbox" role="listbox" part="listbox" hidden>
                    <slot name="options"></slot>
                </ul>
                <span id="description" class="field-help" hidden><slot name="description"></slot></span>
                <div class="debug" part="debug">
                    <p class="debug-heading">Debug</p>
                    <dl class="debug-list">
                        ${LABELLING_DEBUG_HTML}
                        <dt>aria-controls</dt><dd id="db-controls"></dd>
                        <dt>aria-expanded</dt><dd id="db-expanded"></dd>
                        <dt>aria-autocomplete</dt><dd id="db-autocomplete"></dd>
                        <dt>Visible options</dt><dd id="db-visible"></dd>
                        <dt>Active descendant</dt><dd id="db-active"></dd>
                    </dl>
                </div>
            </div>
        `;

        this.#inputEl   = this.shadowRoot.querySelector('#role');
        this.#listboxEl = this.shadowRoot.querySelector('#listbox');

        const optionSlot = this.shadowRoot.querySelector('slot[name="options"]');
        optionSlot?.addEventListener('slotchange', () => this.#collectOptions(optionSlot));

        this.#inputEl.addEventListener('input',   this.#onInput);
        this.#inputEl.addEventListener('keydown', this.#onKeyDown);
        this.#inputEl.addEventListener('click',   this.#onInputClick);
        document.addEventListener('click', this.#onDocumentClick);

        this.#labelling.connect(this.shadowRoot);
    }

    disconnectedCallback() {
        this.#inputEl?.removeEventListener('input',   this.#onInput);
        this.#inputEl?.removeEventListener('keydown', this.#onKeyDown);
        this.#inputEl?.removeEventListener('click',   this.#onInputClick);
        document.removeEventListener('click', this.#onDocumentClick);
        this.#options.forEach(o => o.removeEventListener('click', this.#onOptionClick));
    }

    // Top-level slotted children are either options themselves, or
    // role="group" wrappers whose descendant options get flattened into
    // the same navigable list (see combobox-hybrid.js for the non-editable
    // counterpart of this flattening).
    #collectOptions(optionSlot) {
        this.#options.forEach(o => o.removeEventListener('click', this.#onOptionClick));
        const assigned = optionSlot.assignedElements();
        this.#groups = assigned.filter(el => el.getAttribute('role') === 'group');
        this.#options = assigned.flatMap(el => {
            if (el.getAttribute('role') === 'option') return [el];
            if (el.getAttribute('role') === 'group') return [...el.querySelectorAll('[role="option"]')];
            return [];
        });
        this.#options.forEach(o => o.addEventListener('click', this.#onOptionClick));
        this.#applyFilter(this.#inputEl?.value ?? '');
    }

    // Prefix match, same as the APG reference implementation's filter().
    #applyFilter(query) {
        const q = query.trim().toLowerCase();
        for (const option of this.#options) {
            option.hidden = q.length > 0 && !option.textContent.trim().toLowerCase().startsWith(q);
        }
        // A group with no visible options hides itself (and its label) too.
        for (const group of this.#groups) {
            group.hidden = [...group.querySelectorAll('[role="option"]')].every(o => o.hidden);
        }
        this.#updateDebug();
    }

    #visibleOptions() { return this.#options.filter(o => !o.hidden); }

    #activeVisibleIndex() {
        if (this.#activeIndex < 0) return -1;
        return this.#visibleOptions().indexOf(this.#options[this.#activeIndex]);
    }

    #setOpen(open) {
        this.#open = open;
        this.#inputEl.setAttribute('aria-expanded', String(open));
        this.#listboxEl.hidden = !open;
        if (!open) this.#clearActive();
    }

    #activateVisible(index) {
        const visible = this.#visibleOptions();
        if (index < 0 || index >= visible.length) return;
        const active = visible[index];
        this.#activeIndex = this.#options.indexOf(active);
        this.#options.forEach(o => o.classList.remove('is-active'));
        active.classList.add('is-active');
        active.scrollIntoView({ block: 'nearest' });
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) {
            this.#inputEl.ariaActiveDescendantElement = active;
        } else {
            if (!active.id) active.id = `cbxe-opt-${crypto.randomUUID()}`;
            this.#inputEl.setAttribute('aria-activedescendant', active.id);
        }
        this.#updateDebug();
    }

    #clearActive() {
        this.#activeIndex = -1;
        this.#options.forEach(o => o.classList.remove('is-active'));
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) {
            this.#inputEl.ariaActiveDescendantElement = null;
        } else {
            this.#inputEl.removeAttribute('aria-activedescendant');
        }
        this.#updateDebug();
    }

    #commit(option) {
        this.#inputEl.value = option.textContent.trim();
        this.#setOpen(false);
        this.#inputEl.focus();
    }

    #onInput = () => {
        this.#applyFilter(this.#inputEl.value);
        this.#clearActive();
        this.#setOpen(this.#visibleOptions().length > 0);
    };

    #onInputClick = event => {
        event.stopPropagation();
        if (!this.#open) this.#setOpen(this.#visibleOptions().length > 0);
    };

    #onKeyDown = event => {
        const visible = this.#visibleOptions();
        switch (event.key) {
            case 'ArrowDown': {
                event.preventDefault();
                if (!this.#open) { this.#setOpen(visible.length > 0); this.#activateVisible(0); break; }
                this.#activateVisible(Math.min(this.#activeVisibleIndex() + 1, visible.length - 1));
                break;
            }
            case 'ArrowUp': {
                event.preventDefault();
                if (!this.#open) { this.#setOpen(visible.length > 0); this.#activateVisible(visible.length - 1); break; }
                const cur = this.#activeVisibleIndex();
                if (cur <= 0) { this.#clearActive(); break; }
                this.#activateVisible(cur - 1);
                break;
            }
            case 'Enter':
                if (this.#open && this.#activeIndex >= 0) {
                    event.preventDefault();
                    this.#commit(this.#options[this.#activeIndex]);
                }
                break;
            case 'Escape':
                if (this.#open) { event.preventDefault(); this.#setOpen(false); }
                else if (this.#inputEl.value) { event.preventDefault(); this.#inputEl.value = ''; this.#applyFilter(''); }
                break;
        }
    };

    #onOptionClick  = event => { event.stopPropagation(); this.#commit(event.currentTarget); };
    #onDocumentClick = event => { if (this.#open && !event.composedPath().includes(this)) this.#setOpen(false); };

    #updateDebug() {
        applyLabellingDebug(this.shadowRoot, this.#labelling.debugInfo);
        const set = (sel, val) => { const el = this.shadowRoot.querySelector(sel); if (el) el.textContent = val; };
        const i = this.#inputEl;
        set('#db-controls', i?.getAttribute('aria-controls') ?? '');
        set('#db-expanded', i?.getAttribute('aria-expanded') ?? '');
        set('#db-autocomplete', i?.getAttribute('aria-autocomplete') ?? '');
        set('#db-visible', `${this.#visibleOptions().length} / ${this.#options.length}`);
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) {
            const active = i?.ariaActiveDescendantElement;
            set('#db-active', active
                ? `ariaActiveDescendantElement → "${active.textContent.trim()}"`
                : 'ariaActiveDescendantElement → null');
        } else {
            set('#db-active', `aria-activedescendant="${i?.getAttribute('aria-activedescendant') ?? ''}" (fallback)`);
        }
    }
}

customElements.define('combobox-hybrid-editable', ComboboxHybridEditable);
