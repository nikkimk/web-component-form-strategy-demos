/**
 * aria-ref-utils.js
 *
 * Small helpers shared by the host-role controllers. The central idea of the
 * "role on the host" strategy is that a single field may point at label /
 * description elements living in *two different trees*:
 *
 *   - Light DOM  → wired with `host.ariaLabelledByElements` (Element reflection)
 *   - Shadow DOM → wired with `internals.ariaLabelledByElements` (ElementInternals)
 *
 * A same-tree `aria-labelledby="id"` IDREF on the host can only ever resolve
 * against the host's own tree (the light DOM / document). It can never reach
 * into the host's shadow root. So shadow-resident targets must be wired through
 * `ElementInternals`, and light-resident targets through the host element.
 * These utilities partition targets by tree and detect platform support.
 */

const HAS_INTERNALS = typeof ElementInternals !== 'undefined';

/** `host.ariaLabelledByElements` — host referencing light DOM siblings. */
export const SUPPORTS_HOST_ELEMENT_REFS = 'ariaLabelledByElements' in Element.prototype;

/** `internals.ariaLabelledByElements` — host referencing its own shadow DOM. */
export const SUPPORTS_INTERNALS_ELEMENT_REFS =
    HAS_INTERNALS && 'ariaLabelledByElements' in ElementInternals.prototype;

/** `internals.ariaControlsElements` — host combobox → shadow listbox. */
export const SUPPORTS_INTERNALS_CONTROLS =
    HAS_INTERNALS && 'ariaControlsElements' in ElementInternals.prototype;

/** `element.ariaActiveDescendantElement` — combobox → active option. */
export const SUPPORTS_ACTIVE_DESCENDANT_ELEMENT =
    'ariaActiveDescendantElement' in Element.prototype;

let idCounter = 0;

/** Give `el` a stable id if it has none, then return it. */
export function ensureId(el, prefix = 'aria-ref') {
    if (el && !el.id) {
        el.id = `${prefix}-${++idCounter}-${Math.random().toString(36).slice(2, 7)}`;
    }
    return el?.id ?? '';
}

/**
 * Split `elements` into those inside `host`'s shadow root versus everything
 * else (the light tree). Shadow targets need `internals`; light targets need
 * the host element.
 */
export function partitionByRoot(host, elements = []) {
    const shadowRoot = host.shadowRoot ?? null;
    const shadow = [];
    const light = [];
    for (const el of elements.filter(Boolean)) {
        if (shadowRoot && el.getRootNode() === shadowRoot) shadow.push(el);
        else light.push(el);
    }
    return { shadow, light };
}

/**
 * The visible text of an element, following slots to their assigned nodes.
 *
 * `element.textContent` on a shadow span wrapping a `<slot>` returns only the
 * slot's *fallback* content — never the projected light-DOM text. Accessible
 * name computation uses the flat tree, so to mirror that text (and to decide
 * whether a container is empty) we must resolve slots to their assigned nodes.
 */
export function flattenedText(el) {
    if (!el) return '';
    const slots = typeof el.querySelectorAll === 'function' ? el.querySelectorAll('slot') : [];
    if (!slots.length) return el.textContent.trim();
    let text = '';
    for (const slot of slots) {
        const assigned = slot.assignedNodes({ flatten: true });
        text += assigned.length ? assigned.map((n) => n.textContent).join('') : slot.textContent;
    }
    return text.trim();
}

/** Trim + join the text of a set of elements (used to mirror onto aria-label). */
export function collectText(elements = []) {
    return elements.filter(Boolean).map(flattenedText).filter(Boolean).join(' ');
}

/** Human-readable one-liner for a referenced element, used in the demo logs. */
export function describeRef(el) {
    if (!el) return null;
    const where = el.getRootNode() instanceof ShadowRoot ? 'shadow' : 'light';
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const text = flattenedText(el);
    return `${where}:${tag}${id}${text ? ` "${text}"` : ''}`;
}
