import { LabellingController, LABELLING_DEBUG_HTML, applyLabellingDebug } from './labelling-controller.js';

class CheckboxHybrid extends HTMLElement {
    #labelling = new LabellingController({ onUpdate: () => this.#updateDebug() });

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
                <span id="label" class="field-label" hidden><slot name="label"></slot></span>
                <div class="checkbox-native-surface">
                    <input id="role" type="checkbox" class="checkbox-input-native" part="input" />
                </div>
                <span id="description" class="field-help" hidden><slot name="description"></slot></span>
                <div class="debug" part="debug">
                    <p class="debug-heading">Debug</p>
                    <dl class="debug-list">${LABELLING_DEBUG_HTML}</dl>
                </div>
            </div>
        `;
        this.#labelling.connect(this.shadowRoot);
    }

    #updateDebug() {
        applyLabellingDebug(this.shadowRoot, this.#labelling.debugInfo);
    }
}

customElements.define('checkbox-hybrid', CheckboxHybrid);
