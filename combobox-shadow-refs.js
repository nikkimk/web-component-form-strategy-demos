/**
 * <combobox-shadow-refs>
 *
 * Host-role combobox with a shadow-DOM label/help. `role="combobox"` and the
 * expanded/haspopup state live on the host via ElementInternals. The label and
 * help containers are component-owned shadow spans wrapping named slots, wired
 * with `internals.ariaLabelledByElements` / `ariaDescribedByElements`.
 *
 * Cross-root wiring highlights:
 *   - The listbox lives in the shadow DOM → `internals.ariaControlsElements`
 *     (a host IDREF cannot reach into the shadow root).
 *   - Options are slotted light-DOM `<li>` → the active option is same-tree with
 *     the host, so `host.ariaActiveDescendantElement` points at it directly.
 */
import {
    SplitSurfaceAriaController,
    resolveSplitSurfaceFieldRefs,
    watchSlottedFieldRefs,
    logAriaRefs,
    ensureId,
    flattenedText,
    SUPPORTS_ACTIVE_DESCENDANT_ELEMENT,
} from './form-field-base.js';

class ComboboxShadowRefs extends HTMLElement {
    #internals;
    #ariaController;
    #labelEl;
    #helpEl;
    #triggerEl;
    #listboxEl;
    #valueEl;
    #options = [];
    #open = false;
    #activeIndex = -1;
    #unwatch = () => {};

    constructor() {
        super();
        this.#internals = this.attachInternals();
        this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="./styles.css" />
            <div class="combobox-field">
                <span class="field-label" part="label"><slot name="label"></slot></span>
                <div class="combobox-trigger" part="trigger">
                    <span class="combobox-value" part="value">Select an option</span>
                    <span class="combobox-chevron" aria-hidden="true">&#9662;</span>
                </div>
                <ul class="combobox-listbox" role="listbox" part="listbox" hidden>
                    <slot name="option"></slot>
                </ul>
                <span class="field-help" part="help"><slot name="help-text"></slot></span>
            </div>
        `;
        this.#labelEl = this.shadowRoot.querySelector('.field-label');
        this.#helpEl = this.shadowRoot.querySelector('.field-help');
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
            resolveRefs: () =>
                resolveSplitSurfaceFieldRefs(this, {
                    shadowLabelElements: flattenedText(this.#labelEl) ? [this.#labelEl] : [],
                    shadowDescriptionElements: flattenedText(this.#helpEl) ? [this.#helpEl] : [],
                }),
            onSync: () => this.#afterSync(),
        });
        this.#ariaController.connect();
        this.#unwatch = watchSlottedFieldRefs(this, () => this.#ariaController.resync());

        const optionSlot = this.shadowRoot.querySelector('slot[name="option"]');
        optionSlot.addEventListener('slotchange', () => this.#collectOptions(optionSlot));
        this.#collectOptions(optionSlot);

        this.addEventListener('keydown', this.#onKeyDown);
        this.#triggerEl.addEventListener('click', this.#onTriggerClick);
        document.addEventListener('click', this.#onDocumentClick);
    }

    disconnectedCallback() {
        this.#unwatch();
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
        // The option is a slotted light-DOM element, same tree as the host, so
        // the host references it directly.
        if (SUPPORTS_ACTIVE_DESCENDANT_ELEMENT) {
            this.ariaActiveDescendantElement = active;
        } else {
            this.setAttribute('aria-activedescendant', ensureId(active, 'option'));
        }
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
        this.#labelEl.hidden = !flattenedText(this.#labelEl);
        this.#helpEl.hidden = !flattenedText(this.#helpEl);
        const active = this.#activeIndex >= 0 ? this.#options[this.#activeIndex] : null;
        logAriaRefs(this, {
            role: 'combobox',
            ...this.#ariaController.getRefs(),
            controls: [this.#listboxEl],
            activeDescendant: active,
        });
    }
}

customElements.define('combobox-shadow-refs', ComboboxShadowRefs);
