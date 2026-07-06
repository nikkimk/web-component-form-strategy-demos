/**
 * field-ref-watchers.js
 *
 * Resolve and watch label / description references for host-role fields.
 *
 * Two ref sources are supported and can be combined:
 *   1. Shadow DOM label/help spans owned by the component.
 *   2. Light DOM elements referenced by `label-target` / `help-target`
 *      attributes (page-level labels, table headers, shared footnotes …).
 *
 * The watchers re-fire the controller's `resync()` whenever slotted text or a
 * referenced element's text changes, so the mirrored `internals.ariaLabel`
 * stays in sync with what the user actually sees.
 */

/** Resolve a space-separated IDREF string against the document. */
export function resolveIds(ids) {
    return (ids ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id))
        .filter(Boolean);
}

/** Resolve light-DOM targets named by `label-target` / `help-target` attrs. */
export function resolveLightFieldRefs(host, { labelAttr = 'label-target', helpAttr = 'help-target' } = {}) {
    return {
        labelElements: resolveIds(host.getAttribute(labelAttr)),
        descriptionElements: resolveIds(host.getAttribute(helpAttr)),
    };
}

/**
 * Merge component-owned shadow spans with any light-DOM targets so the
 * controller sees a single, tree-agnostic ref list to partition.
 */
export function resolveSplitSurfaceFieldRefs(
    host,
    { shadowLabelElements = [], shadowDescriptionElements = [], labelAttr, helpAttr } = {}
) {
    const light = resolveLightFieldRefs(host, { labelAttr, helpAttr });
    return {
        labelElements: [...shadowLabelElements, ...light.labelElements],
        descriptionElements: [...shadowDescriptionElements, ...light.descriptionElements],
    };
}

/**
 * Watch the label/help slots (and the text of whatever is assigned to them)
 * and call `onChange` on any change. Returns an unwatch function.
 */
export function watchSlottedFieldRefs(host, onChange, { slots = ['label', 'help-text'] } = {}) {
    const shadowRoot = host.shadowRoot;
    if (!shadowRoot) return () => {};

    const slotEls = slots
        .map((name) => shadowRoot.querySelector(`slot[name="${name}"]`))
        .filter(Boolean);

    const observer = new MutationObserver(() => onChange());

    const observeAssignedText = () => {
        observer.disconnect();
        for (const slot of slotEls) {
            for (const node of slot.assignedNodes({ flatten: true })) {
                const target = node.nodeType === Node.TEXT_NODE ? node.parentNode : node;
                if (target && target.nodeType === Node.ELEMENT_NODE) {
                    observer.observe(target, { characterData: true, childList: true, subtree: true });
                }
            }
        }
    };

    const onSlotChange = () => {
        observeAssignedText();
        onChange();
    };

    slotEls.forEach((s) => s.addEventListener('slotchange', onSlotChange));
    observeAssignedText();

    return () => {
        slotEls.forEach((s) => s.removeEventListener('slotchange', onSlotChange));
        observer.disconnect();
    };
}

/**
 * Watch a dynamic set of light-DOM ref elements for text changes.
 * `getElements` is re-read on every resync so newly-resolved targets are
 * picked up.
 */
export function watchFieldRefText(getElements, onChange) {
    const observer = new MutationObserver(() => onChange());
    const resync = () => {
        observer.disconnect();
        for (const el of getElements()) {
            observer.observe(el, { characterData: true, childList: true, subtree: true });
        }
    };
    resync();
    return { resync, disconnect: () => observer.disconnect() };
}
