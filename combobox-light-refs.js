/**
 * <combobox-light-refs>
 *
 * Host-role combobox labelled by **page-level** (light DOM) elements named with
 * `label-target` / `help-target`. Identical interaction model to
 * <combobox-shadow-refs>, but the label/help targets live in the light tree, so
 * they are wired through `host.ariaLabelledByElements` / `ariaDescribedByElements`
 * rather than internals. The shadow listbox is still reached via
 * `internals.ariaControlsElements`.
 */
import {
    SplitSurfaceAriaController,
    resolveLightFieldRefs,
    logAriaRefs,
    ensureId,
    SUPPORTS_ACTIVE_DESCENDANT_ELEMENT,
} from './form-field-base.js';

class ComboboxLightRefs extends HTMLElement {
    #internals;
    #ariaController;
    #triggerEl;
    #listboxEl;
    #valueEl;
    #options = [];
    #open = false;
    #activeIndex = -1;

    constructor() {
        super();
        this.#internals = this.attachInternals();
        this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="combobox-field">
                <div class="combobox-trigger" part="trigger">
                    <span class="combobox-value" part="value">Select an option</span>
                    <span class="combobox-chevron" aria-hidden="true">&#9662;</span>
                </div>
                <ul class="combobox-listbox" role="listbox" part="listbox" hidden>
                    <slot name="option"></slot>
                </ul>
            </div>
        `;
        this.#triggerEl = this.shadowRoot.querySelector('.combobox-trigger');
        this.#listboxEl = this.shadowRoot.querySelector('.combobox-listbox');
        this.#valueEl = this.shadowRoot.querySelector('.combobox-value');

        this.#internals.ariaHasPopup = 'listbox';
        this.#internals.ariaExpanded = 'false';

        this.#ariaController = new SplitSurfaceAriaController({
            host: this,
            internals: this.#internals,
            role: 'combobox',
            controls: [this.#listboxEl],
            resolveRefs: () => resolveLightFieldRefs(this),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();

        const optionSlot = this.shadowRoot.querySelector('slot[name="option"]');
        optionSlot.addEventListener('slotchange', () => this.#collectOptions(optionSlot));
        this.#collectOptions(optionSlot);

        this.addEventListener('keydown', this.#onKeyDown);
        this.#triggerEl.addEventListener('click', this.#onTriggerClick);
        document.addEventListener('click', this.#onDocumentClick);
    }

    disconnectedCallback() {
        this.#ariaController?.disconnect();
        this.removeEventListener('keydown', this.#onKeyDown);
        this.#triggerEl?.removeEventListener('click', this.#onTriggerClick);
        document.removeEventListener('click', this.#onDocumentClick);
        this.#options.forEach((o) => o.removeEventListener('click', this.#onOptionClick));
    }

    #collectOptions(slot) {
        this.#options.forEach((o) => o.removeEventListener('click', this.#onOptionClick));
        this.#options = slot.assignedElements({ flatten: true }).filter((el) => el.tagName === 'LI');
        this.#options.forEach((o) => {
            o.setAttribute('role', 'option');
            if (!o.hasAttribute('aria-selected')) o.setAttribute('aria-selected', 'false');
            o.addEventListener('click', this.#onOptionClick);
        });
        this.#afterSync();
    }

    #setExpanded(open) {
        this.#open = open;
        this.#internals.ariaExpanded = String(open);
        this.#listboxEl.hidden = !open;
        if (!open) {
            this.#activeIndex = -1;
            this.#clearActive();
        } else {
            const selected = this.#options.findIndex((o) => o.getAttribute('aria-selected') === 'true');
            this.#activateOption(selected >= 0 ? selected : 0);
        }
    }

    #activateOption(index) {
        if (index < 0 || index >= this.#options.length) return;
        this.#activeIndex = index;
        const active = this.#options[index];
        this.#options.forEach((o, i) => o.classList.toggle('is-active', i === index));
        active.scrollIntoView({ block: 'nearest' });
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) this.ariaActiveDescendantElement = active;
        else this.setAttribute('aria-activedescendant', ensureId(active, 'option'));
        this.#afterSync();
    }

    #clearActive() {
        this.#options.forEach((o) => o.classList.remove('is-active'));
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) this.ariaActiveDescendantElement = null;
        else this.removeAttribute('aria-activedescendant');
        this.#afterSync();
    }

    #selectOption(index) {
        const option = this.#options[index];
        if (!option) return;
        this.#options.forEach((o) => o.setAttribute('aria-selected', 'false'));
        option.setAttribute('aria-selected', 'true');
        this.#valueEl.textContent = option.textContent.trim();
        this.#setExpanded(false);
        this.focus();
    }

    #onKeyDown = (event) => {
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                this.#open
                    ? this.#activateOption(Math.min(this.#activeIndex + 1, this.#options.length - 1))
                    : this.#setExpanded(true);
                break;
            case 'ArrowUp':
                event.preventDefault();
                this.#open ? this.#activateOption(Math.max(this.#activeIndex - 1, 0)) : this.#setExpanded(true);
                break;
            case 'Enter':
            case ' ':
            case 'Spacebar':
                event.preventDefault();
                this.#open && this.#activeIndex >= 0
                    ? this.#selectOption(this.#activeIndex)
                    : this.#setExpanded(!this.#open);
                break;
            case 'Escape':
                event.preventDefault();
                this.#setExpanded(false);
                break;
            case 'Home':
                if (this.#open) {
                    event.preventDefault();
                    this.#activateOption(0);
                }
                break;
            case 'End':
                if (this.#open) {
                    event.preventDefault();
                    this.#activateOption(this.#options.length - 1);
                }
                break;
        }
    };

    #onTriggerClick = (event) => {
        event.stopPropagation();
        this.focus();
        this.#setExpanded(!this.#open);
    };

    #onOptionClick = (event) => {
        event.stopPropagation();
        const index = this.#options.indexOf(event.currentTarget);
        if (index >= 0) this.#selectOption(index);
    };

    #onDocumentClick = (event) => {
        if (this.#open && !event.composedPath().includes(this)) this.#setExpanded(false);
    };

    #afterSync() {
        const active = this.#activeIndex >= 0 ? this.#options[this.#activeIndex] : null;
        logAriaRefs(this, {
            role: 'combobox',
            ...this.#ariaController.getRefs(),
            controls: [this.#listboxEl],
            activeDescendant: active,
        });
    }
}

customElements.define('combobox-light-refs', ComboboxLightRefs);
