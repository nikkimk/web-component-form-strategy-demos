/**
 * form-field-base.js
 *
 * Barrel + shared view helpers for the host-role demo family. Components import
 * everything they need from here: the two ARIA controllers, the ref
 * utilities/watchers, a shadow label/help markup helper, the platform-support
 * banner, and a small logger that writes resolved refs into each demo's
 * `<pre data-aria-log>` panel.
 */

export * from './aria-ref-utils.js';
export * from './field-ref-watchers.js';
export { SplitSurfaceAriaController } from './split-surface-aria-controller.js';
export { SlottedFieldAriaController } from './slotted-field-aria-controller.js';

import {
    SUPPORTS_HOST_ELEMENT_REFS,
    SUPPORTS_INTERNALS_ELEMENT_REFS,
    SUPPORTS_INTERNALS_CONTROLS,
    SUPPORTS_ACTIVE_DESCENDANT_ELEMENT,
    describeRef,
} from './aria-ref-utils.js';

/**
 * Shadow DOM markup for the label + help containers. Each is a component-owned
 * span with an inner named slot, so the app author supplies only the text. The
 * span (not the slotted text node) is what the field references, keeping the
 * ID target inside the shadow root.
 */
export function shadowLabelHelpMarkup({
    labelSlot = 'label',
    helpSlot = 'help-text',
    labelDefault = '',
    helpDefault = '',
} = {}) {
    return `
        <span class="field-label" part="label"><slot name="${labelSlot}">${labelDefault}</slot></span>
        <span class="field-help" part="help"><slot name="${helpSlot}">${helpDefault}</slot></span>
    `;
}

/** Render the "Platform support" banner at the top of each demo page. */
export function renderSupportStatus(el) {
    if (!el) return;
    const rows = [
        ['Element.ariaLabelledByElements', SUPPORTS_HOST_ELEMENT_REFS, 'host → light DOM label/help'],
        ['ElementInternals.ariaLabelledByElements', SUPPORTS_INTERNALS_ELEMENT_REFS, 'host → its own shadow DOM label/help'],
        ['ElementInternals.ariaControlsElements', SUPPORTS_INTERNALS_CONTROLS, 'host combobox → shadow listbox'],
        ['Element.ariaActiveDescendantElement', SUPPORTS_ACTIVE_DESCENDANT_ELEMENT, 'combobox → active option'],
    ];
    el.innerHTML = `
        <strong>Platform support</strong>
        <ul style="margin: 0.5rem 0 0; padding-left: 1.25rem;">
            ${rows
                .map(
                    ([api, ok, note]) =>
                        `<li>${ok ? '✅' : '⚠️'} <code>${api}</code> — ${note}${ok ? '' : ' <em>(text-mirror fallback in use)</em>'}</li>`
                )
                .join('')}
        </ul>
    `;
}

/**
 * Write the currently-resolved ARIA references into the demo's log panel.
 * The panel is matched to the component by a shared `data-aria-log` value.
 */
export function logAriaRefs(host, { role, labelElements = [], descriptionElements = [], controls = [], activeDescendant = undefined } = {}) {
    const key = host.getAttribute('data-aria-log');
    if (!key) return;
    const pre = document.querySelector(`pre.log[data-aria-log="${key}"]`);
    if (!pre) return;

    const list = (els) => (els.length ? els.map(describeRef).join('\n           ') : '(none)');
    const lines = [
        `role:      ${role ?? '(none)'} (on host via ElementInternals)`,
        `labelled:  ${list(labelElements)}`,
        `described: ${list(descriptionElements)}`,
    ];
    if (controls.length) lines.push(`controls:  ${list(controls)}`);
    if (activeDescendant !== undefined) {
        lines.push(`active:    ${activeDescendant ? describeRef(activeDescendant) : '(none)'}`);
    }
    pre.textContent = lines.join('\n');
}
