# Form fields strategy demos

Working demos and reference code for building accessible form fields — textfields, checkboxes, comboboxes, progress bars — as custom HTML elements. Each component uses a **shadow DOM**, which creates a boundary between the component's internals and the rest of the page. This repo covers how to make those fields accessible, connect them to forms, and wire up labels across that boundary.

**[TL;DR version](https://nikkimk.github.io/web-component-form-strategy-demos/zine.html)** · **[Open in StackBlitz](https://stackblitz.com/github/nikkimk/web-component-form-strategy-demos)** · **[All demos](https://nikkimk.github.io/web-component-form-strategy-demos/)**

---

## Contents

- [Component ARIA roles](#component-aria-roles)
  - [Place roles in the shadow DOM](#place-roles-in-the-shadow-dom)
  - [Why not on the host?](#why-not-on-the-host)
- [Labelling strategy](#labelling-strategy)
  - [Group naming vs field naming](#group-naming-vs-field-naming)
  - [1. Shadow DOM slots (default)](#1-shadow-dom-slots-default)
    - [Open question: default vs named slots for label content](#open-question-default-vs-named-slots-for-label-content)
  - [2. Light DOM siblings via `accessible-labelledby` / `accessible-describedby` properties](#2-light-dom-siblings-via-accessible-labelledby--accessible-describedby-properties)
  - [Combining both sources for description](#combining-both-sources-for-description)
  - [The `LabellingController`](#the-labellingcontroller)
    - [What it does](#what-it-does)
    - [Exports](#exports)
  - [When `referenceTarget` ships unflagged](#when-referencetarget-ships-unflagged)
- [Platform API support](#platform-api-support)
  - [`ariaLabelledByElements` / `ariaDescribedByElements`](#arialabelledbyelements--ariadescribedbyelements)
  - [`ariaControlsElements`](#ariacontrolselements)
  - [`ariaActiveDescendantElement`](#ariaactivedescendantelement)
  - [`referenceTarget`](#referencetarget)
  - [`referenceTargetMap`](#referencetargetmap)
  - [Platform-Provided Behaviors (`HTMLSubmitButtonBehavior`)](#platform-provided-behaviors-htmlsubmitbuttonbehavior)
- [Form association](#form-association)
  - [How form association works today](#how-form-association-works-today)
  - [Platform-Provided Behaviors](#platform-provided-behaviors)
    - [What `HTMLSubmitButtonBehavior` provides](#what-htmlsubmitbuttonbehavior-provides)
    - [Browser signals (mid-2026)](#browser-signals-mid-2026)
    - [Command invocation — `commandfor` / `command`](#command-invocation--commandfor--command)
    - [Open design questions](#open-design-questions)
  - [The controllers: shims until Platform-Provided Behaviors ship](#the-controllers-shims-until-platform-provided-behaviors-ship)
    - [`FieldAssociationController`](#fieldassociationcontroller)
    - [`ButtonAssociationController`](#buttonassociationcontroller)
    - [`RadioGroupController`](#radiogroupcontroller)
      - [Experiment: swapping in `LiveSelectionController`](#experiment-swapping-in-liveselectioncontroller)
      - [On "`SimpleSelectionController`"](#on-simpleselectioncontroller)
  - [When controllers are no longer needed](#when-controllers-are-no-longer-needed)
    - [Migrating from `FieldAssociationController`](#migrating-from-fieldassociationcontroller)
    - [Migrating from `ButtonAssociationController`](#migrating-from-buttonassociationcontroller)
- [Consumer usage examples](#consumer-usage-examples)
  - [Combobox](#combobox)
- [Component authoring](#component-authoring)
  - [Rules for component authors](#rules-for-component-authors)
  - [1. Shadow DOM structure](#1-shadow-dom-structure)
  - [2. Component class](#2-component-class)
  - [3. Adding form association](#3-adding-form-association)
  - [4. Combobox extras](#4-combobox-extras)
- [axe-core policy and ElementInternals](#axe-core-policy-and-elementinternals)
  - [Known false positives](#known-false-positives)
  - [Known blind spots (false negatives)](#known-blind-spots-false-negatives)
  - [What to do until Deque resolves these](#what-to-do-until-deque-resolves-these)
- [Demos](#demos)
- [Follow-up actions](#follow-up-actions)
- [Run locally](#run-locally)
- [Further reading](#further-reading)
- [References](#references)

---

## Component ARIA roles

### Place roles in the shadow DOM

Place the ARIA role on an **inner shadow DOM element** — not on the custom element host.

- For **textfield** and **checkbox**, use a native `<input>`. The browser supplies the role, focus behavior, and keyboard semantics automatically.
- For **progressbar**, **combobox**, and other non-native roles, use a `<div role="...">` inside the shadow root.


| Control class | Role placement |
|---------------|---------------|
| Text input, search, email, etc. | Shadow `<input type="text">` — role is native |
| Checkbox, radio | Shadow `<input type="checkbox">` — role is native |
| Progressbar, meter | Shadow `<div role="progressbar">` |
| Combobox / listbox | Shadow `<div role="combobox">` + shadow `<ul role="listbox">` |

The host element carries no role. This is intentional — it lets the shadow DOM own the element's semantics, its label/help text, and all associated CSS as a single encapsulated unit.

### Why not on the host?

Keeping the role on an inner shadow DOM element has two key advantages:

**CSS encapsulation.** The label element, help text span, input, and all focus/hover/error states can be styled with ordinary shadow-root CSS. Consumers never need to use `::part()` or CSS custom properties just to change a label's font size. Those styles live inside the component where they belong.

**Simpler ARIA wiring.** When the role element is inside the shadow root, `aria-labelledby` and `aria-describedby` can point at the shadow label and description elements by their same-root IDs. This is a straightforward, well-supported mechanism. If the role were on the host instead, you would need `ElementInternals` to set ARIA — and today there are browser, axe-core, and screen reader inconsistencies with that API.

```html
<!-- textfield — native role, same-root label/description wiring; label is a real <label> since the input is a labelable element -->
<label id="label" for="role" class="field-label" hidden><slot name="label"></slot></label>
<input id="role" type="text" aria-labelledby="label" aria-describedby="description" />
<span id="description" class="field-help" hidden><slot name="description"></slot></span>

<!-- combobox — explicit role, same pattern -->
<span id="label" class="field-label" hidden><slot name="label"></slot></span>
<div id="role" role="combobox" aria-labelledby="label" aria-describedby="description"
     aria-controls="listbox" aria-expanded="false" tabindex="0"></div>
<span id="description" class="field-help" hidden><slot name="description"></slot></span>
```

Use `delegatesFocus: true` when attaching the shadow root so a single tab stop on the host delegates focus to the inner role element automatically:

```js
this.attachShadow({ mode: 'open', delegatesFocus: true });
```

**The counter-exploration.** The [host-role demos](./demo-shadow-label.html) put the role on the host anyway (via `ElementInternals`) to show the wiring it requires: because a host `aria-labelledby` IDREF can't reach into the host's own shadow root, shadow-resident label/help spans are wired with `internals.ariaLabelledByElements` (with a mirrored `internals.ariaLabel` fallback), while page-level labels use `host.ariaLabelledByElements`. See [`SplitSurfaceAriaController`](./docs/controllers/split-surface-aria-controller.md).

**Conclusion — for now, keep the role in the shadow DOM.** Building out the host-role demos surfaced enough workarounds that the host role isn't worth it today. The clearest example is the [host-role textfield](./textfield-host-refs.js): to avoid a duplicate role, the native `<input>` is `aria-hidden`, but then the host `role="textbox"` has no way to expose a live value to assistive technology — a static `role="textbox"` only carries a value when it is itself `contenteditable` or a native control, and mirroring text into a hidden node does not create one. Each host-role control needs its own similar compromise (ElementInternals ARIA wiring, cross-root element references, focus delegation). None of these are needed when the role lives on an inner shadow DOM element.

That calculus should change as the platform catches up. Once [`HTMLSubmitButtonBehavior`](#platform-provided-behaviors-htmlsubmitbuttonbehavior) and the related Platform-Provided Behaviors ship and are fully supported, custom elements will be able to claim real host-level semantics (role, focus, value, form behavior) natively rather than through shims — and at that point it may well be worth switching from the shadow DOM role to a host role.

---

## Labelling strategy

Two sources of label and description text are supported and can be combined. **We recommend the hybrid approach** — shadow DOM slots for the common case, light DOM element refs for contextual overrides — so that consumers can always use whichever fits their page structure.

A standalone form field can be labeled with a slotted `<span slot="label">`. That same component dropped into a data grid cell should be labeled by the column and row headers — elements already in the light DOM. A ZIP code field in a multi-address form might share a footnote description with several other fields. In all of these cases the component doesn't change; the consumer chooses which wiring to use.

**Common scenarios that require light DOM labelling:**

- **Data grids** — each cell contains an editable field labeled by the column header (`<th>`) and identified by the row header. Slotting a separate label into every cell would duplicate content already present in the table structure.
- **Multi-section forms** (e.g. billing + shipping addresses) — fields in each section may be labeled by a shared `<h2>` section heading and described by a single footnote or legal notice at the bottom of the form that applies to several fields at once.
- **Inline editing** — a field replaces static display text on activation; the surrounding text or heading already describes the field; no separate label element is added.
- **Shared validation messages** — a `role="alert"` paragraph below a fieldset describes the error state for multiple fields simultaneously.

**Recommendation: hybrid — shadow DOM slots for default label/help, element ref properties for cross-root wiring.**

| Scenario | Mechanism |
|----------|-----------|
| Label/help text supplied by the consumer as slotted children | `<slot name="label">` / `<slot name="description">` → same-root `aria-labelledby`/`aria-describedby` attribute on the inner role element |
| Label/help text lives elsewhere in the light DOM (table headers, section headings, shared footnotes) | `accessibleLabelledby` / `accessibleDescribedby` properties (`accessible-labelledby` / `accessible-describedby` attributes) → `ariaLabelledByElements` / `ariaDescribedByElements` cross-root element refs on the inner role element |
| Both present simultaneously | Both sources are merged; shadow description span comes first |

Never use an `aria-labelledby` attribute to point at a light DOM `id` from inside a shadow root. ID references (IDREFs — where an attribute value is an element's `id`) do not cross shadow root boundaries; the browser will not find the target.

### Group naming vs field naming

Everything in this section — and the RFC as a whole — is about **field naming**: getting an accessible name onto an individual control whose role lives in a shadow root. That is hard for exactly one reason: the IDREF-based attributes that carry names (`aria-labelledby`) don't resolve across the shadow boundary, so the name has to be wired with cross-root element references instead. **Cross-root IDREF resolution is this RFC's whole subject.**

**Group naming is a different mechanism, and none of the above applies to it.** A `<fieldset>`'s `<legend>` names the group it contains through the browser's [accessible-name algorithm](https://www.w3.org/TR/accname-1.2/) as a *structural* relationship — the legend labels the group because of where it sits in the tree, not because an IDREF has to be resolved. There is no shadow boundary to cross, so there is nothing to wire: native `<fieldset>`/`<legend>` wrapped around your custom-element hosts in the light DOM names the group correctly **today, unmodified**.

The practical rule: **don't reach for the field-naming tooling — `aria-labelledby` / `ariaLabelledByElements`, the [`LabellingController`](#the-labellingcontroller) — to name a group.** That tooling exists to solve cross-root IDREF resolution, which a group legend never triggers. If you want an encapsulated equivalent of `<fieldset>`, [`<my-fieldset>`](./my-fieldset.js) exposes a shadow-DOM `<slot name="legend">`; the projected legend still names the group structurally through the flattened tree — again, no IDREF wiring involved.

**Decision (Aug 3, 2026):** default to native `<fieldset>`/`<legend>` for group naming — it's the most common case and needs no wiring. [`demo-radiogroup.html`](./demo-radiogroup.html) validates that this holds even when a `<fieldset>` wraps custom elements with their own shadow roots: the `<legend>` is still announced in relation to the radios rendered inside `<my-radio>`'s shadow DOM. That demo also has each `<my-radiogroup>` carrying its own `aria-labelledby`, pointing at a `<p>` naming the specific group ("Subscription plan", "Shipping speed") — worth calling out as a working combination, but it isn't the common case; the `<legend>` alone would be sufficient if a fieldset only ever contained one group. Keep the field-naming tooling in reserve for structures `<fieldset>` can't reach, like the grid-layout case above — since that combination is already proven to work here, any future use case a plain legend doesn't satisfy is covered.

### 1. Shadow DOM slots (default)

Each component exposes two **named slots** that project label and description text into the shadow DOM:

| Slot | Purpose |
|------|---------|
| `slot="label"` | Text rendered inside the shadow `<label>` element |
| `slot="description"` | Text rendered inside the shadow description span |

The shadow DOM structure:

```html
<label id="label" for="role" class="field-label" hidden>
    <slot name="label"></slot>
</label>

<input id="role" type="text" />

<span id="description" class="field-help" hidden>
    <slot name="description"></slot>
</span>
```

**Decision (Aug 3, 2026):** the label is a real `<label>` element, not a `<span>`. It lives in the same shadow root as the input, so a native `for`/`id` association works just as reliably as same-root `aria-labelledby` does — no cross-root wiring is needed. This also buys the native label click/tap-to-focus behavior for free. `<label for>` only associates with [labelable elements](https://html.spec.whatwg.org/multipage/forms.html#category-label) (`input`, `textarea`, `select`, `button`, and native `meter`/`progress`), so components whose role element is a `<div role="...">` instead of a native control — combobox, progressbar — keep the `<span id="label">` pattern and rely on `aria-labelledby` / `ariaLabelledByElements`.

The label/description elements start `hidden`. The `LabellingController` shows them only when slot content is present, and wires the role element using same-root `aria-labelledby="label"` / `aria-describedby="description"` — which work reliably within a single shadow root regardless of the label element's tag name.

**Consumer usage:**

```html
<my-textfield>
    <span slot="label">Email address</span>
    <span slot="description">We'll never share your email.</span>
</my-textfield>
```

#### Open question: default vs named slots for label content

**Decision:** move forward for now with the named slot (`slot="label"`) as described above. Some existing atomic components — e.g. `<my-radio>` ([`my-radio.js`](./my-radio.js)) and the `<slot>Button</slot>` example in [`ButtonAssociationController`](#buttonassociationcontroller) — use an unnamed default slot for their label content instead, so the convention is not yet consistent across the repo.

- **Open question:** what's the rule that determines whether a component's label is a named slot vs. a default slot? One hypothesis: smaller, atomic, non-field components (button, radio, checkbox, meter, …) are exceptions that take a default slot, while form fields and other more complex components take a named slot.
- **Follow-up:** file a ticket to (1) settle the rule, (2) audit existing components against it, and (3) scope the migration work for any component found out of compliance.
- **Scope:** the slot-strategy recommendation and its follow-up alignment tickets belong to the code-quality initiative and are tracked separately from this RFC — recommended to land while the affected components are still in Beta.

### 2. Light DOM siblings via `accessible-labelledby` / `accessible-describedby` properties

For cases where the label and description live as **plain siblings** on the page, each component exposes two JS properties (also reflected as HTML attributes):

| Property (attribute) | Accepts | Effect |
|----------------------|---------|--------|
| `accessibleLabelledby` (`accessible-labelledby`) | Space-separated element IDs | Resolves those IDs in the document and sets `ariaLabelledByElements` on the inner role element |
| `accessibleDescribedby` (`accessible-describedby`) | Space-separated element IDs | Same, sets `ariaDescribedByElements` |

These use the [element reference API](https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaLabelledByElements) (`ariaLabelledByElements` / `ariaDescribedByElements`), which works **cross-root** — a shadow element can reference a light DOM element as its label source.

**Data grid — labeled by column and row headers:**

```html
<table>
    <thead>
        <tr>
            <th id="name-col">Name</th>
            <th id="email-col">Email</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <th id="row-1" scope="row">Row 1</th>
            <td>
                <my-textfield
                    accessible-labelledby="name-col row-1"
                ></my-textfield>
            </td>
            <td>
                <my-textfield
                    accessible-labelledby="email-col row-1"
                    accessible-describedby="email-note"
                ></my-textfield>
            </td>
        </tr>
    </tbody>
</table>
<p id="email-note">Used for order confirmations only.</p>
```

The `accessible-labelledby="name-col row-1"` value mirrors how native table cells are announced — the field's accessible name is computed from both the column and row header text. No `<span slot="label">` is added to any cell; the table structure already carries the labelling.

**Multi-section form — labeled by section headings, shared footnote description:**

```html
<section aria-labelledby="billing-heading">
    <h2 id="billing-heading">Billing address</h2>

    <p id="street-label">Street</p>
    <my-textfield accessible-labelledby="billing-heading street-label"></my-textfield>

    <p id="zip-label">ZIP code</p>
    <my-textfield
        accessible-labelledby="billing-heading zip-label"
        accessible-describedby="zip-note"
    ></my-textfield>
</section>

<section aria-labelledby="shipping-heading">
    <h2 id="shipping-heading">Shipping address</h2>

    <p id="zip-label-2">ZIP code</p>
    <my-textfield
        accessible-labelledby="shipping-heading zip-label-2"
        accessible-describedby="zip-note"
    ></my-textfield>
</section>

<p id="zip-note">5-digit US ZIP or 9-digit ZIP+4 (e.g. 94105-1804).</p>
```

Both ZIP fields share the same `#zip-note` footnote via `accessible-describedby`. The `accessible-labelledby` value includes both the section heading and the field's own label, so a screen reader announces "Billing address ZIP code" and "Shipping address ZIP code" — identical field names are disambiguated by context. Note that the label text is in the light DOM here (not slotted) so there is only one reference path, not two.

**Inline editing — no separate label element:**

```html
<h2 id="product-name">Acme Widget Pro</h2>
<button id="edit-btn" aria-controls="name-field">Edit</button>

<!-- Field replaces the heading text on activation -->
<my-textfield
    id="name-field"
    accessible-labelledby="product-name"
    hidden
></my-textfield>
```

Or set the properties directly in JavaScript when IDs are generated at runtime:

```js
const field = document.querySelector('my-textfield');
field.accessibleLabelledby  = columnHeader.id;
field.accessibleDescribedby = sharedNote.id;
```

### Combining both sources for description

When `accessibleDescribedby` is set **and** slotted description content is present, the controller includes **both** in `ariaDescribedByElements` — the shadow description span comes first, followed by the resolved light DOM elements. This allows a component to provide built-in contextual help while still accepting supplementary validation errors from the page:

```html
<my-textfield accessible-describedby="global-error">
    <span slot="label">Email address</span>
    <span slot="description">We'll never share your email.</span>
</my-textfield>
<p id="global-error" role="alert">This field is required.</p>
```

### The `LabellingController`

[`labelling-controller.js`](./labelling-controller.js) is a plain JavaScript controller (no framework required) that encapsulates all labelling logic so it does not have to be duplicated across components.

#### What it does

- **Watches `slot[name="label"]` and `slot[name="description"]`** via `slotchange` and re-wires ARIA whenever content is added or removed.
- **Shows or hides the shadow label/description elements** depending on whether their slot has content.
- **Sets `ariaLabelledByElements`** on the inner role element, pointing at the shadow label element when slotted, or at resolved light DOM elements when not.
- **Sets `ariaDescribedByElements`** combining both shadow and light DOM sources when both are present.
- **Falls back gracefully** when `ariaLabelledByElements` is not supported: same-root `aria-labelledby` attribute is used for slotted content; `aria-label` / `aria-description` text-mirroring is used for light DOM siblings.
- **Calls `onUpdate()`** after every re-wire so the host component can refresh its debug panel or any other derived state.

#### Exports

| Export | Purpose |
|--------|---------|
| `LabellingController` | The controller class |
| `LABELLING_DEBUG_HTML` | A `<dt>`/`<dd>` HTML snippet to paste into a shadow debug panel |
| `applyLabellingDebug(shadowRoot, info)` | Writes `controller.debugInfo` into those debug rows |

---

### When `referenceTarget` ships unflagged

> **Demo:** [Shadow role — `referenceTarget` labelling](./demo-reftarget.html) shows all four components (textfield, checkbox, progressbar, combobox) wired with `shadowRoot.referenceTarget = 'role'` and no `LabellingController`. The page includes per-browser flag-enable instructions. Compare with [demo-hybrid.html](./demo-hybrid.html), which achieves the same result today using `ariaLabelledByElements`.

[`referenceTarget`](#referencetarget) is currently behind flags in all three major browsers. Once it ships unflagged and reaches your supported browser range, **the light DOM sibling path (Section 2 above) can be deleted** from most field components. Here is a precise accounting of what changes and what does not.

#### What becomes unnecessary

| Current mechanism | Why it exists | Once `referenceTarget` ships |
|-------------------|---------------|------------------------------|
| `accessible-labelledby` / `accessible-describedby` attributes and JS properties | Let consumers wire external label/description IDs cross-root by passing them into the component | Consumers write `aria-labelledby="my-textfield"` directly on the host; `referenceTarget` routes it to the inner role element — no component API needed |
| `ariaLabelledByElements` / `ariaDescribedByElements` wiring in `LabellingController` | Perform the cross-root element reference the browser cannot do with ID strings | Browser resolves the ID through `referenceTarget` natively |
| `resolveIds()` utility and `SUPPORTS_ELEMENT_REFS` branch | Polyfill `ariaLabelledByElements` absence; resolve string IDs to elements | No longer called for the external-label path |
| `attributeChangedCallback` handling for `accessible-labelledby` / `accessible-describedby` | Sync attribute → property → `ariaLabelledByElements` | Property and attribute can be removed from `observedAttributes` |

For a simple textfield or checkbox, `referenceTarget` set on the shadow root to the inner `<input>` is sufficient: both `aria-labelledby` and `aria-describedby` from external consumers resolve to the `<input>`, which is already the correct labelling target.

Migration for a textfield would look like this:

```js
// Before — consumer passes IDs through the component's custom property:
// <my-textfield accessible-labelledby="col-header"></my-textfield>

// After — consumer uses a standard HTML attribute on the host:
// <my-textfield aria-labelledby="col-header"></my-textfield>

connectedCallback() {
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `...`; // shadow template with id="role" on the inner input
    this.shadowRoot.referenceTarget = 'role'; // set AFTER innerHTML — the property is wiped by innerHTML
    // The LabellingController's slotchange/show-hide logic stays for the slotted label path.
    // Remove: accessibleLabelledby/accessibleDescribedby properties, observedAttributes entries, ariaLabelledByElements wiring.
    this.#labelling.connect(this.shadowRoot);
}
```

#### What remains necessary

`referenceTarget` resolves IDREFs that *enter* a shadow host from outside. It does not help with ARIA relationship attributes that go *from a shadow element to a light DOM element*, or with native `<label>` interaction. The following areas are unaffected.

**Slotted label and description path.** Same-root `aria-labelledby="label"` / `aria-describedby="description"` inside the shadow, managed by the slots-and-spans structure, already works without any cross-root element refs. `referenceTarget` neither helps nor harms it. The `LabellingController`'s `slotchange` listener, show/hide logic, and same-root ID wiring remain exactly as-is.

**`<label for>` click-to-focus.** `referenceTarget` handles ARIA IDREF resolution but not the native `<label>` click association. Clicking a `<label for="my-textfield">` still does not focus the inner `<input>` — that requires either a hidden native input, a future label behavior (see [Beyond submit: a future label behavior](#beyond-submit-a-future-label-behavior-and-referencetarget)), or `delegatesFocus: true` as a partial mitigation.

**`referenceTargetMap` gap.** `referenceTarget` sets a single canonical inner element for *all* IDREF attributes. For most field components this is fine — both `aria-labelledby` and `aria-describedby` should resolve to the `<input>`. If a future component needs different targets per attribute (e.g., `aria-labelledby` → `<input>`, `aria-describedby` → a separate help span), `referenceTargetMap` would be needed. That spec is still at proposal stage with no browser support.

**Combobox — several wiring paths remain complex.** The combobox is the most involved case because it manages multiple ARIA relationships simultaneously, some of which cross root boundaries in both directions:

| Relationship | Direction | `referenceTarget` helps? | Current approach | Remains after `referenceTarget` |
|---|---|---|---|---|
| Label → trigger | External → shadow | ✅ Yes | `accessibleLabelledby` prop → `ariaLabelledByElements` | Delete property; set `referenceTarget = 'role'` |
| `aria-controls` (trigger → listbox) | Shadow → shadow | N/A — same root | Same-root attribute | Unchanged |
| `aria-expanded` | State on trigger | N/A | Managed in JS | Unchanged |
| `aria-activedescendant` (trigger → active option) | Shadow → light DOM | ❌ No | `ariaActiveDescendantElement` cross-root element ref (with ID fallback) | Still required — `referenceTarget` only affects inbound IDREF resolution, not outbound element relationships |
| `aria-selected` on slotted options | Light DOM elements | N/A | Set by component JS | Unchanged |

The `aria-activedescendant` / `ariaActiveDescendantElement` wiring — where the shadow-root trigger element must point at the currently-active slotted option in the light DOM — is not addressed by `referenceTarget` at all. The cross-root element reference property remains the right tool there, and the full `ariaActiveDescendantElement`-with-id-fallback pattern documented in [Combobox extras](#4-combobox-extras) stays in place.

---

## Platform API support

The following APIs underpin this approach. Browser support status as of mid-2026:

### `ariaLabelledByElements` / `ariaDescribedByElements`

[Can I use — ariaLabelledByElements](https://caniuse.com/?search=ariaLabelledByElements) · [Can I use — ariaDescribedByElements](https://caniuse.com/?search=ariaDescribedByElements)

| Browser | Support |
|---------|---------|
| Chrome / Edge | ✅ 135+ |
| Safari | ✅ 16.4+ |
| Firefox | ✅ 136+ |

**Current strategy:** use these as the primary wiring mechanism. All major browsers now support the element reference properties (Baseline 2025). Keep graceful fallbacks in place for users on older browser versions: same-root `aria-labelledby` attribute (for slotted content) or `aria-label` text mirroring (for light DOM siblings).

### `ariaControlsElements`

[Can I use — ariaControlsElements](https://caniuse.com/?search=ariaControlsElements)

| Browser | Support |
|---------|---------|
| Chrome / Edge | ✅ 135+ |
| Safari | ✅ 16.4+ |
| Firefox | ✅ 136+ |

**Note:** The combobox uses the `aria-controls="listbox"` *attribute* (not the element ref property) because the listbox is in the same shadow root. The property is only needed when the target is in a different root.

### `ariaActiveDescendantElement`

[Can I use — ariaActiveDescendantElement](https://caniuse.com/?search=ariaActiveDescendantElement)

| Browser | Support |
|---------|---------|
| Chrome / Edge | ✅ 135+ |
| Safari | ✅ 16.4+ |
| Firefox | ✅ 136+ |

**Current strategy:** detect support with `'ariaActiveDescendantElement' in Element.prototype`; fall back to assigning a stable `id` and using `aria-activedescendant` attribute.

### `referenceTarget`

[Can I use — referenceTarget](https://caniuse.com/?search=referenceTarget)

| Browser | Support |
|---------|---------|
| Chrome / Edge | 🚩 133+ (enable `#enable-experimental-web-platform-features` in `chrome://flags`) |
| Firefox | 🚩 144+ (enable `dom.shadowdom.referenceTarget.enabled` in `about:config`) |
| Safari | 🚩 26+ (enable "referenceTarget" in Develop → Feature Flags) |

`referenceTarget` (exposed as `ShadowRoot.referenceTarget` and `<template shadowrootreferencetarget>`) lets a custom element host declare which inner shadow element is the *canonical target* for IDREF resolution — so that `aria-labelledby="my-textfield"` on an external element correctly labels the inner `<input>` without any JS wiring. All three major browsers have implemented it behind a flag; none have enabled it by default yet. This would eliminate the entire cross-root problem for consumers who label by external element ID.

### `referenceTargetMap`

No Can I use page yet — this is a proposal / explainer stage.

| Browser | Support |
|---------|---------|
| All | ❌ No support |

`referenceTargetMap` extends `referenceTarget` to a map of attribute → inner element pairs, enabling per-attribute targeting (`aria-labelledby` → one inner element, `aria-describedby` → another).

### Platform-Provided Behaviors (`HTMLSubmitButtonBehavior`)

[WHATWG html#12150](https://github.com/whatwg/html/issues/12150) · [MSEdge explainer](https://github.com/MicrosoftEdge/MSEdgeExplainers/blob/main/ElementInternalsType/explainer.md)

| Browser | Support |
|---------|---------|
| Chrome / Edge | 🚧 Implementing — no stable release yet |
| Safari | ❌ Standards position filed; pending |
| Firefox | ❌ Standards position filed; pending |

`HTMLSubmitButtonBehavior` is passed via `attachInternals({ behaviors: [...] })`. Until all target browsers ship it, use `ButtonAssociationController` as a shim — see [Platform-Provided Behaviors](#platform-provided-behaviors) for the full API surface and [Migrating from `ButtonAssociationController`](#migrating-from-buttonassociationcontroller) for the feature-detection branch pattern.


---

## Form association

Custom elements participate in `<form>` submission and reset through two complementary mechanisms: the `ElementInternals` API available in all modern browsers today, and the Platform-Provided Behaviors proposal working through the standards process. The two controllers in this repo bridge the gap — they encapsulate what must be wired manually today and each has a clear exit path once behaviors ship.

---

### How form association works today

The [ElementInternals API](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals) is the foundation for custom element form participation. The approach differs by component type.

**For field components** (textfields, checkboxes, comboboxes — anything that holds a value):

1. Declare `static formAssociated = true` on the class.
2. Call `attachInternals()` to get an `ElementInternals` instance.
3. Call `internals.setFormValue(val)` whenever the field's value changes.
4. Implement `formResetCallback()` to restore the field to its default state.

**For button components:**

A shadow DOM `<button type="submit">` does **not** auto-submit the form containing the custom element host — the browser's default submit behavior is scoped to the shadow root. The correct pattern today is to use `static formAssociated = true`, obtain `internals.form`, and call `internals.form.requestSubmit()` / `.reset()` manually on activation.

| Topic | Guidance |
|-------|----------|
| Browser support | Chromium 77+, Safari 16.4+, Firefox 93+. Well-supported in modern targets. |
| AT exposure | Most screen readers read ARIA set via `ElementInternals` in Chromium and Safari. Firefox AT (assistive technology) exposure is less consistent; verify with real devices. |
| axe-core | Axe-core has gaps — see [axe-core policy and ElementInternals](#axe-core-policy-and-elementinternals). Several rules produce false positives or blind spots today. |
| Field vs. button | Use `formAssociated` for fields that hold values. Buttons use it only to obtain `internals.form` — see [The controllers](#the-controllers-shims-until-platform-provided-behaviors-ship) below. |

---

### Platform-Provided Behaviors

> **Tracking:** [WHATWG html#12150](https://github.com/whatwg/html/issues/12150) · Stage 1 (Incubation) · Spec PR [html#12409](https://github.com/whatwg/html/pull/12409)
> **Origin:** [MSEdge explainer — ElementInternalsType](https://github.com/MicrosoftEdge/MSEdgeExplainers/blob/main/ElementInternalsType/explainer.md)
> **Blink-dev intents:** [Intent to Prototype](http://www.mail-archive.com/blink-dev@chromium.org/msg15958.html) · [Intent to Ship](http://www.mail-archive.com/blink-dev@chromium.org/msg16533.html)
> **W3C public-html thread:** [lists.w3.org/Archives/Public/public-html/2026Jun/0001](https://lists.w3.org/Archives/Public/public-html/2026Jun/0001.html)

**Platform-Provided Behaviors** introduces a `behaviors` option to `attachInternals()`, allowing custom elements to adopt native browser capabilities without extending native elements or reimplementing complex logic:

```js
class MyButton extends HTMLElement {
    #submitBehavior = new HTMLSubmitButtonBehavior();
    #internals = this.attachInternals({ behaviors: [this.#submitBehavior] });
}
```

This is consistent with the web platform's existing constructable-object pattern (e.g. `ResizeObserver`, `IntersectionObserver`) and aligns with W3C design principles.

The first behavior being standardized is **`HTMLSubmitButtonBehavior`**. It mirrors the full `HTMLButtonElement` surface and adds two capabilities that manual `ElementInternals` wiring cannot provide (see table below).

#### What `HTMLSubmitButtonBehavior` provides

| Capability | Description |
|------------|-------------|
| User activation | Click, Enter, Space, and implicit submission (Enter in a text field) |
| Default ARIA role | `button` — overridable via `internals.role` or the `role` attribute |
| Focus participation | Sequential focus navigation; no manual `tabindex` needed |
| CSS pseudo-classes | `:default`, `:disabled`, `:enabled`, `:focus`, `:focus-visible` |
| Mirrored properties | `disabled`, `form`, `formAction`, `formEnctype`, `formMethod`, `formNoValidate`, `formTarget`, `labels`, `name`, `value` — identical surface to `HTMLButtonElement` |
| Form ownership | Full submitter-eligibility integration |

Behaviors are **immutable once attached** but remain internally mutable (e.g. `disabled` state can change). Subclassing is disallowed — `new class extends HTMLSubmitButtonBehavior {}` throws a `TypeError`.

#### Browser signals (mid-2026)

| Browser | Status |
|---------|--------|
| Chromium / Edge | Implementing — driving the proposal |
| WebKit / Safari | Standards position filed; pending |
| Gecko / Firefox | Standards position filed; pending |

#### Command invocation — `commandfor` / `command`

The same explainer describes a **command invocation** model separate from form submission. Using `commandfor` and `command` attributes, any button-like element can invoke built-in actions on a target element:

```html
<my-button commandfor="my-dialog" command="show-modal">Open</my-button>
<my-button commandfor="my-popover" command="toggle-popover">Toggle</my-button>
```

This involves `ElementInternals.commandForElement`, `ElementInternals.command`, and a `CommandEvent` fired on the target. The WHATWG spec PR covers the `HTMLSubmitButtonBehavior` path; command invocation is a related but distinct surface.

#### Open design questions

- **Behavior identification (keithamus):** Accessing a specific behavior from `ElementInternals` requires `instanceof` checks against the behavior array — awkward and order-dependent. The community has flagged this as an ergonomics gap.
- **TypeScript experience (trusktr):** Statically typed consumers cannot easily discover which behaviors are attached without runtime checks. The typed surface of `behaviors: [...]` is an open question.

#### Alternatives considered

- **Feature decomposition** — command invocation only, no implicit behaviors
- **`behavesLike` property** — broader behavior matching (button, label, …)
- **`elementInternals.type`** — runtime-settable type property
- **Customized built-ins** — the `extends`/`is` path, closed off by Safari's refusal to ship it

---

### The controllers: shims until Platform-Provided Behaviors ship

This repo provides controllers that encapsulate what must be wired manually today. All are interim patterns with clear exit paths, except `RadioGroupController`, which is a composition of other controllers rather than an `ElementInternals` shim.

| Controller | Component type | Superseded by | Status |
|---|---|---|---|
| `FieldAssociationController` | Field (textfield, checkbox, combobox) | A future field behavior (not yet proposed) | Use today; no near-term replacement |
| `ButtonAssociationController` | Button | `HTMLSubmitButtonBehavior` | Use today; WHATWG Stage 1, migrate per-component when broadly available |
| `RadioGroupController` | Field group (radio group; extensible to segmented buttons, single-select toggle groups) | No platform proposal | Extracted, working implementation ([`radio-group-controller.js`](./radio-group-controller.js), demo at [`demo-radiogroup.html`](./demo-radiogroup.html)) — see below |

#### `FieldAssociationController`

[`field-association-controller.js`](./field-association-controller.js) encapsulates the `ElementInternals` API surface shared by all form-associated **field** components so this logic is not duplicated across textfield, checkbox, combobox, and similar elements.

The host element must still declare `static formAssociated = true` and call `attachInternals()` — these cannot be delegated. The controller receives the resulting `ElementInternals` object and wraps it.

**What it does:**

- **`setValue(val)`** — Calls `internals.setFormValue(val)`. Pass `null` to exclude the field from `FormData` (unchecked checkbox, disabled field, unselected combobox).
- **`defaultValue`** — Get/set the value the field restores to on `formResetCallback`. Populated from the `value` attribute.
- **`formDisabledCallback(disabled)` + `formDisabled`** — Implements the disabled cascade. The host delegates its `formDisabledCallback(disabled)` lifecycle hook here; the controller records the state (readable via the `formDisabled` getter) and fires the `onDisabledChange` option so the host re-syncs. See [Disabled cascade](#disabled-cascade-fieldset-disabled--form-disabling) below.
- **`form`, `validity`, `validationMessage`, `willValidate`** — Pass-through getters.
- **`checkValidity()` / `reportValidity()`** — Pass-through methods.

**Open questions from review (Stephanie Eckles, Jul 10, 2026):**

- `reportValidity()` only passes through to `internals.reportValidity()` — the controller never calls `internals.setValidity(...)`, so nothing actually puts the host into an invalid state. Without a `setValidity()` hook, `reportValidity()` has nothing to report and effectively always resolves valid.
- `setValue(val)` calls `internals.setFormValue(val)` with a single argument. `setFormValue` also accepts a second `state` argument (`setFormValue(value, state)`) for when the submitted value differs from what should be restored on autofill/bfcache — that path is untested and not currently exposed.
- Autocomplete handling has not been tested.
- If a multi-select combobox (or any other multi-value field) is planned, note that [`setFormValue`](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals/setFormValue) also accepts a `FormData` object as its `value` argument, letting a single form-associated element submit multiple entries under one or more names — `setValue(val)` today assumes a single scalar/`File` value and has not been tested with a `FormData` value.

**Decision (Aug 3, 2026):** the consumer (component author) owns validation logic, not the controller — the controller's job is to provide the hooks, not decide when a field is invalid. Add a `setValidity()` pass-through alongside `reportValidity()` so consumers have something to actually drive. This repo is responsible for the styling/error-text pattern and docs on how to wire validation through that hook, but the logic itself relies on the consumer. Keeping validation on the consumer side also scales better if this pattern moves to SSR later; the usual case is client-side validation backed by server-side validation, not one instead of the other.

**Decision (Aug 3, 2026):** ensure `setValue(val)` / `internals.setFormValue(val)` can accept a `FormData` object as `val`, if/when a multi-value field is needed.

**TODO:** explore whether every field type actually needs to expose `setValidity()` / `reportValidity()`, or only a subset.

##### Disabled cascade (`<fieldset disabled>` / form disabling)

A native `<fieldset disabled>` (or a disabled owning form) disables **every** descendant form control. For custom elements the browser delivers this through the [`formDisabledCallback(disabled)`](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_custom_elements#custom_element_reactions) lifecycle reaction — a standard, broadly-supported custom-elements API. It is **not** a Platform-Provided Behavior and there is nothing waiting on a spec; the browser invokes it today. A form-associated custom element that never implements the callback silently ignores an ancestor `<fieldset disabled>`.

`FieldAssociationController` implements the callback so wrapping a field in `<fieldset disabled>` "just works": the inner control is disabled and the field is dropped from `FormData`, matching native controls. Two pieces of wiring on the host:

```js
#fieldAssoc = new FieldAssociationController(this.#internals, {
    // Re-run the component's disabled sync when the cascade flips.
    onDisabledChange: () => this.#syncDisabled(),
});

// The platform invokes this on the element; forward it to the controller.
formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }
```

The component then computes its **effective** disabled state as its own attribute OR the cascaded state — never reading the `disabled` attribute alone:

```js
#syncDisabled() {
    const disabled = this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled;
    if (this.#inputEl) this.#inputEl.disabled = disabled;
    this.#fieldAssoc.setValue(disabled ? null : (this.#inputEl?.value ?? ''));
}
```

**Custom fieldsets do not get this for free.** The platform cascade is native-`<fieldset>`-only; a custom container's *slotted* fields are not DOM descendants of any shadow `<fieldset>`, so the browser never calls their `formDisabledCallback`. A styled `<my-fieldset>` must replicate it by invoking the same hook on its form-associated descendants — see [`my-fieldset.js`](./my-fieldset.js) and the [disabled-cascade demo](./demo-form-disabled.html), which wire an identical field set behind a native `<fieldset>` and a custom `<my-fieldset>`.

> **`<my-fieldset>` is a deliberate component surface, not an implicit gap.** Native `<fieldset>`/`<legend>` around these custom-element hosts works today, unmodified, and is the sanctioned pattern when you just need grouping and legend naming. `<my-fieldset>` exists here to demonstrate the encapsulated (shadow-DOM legend slot) equivalent and to show that the manual cascade routes through the *same* `FieldAssociationController` entry point — adopt it only when you want that encapsulation, and own the extra surface consciously.

> Naming the group itself (via `<legend>` or `<my-fieldset>`'s legend slot) is a separate, structural mechanism — not the cross-root IDREF problem this RFC solves. See [Group naming vs field naming](#group-naming-vs-field-naming).

**Usage example:**

```js
import { FieldAssociationController } from './field-association-controller.js';

class MyTextfield extends HTMLElement {
    static formAssociated = true;
    #internals  = this.attachInternals();
    #fieldAssoc = new FieldAssociationController(this.#internals, {
        onDisabledChange: () => this.#syncDisabled(),
    });
    #inputEl    = null;

    static get observedAttributes() {
        return ['accessible-labelledby', 'accessible-describedby', 'value', 'disabled', 'required'];
    }

    attributeChangedCallback(name, _, val) {
        if (name === 'accessible-labelledby')  this.accessibleLabelledby  = val ?? '';
        if (name === 'accessible-describedby') this.accessibleDescribedby = val ?? '';
        if (name === 'value')    { this.#fieldAssoc.defaultValue = val ?? ''; this.#syncValue(); }
        if (name === 'disabled') this.#syncDisabled();
        if (name === 'required') this.#syncRequired();
    }

    get value() { return this.#inputEl?.value ?? ''; }
    set value(val) {
        if (this.#inputEl) this.#inputEl.value = val ?? '';
        this.#fieldAssoc.setValue(val ?? '');
    }

    get form()              { return this.#fieldAssoc.form; }
    get validity()          { return this.#fieldAssoc.validity; }
    get validationMessage() { return this.#fieldAssoc.validationMessage; }
    get willValidate()      { return this.#fieldAssoc.willValidate; }
    checkValidity()         { return this.#fieldAssoc.checkValidity(); }
    reportValidity()        { return this.#fieldAssoc.reportValidity(); }

    formResetCallback() { this.value = this.#fieldAssoc.defaultValue; }

    // Delegate the platform's disabled cascade to the controller.
    formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }

    connectedCallback() {
        this.shadowRoot.innerHTML = `/* shadow template */`;
        this.#inputEl = this.shadowRoot.querySelector('#role');
        this.#fieldAssoc.setValue(this.#fieldAssoc.defaultValue);
        this.#inputEl.addEventListener('input', () => {
            this.#fieldAssoc.setValue(this.#inputEl.value);
        });
    }

    #syncDisabled() {
        // Effective disabled = own attribute OR cascaded from form / <fieldset disabled>.
        const disabled = this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled;
        if (this.#inputEl) this.#inputEl.disabled = disabled;
        this.#fieldAssoc.setValue(disabled ? null : (this.#inputEl?.value ?? ''));
    }
}
```

**Checkbox pattern** — exclude unchecked and disabled fields from `FormData`, mirroring native behavior:

```js
#updateFormValue() {
    this.#fieldAssoc.setValue(
        (this.#inputEl?.checked && !this.hasAttribute('disabled'))
            ? (this.getAttribute('value') ?? 'on')
            : null
    );
}
```

**Combobox pattern** — submit the selected option's `value` attribute, falling back to its text content:

```js
#selectOption(index) {
    const opt = this.#options[index];
    opt.setAttribute('aria-selected', 'true');
    const formValue = opt.getAttribute('value') ?? opt.textContent.trim();
    this.#fieldAssoc.setValue(this.hasAttribute('disabled') ? null : formValue);
}

formResetCallback() {
    this.#options.forEach(o => o.setAttribute('aria-selected', 'false'));
    this.#valueEl.textContent = 'Select an option';
    this.#fieldAssoc.setValue(null);
}
```

#### `ButtonAssociationController`

[`button-association-controller.js`](./button-association-controller.js) polyfills the button activation behaviors reachable from JS — keyboard activation, ARIA role, focusability, and `commandfor`/`command` dispatch — while the spec works through the standards process.

**What it polyfills:**

| Behavior | How |
|----------|-----|
| Native detection | Checks `'commandForElement' in ElementInternals.prototype`; no-ops entirely when native support is present |
| Focusability | Sets `tabindex="0"` on `connect()` if the author has not already set one |
| ARIA role | Sets `ElementInternals.role = 'button'` if not overridden by author |
| Keyboard activation | `keydown` listener: Enter / Space → `host.click()` |
| Command dispatch | `click` listener → `CommandEvent` on the `commandfor` target → built-in action if not cancelled |
| `commandfor` / `command` observation | `MutationObserver` — no `observedAttributes` changes on the host required |
| `aria-disabled` + tab removal | Synced from `disabled` attribute |
| `CommandEvent` shim | Installs a minimal `CommandEvent` class on `globalThis` when absent |

Built-in `command` values: `show-modal`, `close`, `toggle-popover`, `show-popover`, `hide-popover`, `request-submit`, `reset`.

**Open questions from review (Stephanie Eckles, Jul 10, 2026):**

- Space did not activate the button in this repo's demos.
- The demos put `role="button"` on the *host* via `ElementInternals` and render a `<span>` (not a native `<button>`) in the shadow DOM — so the controller's keyboard-activation shim is standing in for a native button rather than being layered on top of one. Is that the right shape, or would a native `<button>` inside the shadow DOM (with the host left role-less) make the controller unnecessary for keyboard activation and focusability?
- `commandfor` / `command` are a nice demonstration, but could be a deferred feature — more controlled management of launching popovers/dialogs is coming separately.

**TODO (Aug 3, 2026):** file a ticket to explore whether `ButtonAssociationController` is needed at all, or whether a native `<button>` in the shadow DOM already covers keyboard activation, focus, and role without the shim.

**What it cannot polyfill** — two behaviors require platform cooperation:

| Behavior | Why |
|----------|-----|
| **Implicit form submission** | Enter in a text field activates the default submit button before any JS event fires; there is no way to claim that role from script. |
| **`:default` pseudo-class** | Set by the browser as part of form-control infrastructure; `ElementInternals` does not expose a way to claim it. |

**Decision (Aug 3, 2026):** don't worry about `:default` support. Button hierarchy (primary/secondary, etc.) is expressed through consumer-chosen variants, not through position in the form, so there's no styling need that depends on which button the browser considers default.

**Usage example:**

```js
import { ButtonAssociationController } from './button-association-controller.js';

class MyButton extends HTMLElement {
    static formAssociated = true;
    #internals = this.attachInternals();
    #button    = new ButtonAssociationController(this, this.#internals);

    get type() { return this.getAttribute('type') ?? 'submit'; }
    get form()  { return this.#internals.form; }

    connectedCallback() {
        this.attachShadow({ mode: 'open', delegatesFocus: true });
        this.shadowRoot.innerHTML = `<slot>Button</slot>`;
        this.#button.connect();
        // Form submit/reset — wired manually today; HTMLSubmitButtonBehavior
        // will handle this once broadly available.
        this.addEventListener('click', () => {
            if (this.hasAttribute('disabled')) return;
            if (this.type === 'submit') this.#internals.form?.requestSubmit();
            if (this.type === 'reset')  this.#internals.form?.reset();
        });
    }

    disconnectedCallback() { this.#button.disconnect(); }

    get commandForElement() { return this.#button.commandForElement; }
    get command()           { return this.#button.command; }
}
customElements.define('my-button', MyButton);
```

```html
<!-- Dialog -->
<my-button commandfor="confirm-dialog" command="show-modal">Open dialog</my-button>

<!-- Popover -->
<my-button commandfor="tip" command="toggle-popover">Show tip</my-button>
<div id="tip" popover>Tip text.</div>

<!-- Custom command — target handles it, can cancel -->
<my-button commandfor="counter" command="my-increment">+1</my-button>
<script>
document.getElementById('counter').addEventListener('command', e => {
    if (someCondition) e.preventDefault();
    else count++;
});
</script>
```

---

#### `RadioGroupController`

> **Status:** extracted and implemented. [`radio-group-controller.js`](./radio-group-controller.js) is the single reusable class described below; [`my-radiogroup.js`](./my-radiogroup.js) + [`my-radio.js`](./my-radio.js) is a thin host that consumes it (demo at [`demo-radiogroup.html`](./demo-radiogroup.html)). An earlier revision of this section left the controller un-extracted, composed inline in `<my-radiogroup>` — that inline composition has since been pulled out so any Lit host can reuse it without copying the wiring.

A radio group is the first field pattern in this repo whose correctness depends on **coordination between instances**, and nothing in the toolkit above provides that. `FieldAssociationController` makes a single field participate in a form; `LabellingController` and the `referenceTarget`/`ariaLabelledByElements` machinery solve cross-root *naming*. None of them — and none of the combobox wiring — coordinate a set of siblings.

**Individual field architecture does not change.** Each `<my-radio>` keeps `static formAssociated = true`, `attachInternals()`, and its own `FieldAssociationController`. `setValue()` / `formResetCallback()` are untouched. What is new is a *group* controller that owns the behavior between radios.

##### Why this is a form-correctness gap, not just UX

Sharing a `name` across radios does **not** produce native radio-group behavior. `internals.setFormValue()` just adds a `FormData` entry under the resolved name — exactly like checkboxes, multiple instances sharing a name produce multiple independent entries. Nothing in `ElementInternals` enforces mutual exclusion, so without a coordinator it is structurally possible for two radios to each be "checked" and both submit a value under the same name — something a native `<input type="radio">` group cannot do. That is a real submission bug, not a missing nicety.

##### It is a composition, not a new primitive

`RadioGroupController` does not need new low-level machinery. Its responsibilities map onto controllers that already exist — three Spectrum Web Components controllers plus this repo's `FieldAssociationController`:

| Responsibility | Provided by | Notes |
|---|---|---|
| **Sibling discovery** | [`SelectionController`](https://github.com/adobe/spectrum-web-components/pull/6487) `getItems()` | Container-scoped (host subtree, shadow-inclusive). See architecture decision below. |
| **Mutual exclusion** | [`SelectionController`](https://github.com/adobe/spectrum-web-components/pull/6487) `mode: 'single'` | Deselects siblings on select; its class doc cites the [radio APG pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/). |
| **Roving tabindex + arrow selection** | [`FocusgroupNavigationController`](https://github.com/adobe/spectrum-web-components/pull/6494) | Real roving focus + arrows/Home/End. **Not** the combobox model — see warning below. |
| **`name` propagation to slotted radios** | [`SlotAttributePropagationController`](https://github.com/adobe/spectrum-web-components/tree/main/2nd-gen/packages/core/controllers/slot-attribute-propagation) | Replaces a hand-rolled `slotchange` → `setAttribute('name', …)` loop; re-propagates automatically whenever the group's `name` changes, and on demand via `.propagate()` for structural slot changes. |
| **Coordinated reset** | `SelectionController` (which sibling) + per-radio `FieldAssociationController` (each entry) | Group tracks default-checked; reset drives selection back to it. |
| **Form value + exclusion in `FormData`** | per-radio `FieldAssociationController` driven by the selection hooks | The crux — see below. |
| **ARIA** (`role=radiogroup`/`radio`, `aria-checked`) | the components, via `selectItem`/`deselectItem` hooks | Controllers stay ARIA-agnostic by design. |

**Open question from review:** would `RadioGroupController` consume the responsibilities of the controllers listed in the table above, or is it in addition to them?

**Decision (Aug 3, 2026):** open a ticket to determine whether a dedicated `RadioGroupController` is actually needed, or whether a radio group can be built directly on top of the existing controllers in the table above — timeboxed to 0.5–1 sprint point. Can land as a PR-as-RFC.

##### The crux: wire selection through to `FormData`

The selection controllers enforce exclusion at the *selection-state / ARIA* layer only. To close the correctness gap, the group must route every selection transition into each member's `FieldAssociationController`:

```js
// Inside RadioGroupController, wiring the composed controllers:
#selection = new SelectionController(host, {
    getItems: options.getItems,          // slotted <my-radio> children
    mode: 'single',
    keydownActivation: true,             // Enter / Space selects the focused radio
    selectItem:   (radio) => radio.select(),   // sets aria-checked + fieldAssoc.setValue(value)
    deselectItem: (radio) => radio.deselect(), // clears aria-checked + fieldAssoc.setValue(null)
    onSelectionChange: ({ selectedItems }) => onValueChange(selectedItems[0]?.value ?? ''),
});

#focus = new FocusgroupNavigationController(host, {
    getItems: options.getItems,
    direction: 'vertical',
});
// Selection-follows-focus: arrow moves focus AND selection together (radio model),
// wired via the focusgroup's active-change event, filtered to keyboard-sourced moves only.
host.addEventListener(focusgroupNavigationActiveChange, (event) => {
    const { activeElement, source } = event.detail;
    if (activeElement && source === 'keyboard') this.#selection.setSelectedItem(activeElement);
});
```

Each `<my-radio>.select()` / `.deselect()` is the single place that calls `this.#fieldAssoc.setValue(value | null)` — so exactly one radio ever reports a value, and `FormData` can never carry two entries for one group.

##### Architecture decision: container-owns, not name-discovery

The feedback raised two possible shapes for sibling discovery:

1. **Container-owns children** — `<my-radiogroup>` with slotted `<my-radio>` (closer to how combobox owns its options).
2. **Name-based self-discovery across the tree** — free-standing radios finding siblings by shared `name` (closer to native semantics, but must solve cross-shadow-root discovery — a different, harder problem than the labelling refs this RFC solves).

**Decision: adopt the container model.** All three Spectrum controllers scope discovery to the host subtree via a host-supplied `getItems()` (`SelectionController.getScopedRawItems` filters to the host scope; the focusgroup and live controllers are likewise container-scoped). None provides name-based cross-tree discovery, so choosing these controllers *is* choosing the container shape — and it decides the component's public API: consumers write `<my-radiogroup name="…"><my-radio>…</my-radio></my-radiogroup>`, not free-standing named radios. Name-discovery is deferred as a separate, larger investigation; it is not blocked, just out of scope for the first demo.

**Decision (Aug 3, 2026):** the container also owns spacing/alignment — `swc-radiogroup` will ship its own spacing and alignment styles rather than leaving radio layout entirely to the consumer.

##### Two seams to note

- **Interaction model.** Use `FocusgroupNavigationController` (real roving `tabindex`, focus + selection coupled), **not** the combobox's `ariaActiveDescendantElement` wiring. Combobox decouples an active-descendant highlight from focus and commits on Enter/Space; radio couples focus and selection on every arrow press. Reusing the combobox pattern here is the wrong model.
- **Framework.** The Spectrum controllers are Lit `ReactiveController`s (`host.addController(this)`); this repo's controllers (`FieldAssociationController`, `LabellingController`) are framework-agnostic vanilla classes. `RadioGroupController` itself takes the **Lit-host** route: `<my-radiogroup>` / `<my-radio>` are `LitElement`s (Lit loaded from a CDN, no build step) that consume the controllers as-is. Because the Spectrum controllers import Lit *type-only*, they carry no runtime Lit dependency — they are vendored here as transpiled JS ([`vendor/swc-controllers/`](./vendor/swc-controllers/), TypeScript → ESM, types stripped) and run unmodified against the Lit host. `<my-radio>` still uses this repo's vanilla `FieldAssociationController` for form participation. The design above is unaffected either way.

##### Experiment: swapping in `LiveSelectionController`

[`LiveSelectionController`](https://github.com/adobe/spectrum-web-components/tree/main/2nd-gen/packages/core/controllers/live-selection-controller) is `SelectionController`'s sibling, already merged to `main` (`SelectionController` itself is still an open PR — [#6487](https://github.com/adobe/spectrum-web-components/pull/6487)). It's a plausible-looking swap: same package, same "manages a group's selection" job description. To find out whether it actually works here rather than assume, it was vendored ([`vendor/swc-controllers/live-selection-controller.js`](./vendor/swc-controllers/live-selection-controller.js)) and wired into a parallel component pair — [`my-radiogroup-live.js`](./my-radiogroup-live.js) + [`my-radio-live.js`](./my-radio-live.js) — exercised side by side with the recommended pair in the third column of [`demo-radiogroup.html`](./demo-radiogroup.html), and driven end-to-end with headless-browser tests (click, keyboard arrow selection-follows-focus, a disabled radio, form submit, form reset).

**Verdict: it can be made to work, but it's the wrong tool, and the swap is not recommended.**

`LiveSelectionController`'s own doc comment says exactly when to reach for it: items that **own their own** selected state (an accordion panel with its own `open` property, a menu item with its own `selected` state), where "the host does not need to cache or confirm selection centrally." It explicitly calls out the opposite case — "for patterns where the host is the single source of truth for selection … a cache-authoritative controller is a better fit" — and a radio group's `value` property is precisely that: the group, not any one radio, is authoritative over which value is selected. `SelectionController` is that cache-authoritative controller; `LiveSelectionController` is built for the other shape.

Making the swap work in practice confirmed that mismatch concretely, in three ways:

1. **No centralized activation.** `LiveSelectionController` never handles `click` or `keydown` — it only reacts *after* an item has already selected itself and dispatched an event. `SelectionController` centralizes hit-testing and Enter/Space handling once, for the whole group; with `LiveSelectionController`, that logic (plus the disabled-radio eligibility check `SelectionController.isSelectableItem` provides for free) has to be duplicated into every `<my-radio-live>` instance. Net code is larger, not smaller — compare `my-radio.js` to `my-radio-live.js`.
2. **No selection query API.** There is no `getSelectedItems()` / `isSelected()`. `my-radiogroup-live.js` has to re-derive its `value` property by scanning `this.#radios` for `.checked` after every change, instead of asking the controller — more DOM reads on a path that used to be a cache lookup.
3. **A confirmed transient double-selected window.** `LiveSelectionController` defers its sibling-deselect by one `queueMicrotask` (so a cancelable toggle event has time to run `preventDefault()` first). A headless-browser probe called `radio.select()` directly and read every sibling's `checked` state synchronously in the same task: **both** the newly selected radio and the previously selected one read `checked === true` until the queued microtask ran; only after that microtask turn did exactly one remain checked. `SelectionController`'s `applyMutators()` walks every item and calls `selectItem`/`deselectItem` synchronously inside the same call — the same probe against the recommended `<my-radiogroup>` never observed more than one checked radio at any point. In this repo's demo the window is invisible in practice (a `submit` handler always runs after the microtask queue drains), but it is a real, measurable inconsistency window that the recommended composition simply does not have.

None of this is a defect in `LiveSelectionController` — it does its documented job well for the self-owning-state case it targets. It's a mismatch with what a radio group needs. **Keep `SelectionController` in `RadioGroupController`.**

##### On "`SimpleSelectionController`"

There is no separate `SimpleSelectionController` class to resurrect. Early work on the cache-authoritative controller was branched and changesetted under that working name — its own changeset text describes "a `SimpleSelectionController` … for items that never change their own selected-ish state independently (a plain button, a tab, a radio)" versus "a separate, more complex controller for self-owning items," which is exactly the `SelectionController` / `LiveSelectionController` split that shipped. It was renamed to `SelectionController` before [PR #6487](https://github.com/adobe/spectrum-web-components/pull/6487) was opened; nothing was dropped. The vendored [`vendor/swc-controllers/selection-controller.js`](./vendor/swc-controllers/selection-controller.js) already used throughout this section *is* that controller — no action needed beyond continuing to use it.

---

### When controllers are no longer needed

#### Migrating from `FieldAssociationController`

No platform-provided field behavior is currently proposed — `FieldAssociationController` is the correct approach for the foreseeable future. The Platform-Provided Behaviors pattern is explicitly designed to be extensible, so a future `HTMLTextInputBehavior`, `HTMLCheckboxBehavior`, or similar is plausible. If one ships, the migration on a field component would look like this:

**Remove from the element class:**

```js
static formAssociated = true;                                      // remove
#internals  = this.attachInternals();                              // replace (see below)
#fieldAssoc = new FieldAssociationController(this.#internals);     // remove

get form()              { return this.#fieldAssoc.form; }          // remove
get validity()          { return this.#fieldAssoc.validity; }      // remove
get validationMessage() { return this.#fieldAssoc.validationMessage; } // remove
get willValidate()      { return this.#fieldAssoc.willValidate; }  // remove
checkValidity()         { return this.#fieldAssoc.checkValidity(); }   // remove
reportValidity()        { return this.#fieldAssoc.reportValidity(); }  // remove
formResetCallback()     { this.value = this.#fieldAssoc.defaultValue; } // remove
```

**Replace with:**

```js
// Hypothetical — exact API TBD by the spec
#fieldBehavior = new HTMLTextInputBehavior();
#internals = this.attachInternals({ behaviors: [this.#fieldBehavior] });
```

**What stays unchanged:** the `input` event listener, `disabled`/`required` attribute syncing, the shadow DOM structure, and the `LabellingController` wiring. The behavior takes over the `ElementInternals` lifecycle (value reporting, validity, reset) but does not replace the component's own value-reading logic or ARIA management. The `setValue(null)` conditions (unchecked, disabled) remain in the component — only the call site goes away.

#### Migrating from `ButtonAssociationController`

Once `HTMLSubmitButtonBehavior` ships in your supported browser range, three things change:

**1. Replace `attachInternals()` with the behavior constructor:**

```js
// Before
static formAssociated = true;
#internals = this.attachInternals();
#button    = new ButtonAssociationController(this, this.#internals);

// After
#submitBehavior = new HTMLSubmitButtonBehavior();
#internals = this.attachInternals({ behaviors: [this.#submitBehavior] });
```

**2. Delete the click handler and controller lifecycle calls.** `HTMLSubmitButtonBehavior` wires click, Enter, Space, and implicit form submission automatically. Remove `connect()`, `disconnect()`, and the `addEventListener('click', ...)` block.

**3. Remove `static formAssociated = true`.** Form ownership is provided by the behavior. The `get form()` pass-through can also be deleted — use the behavior's mirrored property directly.

Use feature detection to branch during the transition period:

```js
const HAS_SUBMIT_BEHAVIOR = typeof HTMLSubmitButtonBehavior !== 'undefined';

class MyButton extends HTMLElement {
    static formAssociated = !HAS_SUBMIT_BEHAVIOR;

    #submitBehavior = HAS_SUBMIT_BEHAVIOR ? new HTMLSubmitButtonBehavior() : null;
    #internals = HAS_SUBMIT_BEHAVIOR
        ? this.attachInternals({ behaviors: [this.#submitBehavior] })
        : this.attachInternals();
    #button = HAS_SUBMIT_BEHAVIOR ? null : new ButtonAssociationController(this, this.#internals);

    connectedCallback() {
        this.attachShadow({ mode: 'open', delegatesFocus: true });
        this.shadowRoot.innerHTML = `<slot>Button</slot>`;
        this.#button?.connect();
        if (!HAS_SUBMIT_BEHAVIOR) {
            this.addEventListener('click', () => {
                if (this.hasAttribute('disabled')) return;
                if ((this.getAttribute('type') ?? 'submit') === 'submit')
                    this.#internals.form?.requestSubmit();
                else
                    this.#internals.form?.reset();
            });
        }
        // When HAS_SUBMIT_BEHAVIOR is true, activation is wired by the behavior.
    }

    disconnectedCallback() { this.#button?.disconnect(); }
}
```

Once `HAS_SUBMIT_BEHAVIOR` is always `true` in your supported range, delete the entire branch and the `ButtonAssociationController` import.


---

## Consumer usage examples

For textfield, checkbox, and progressbar examples see [Labelling strategy](#labelling-strategy) above — the slotted, light DOM sibling, and combined patterns are shown there in full.

The combobox has additional structure (slotted options, keyboard interaction) not covered in the labelling section:

### Combobox

```html
<my-combobox>
    <span slot="label">Favorite fruit</span>
    <span slot="description">Arrow keys navigate, Enter or Space selects.</span>
    <li slot="options" role="option" aria-selected="false">Apple</li>
    <li slot="options" role="option" aria-selected="false">Banana</li>
    <li slot="options" role="option" aria-selected="false">Cherry</li>
    <li slot="options" role="option" aria-selected="false">Date</li>
</my-combobox>
```

Or wire the label from an external element:

```html
<span id="fruit-label">Favorite fruit</span>
<my-combobox accessible-labelledby="fruit-label">
    <li slot="options" role="option" aria-selected="false">Apple</li>
    <li slot="options" role="option" aria-selected="false">Banana</li>
    <li slot="options" role="option" aria-selected="false">Cherry</li>
    <li slot="options" role="option" aria-selected="false">Date</li>
</my-combobox>
```

**Open questions from review (Stephanie Eckles, Jul 10, 2026):** the examples above hand-author `role="option"` / `aria-selected` on a plain `<li>`. Does that mean options must always be fully authored in light DOM by the consumer, with no option subcomponent provided (the earlier prototype used a menu item for this and that was problematic in other ways)? For plain `<li>`/hand-set `role="option"`, will axe-core flag an "unhoused" `role="option"` that isn't a child of a light DOM `role="listbox"` (the actual listbox lives in shadow DOM)? And is there a way to apply the role/ARIA via the component instead of leaving it to the consumer?

**Decision (Aug 3, 2026):** consumers can slot in `swc-option`, which owns setting its own `role="option"` (and the convenience of accepting an object, which is worth keeping) instead of the consumer hand-authoring `role`/`aria-selected` on a raw `<li>`. The listbox and trigger stay in the shadow DOM as designed above. Document that, for accessibility, we do not recommend slotting anything other than `swc-option` into the default options slot — if a valid, accessible use case comes up that `swc-option` doesn't support, that's a feature request against combobox/option (or, if it doesn't fit there, grounds for a new component) rather than a reason to hand-author the option markup.

---

## Component authoring

### Rules for component authors

1. **Role on the inner shadow element, never the host.** Use a native `<input>` for textfield and checkbox; use `<div role="...">` for progressbar, combobox, etc.

2. **Attach shadow with `delegatesFocus: true`.** This makes the custom element a single tab stop that delegates focus to the first focusable shadow element.

3. **Use the required IDs.** The controller expects `id="role"`, `id="label"`, and `id="description"` in the shadow DOM. Do not rename them.

4. **Start label and description spans `hidden`.** The controller reveals them only when their slot has content. Never show them unconditionally.

5. **Name slots exactly `"label"` and `"description"`.** The controller watches those exact slot names via `slotchange`.

6. **Instantiate `LabellingController` in the class body**, not in `connectedCallback`. Call `controller.connect(this.shadowRoot)` from `connectedCallback` after `innerHTML` is set.

7. **Delegate `accessibleLabelledby` and `accessibleDescribedby` to the controller.** Getters and setters should proxy to `this.#labelling.accessibleLabelledby` / `this.#labelling.accessibleDescribedby`. Reflect them as `accessible-labelledby` / `accessible-describedby` observed attributes so the properties work declaratively in HTML.

8. **Do not use `aria-labelledby` / `aria-describedby` ID attributes to reference light DOM elements from a shadow element.** ID references do not cross shadow root boundaries. Use `ariaLabelledByElements` / `ariaDescribedByElements` instead — the `LabellingController` does this for you.

9. **Do not wire labelling through `ElementInternals`.** Same-root ID attributes and `ariaLabelledByElements` on the inner role element are sufficient. `ElementInternals` is only needed for form participation (`setFormValue`, `setValidity`).

10. **For form-associated fields, keep `static formAssociated = true` and `attachInternals()` on the element class.** Pass the resulting `ElementInternals` to `FieldAssociationController`. Call `fieldAssoc.setValue(null)` for disabled fields and unchecked checkboxes so they are excluded from `FormData`.

11. **Implement `formDisabledCallback(disabled)` and delegate it to `FieldAssociationController`.** The browser invokes this lifecycle hook when an ancestor `<fieldset disabled>` (or the owning form) disables the field — a standard custom-elements API, not a Platform-Provided Behavior. Forward it (`formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }`), pass `onDisabledChange` to the controller, and compute effective disabled as `this.hasAttribute('disabled') || this.#fieldAssoc.formDisabled` — never the attribute alone. Without this, `<fieldset disabled>` has no effect on the field. See [Disabled cascade](#disabled-cascade-fieldset-disabled--form-disabling).

12. **For form-associated buttons, use `ButtonAssociationController`.** It wires keyboard activation, ARIA role, focusability, and `commandfor`/`command` dispatch as a shim until `HTMLSubmitButtonBehavior` ships broadly. Keep the form submit/reset logic in a `click` listener on the host (`internals.form?.requestSubmit()` / `internals.form?.reset()`) — the controller does not own that path.

13. **Prefer slotted labels for standalone components; use `accessibleLabelledby`/`accessibleDescribedby` properties for contextual placement.** If a field will appear inside a data grid, a multi-section form, or anywhere the surrounding structure already provides a label (table headers, section headings, shared footnotes), wire it through the `accessibleLabelledby`/`accessibleDescribedby` properties rather than requiring consumers to duplicate that text in a slot. Both sources can be active simultaneously — the controller merges them.

14. **For combobox:** put `role="listbox"` in the shadow DOM and reference it with `aria-controls` by same-root ID attribute. For the active option — which lives in the light DOM — use `ariaActiveDescendantElement` (cross-root element ref). Fall back to assigning a stable `id` and using `aria-activedescendant` attribute if the property is unavailable.

15. **Re-check `accessibleDescribedby` + slot interactions.** The controller automatically merges both when both are present. If your component has custom re-wiring logic, ensure it follows the same merge pattern rather than treating the two sources as mutually exclusive.

16. **Exclude known axe-core false positives at the story level** — not globally. Include a `// reason:` comment and upstream issue link. Remove exclusions as Deque ships fixes.

17. **Test with a screen reader.** Verify that the accessible name and description appear in the accessibility tree for every labelling mode the component supports. Axe-core is supplementary for these patterns; screen reader testing is authoritative.

18. **Group fields with native `<fieldset>`/`<legend>` unless you specifically need encapsulation.** Legend naming is a structural browser mechanism (accessible-name algorithm) and works on custom-element hosts in the light DOM today, unmodified — do not route it through the `LabellingController`. Reach for a custom `<my-fieldset>` (shadow-DOM legend slot) only when you want the encapsulated equivalent; it must then replicate the disabled cascade itself by invoking `formDisabledCallback()` on its form-associated descendants (see [`my-fieldset.js`](./my-fieldset.js)). The native platform cascade does **not** reach a custom container's slotted fields.

---

### 1. Shadow DOM structure

The controller finds elements by the IDs `#role`, `#label`, and `#description`. Use exactly these IDs in the shadow template. Make `#label` a real `<label for="role">` when the role element is a native, labelable control (`input`, `textarea`, `select`, `button`, `meter`, `progress`); fall back to `<span id="label">` when the role element is a `<div role="...">` (combobox, progressbar) — see [Decision](#1-shadow-dom-slots-default):

```html
<label id="label" for="role" class="field-label" hidden>
    <slot name="label"></slot>
</label>

<!-- role element — native input or div with explicit role -->
<input id="role" type="text" class="textfield-input" />

<span id="description" class="field-help" hidden>
    <slot name="description"></slot>
</span>
```

> For combobox, also add the listbox in the shadow DOM and give the options their own slot:
> ```html
> <ul id="listbox" role="listbox" hidden>
>     <slot name="options"></slot>
> </ul>
> ```

### 2. Component class

```js
import {
    LabellingController,
    LABELLING_DEBUG_HTML,
    applyLabellingDebug,
} from './labelling-controller.js';

class MyTextfield extends HTMLElement {
    #labelling = new LabellingController({ onUpdate: () => this.#updateDebug() });

    constructor() {
        super();
        this.attachShadow({ mode: 'open', delegatesFocus: true });
    }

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
                <label id="label" for="role" class="field-label" hidden>
                    <slot name="label"></slot>
                </label>
                <input id="role" type="text" class="textfield-input" part="input" />
                <span id="description" class="field-help" hidden>
                    <slot name="description"></slot>
                </span>
                <div class="debug">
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

customElements.define('my-textfield', MyTextfield);
```

### 3. Adding form association

```js
import { FieldAssociationController } from './field-association-controller.js';

class MyTextfield extends HTMLElement {
    static formAssociated = true;            // must stay on the element class
    #internals  = this.attachInternals();    // must stay on the element class
    #fieldAssoc = new FieldAssociationController(this.#internals, {
        onDisabledChange: () => this.#syncDisabled(),
    });

    // ... existing labelling setup ...

    get form()              { return this.#fieldAssoc.form; }
    get validity()          { return this.#fieldAssoc.validity; }
    get validationMessage() { return this.#fieldAssoc.validationMessage; }
    get willValidate()      { return this.#fieldAssoc.willValidate; }
    checkValidity()         { return this.#fieldAssoc.checkValidity(); }
    reportValidity()        { return this.#fieldAssoc.reportValidity(); }

    formResetCallback() { this.value = this.#fieldAssoc.defaultValue; }

    // Cascade disabled from an ancestor <fieldset disabled> or the owning form.
    formDisabledCallback(disabled) { this.#fieldAssoc.formDisabledCallback(disabled); }

    connectedCallback() {
        // ... shadow template setup ...
        this.#inputEl.addEventListener('input', () => {
            this.#fieldAssoc.setValue(this.#inputEl.value);
        });
    }
}
```

### 4. Combobox extras

For a combobox, the listbox lives in the shadow DOM alongside the trigger, so `aria-controls` can reference it by same-root ID. The active option is a slotted light DOM element, so use `ariaActiveDescendantElement` (cross-root element ref):

```js
const SUPPORTS_ACTIVE_DESCENDANT = 'ariaActiveDescendantElement' in Element.prototype;

#activateOption(optionEl) {
    if (SUPPORTS_ACTIVE_DESCENDANT) {
        this.#triggerEl.ariaActiveDescendantElement = optionEl;
    } else {
        if (!optionEl.id) optionEl.id = `option-${crypto.randomUUID()}`;
        this.#triggerEl.setAttribute('aria-activedescendant', optionEl.id);
    }
}
```

---

## axe-core policy and ElementInternals

**Recommendation: document exclusions at the story level with rationale; track upstream.**

Browsers do not expose a single standard path for axe-core to read ARIA set via `ElementInternals`. Deque is actively working on this — see their [elementInternals-labeled issues](https://github.com/dequelabs/axe-core/issues?q=label%3AelementInternals) — but several gaps remain as of mid-2026. axe-core still produces false positives and blind spots for FACE (form-associated custom element) components.

The correct response is to exclude affected rules per story (not globally), treat screen reader testing as the authoritative source of truth, and revisit exclusions as Deque ships fixes.

### Known false positives

| Rule | Symptom | Why it fires |
|------|---------|-------------|
| `label` | "Form element does not have a label" fires on the custom element host | axe-core inspects the host, which has no role and no label; it doesn't look into the shadow root to find the inner `<input>` with its label wired via `ariaLabelledByElements` |
| `aria-required-children` | "Certain ARIA roles must contain particular children" fires on combobox | axe-core does not follow `slot[name="options"]` into the light DOM to find `role="option"` children |
| `duplicate-id-aria` | May fire for shadow DOM IDs (`label`, `description`, `role`) that appear in multiple component instances | Shadow-root IDs are scoped — they cannot conflict — but axe-core may flatten them |

### Known blind spots (false negatives)

| Scenario | Risk |
|----------|------|
| Label missing entirely | axe-core may **not** flag the inner `<input>` as unlabeled because it doesn't know to look for cross-root element refs; a misconfigured `accessible-labelledby` prop silently fails |
| `ariaLabelledByElements` targeting a removed element | The element ref becomes stale; axe-core won't detect this but screen readers will announce nothing |

### What to do until Deque resolves these

1. **Exclude affected rules per story, with a rationale comment and upstream issue link:**

    ```js
    // In Storybook test-runner or axe options:
    axe.configure({
        rules: [
            {
                id: 'label',
                // axe-core does not follow ariaLabelledByElements cross-root.
                // Tracked: https://github.com/dequelabs/axe-core/issues/<issue>
                // Remove exclusion once Deque ships direct element ref support.
                selector: 'my-textfield, my-checkbox, my-combobox',
                enabled: false,
            },
        ],
    });
    ```

2. **Treat screen reader spot-checks as authoritative** for labelling and form participation. Run NVDA/Chrome and VoiceOver/Safari against every component archetype at least once per release.

3. **Revisit exclusions quarterly.** Deque's stated goal is to ship internals ARIA reading, direct element refs (`ariaLabelledByElements`), and extension-related behavior in tranches targeting mid–late 2025. Check Deque's release notes and remove exclusions as fixes land.

4. **Document the policy for consumers** who run axe-core in their own test suites. Include language like:

    > These components use `ElementInternals` and cross-root element reference APIs (`ariaLabelledByElements`) for ARIA labelling. axe-core may produce false positives for `label` and `aria-required-children` rules against these elements today. These are known gaps in axe-core's shadow DOM / ElementInternals support. Verify labelling correctness with a screen reader. Track Deque's progress at [dequelabs/axe-core](https://github.com/dequelabs/axe-core/issues?q=label%3AelementInternals) and remove any exclusions from your axe config once the relevant fixes ship.

5. **Community references to share with consumers:**
    - [Benny Powers — CEM and ElementInternals](https://bennypowers.dev/posts/let-equals-equal-equals/) — explains element ref silent failure modes
    - [plasticmind — Inside ElementInternals](https://plasticmind.github.io/elementinternals-a11y/) — interactive field manual for FACE patterns
    - Deque `elementInternals` label: `https://github.com/dequelabs/axe-core/issues?q=label%3AelementInternals`

**Decision (Aug 3, 2026):**

- File a note (or a ticket) alongside field testing documenting exactly what alterations were made to tests because of Deque false positives/negatives — not just that exclusions exist, but what was changed and why, so the reasoning survives past whoever wrote the exclusion.
- Write an a11y guide before form fields release, and reference that guide from each field's docs page rather than duplicating this policy per component.
- File a separate ticket as a reminder to check back in a few months and verify whether the test alterations are still needed once Deque ships fixes — a scheduled follow-up on top of the general "revisit quarterly" guidance above.

---

## Demos

| Demo | Description |
|------|-------------|
| [Shadow DOM label and description](./demo-shadow-role.html) | Named slots — same-root `aria-labelledby`/`aria-describedby` |
| [Light DOM siblings](./demo-light-siblings.html) | `accessible-labelledby` / `accessible-describedby` properties — `ariaLabelledByElements` cross-root element refs |
| [Host role — shadow DOM label and help](./demo-shadow-label.html) | Role on the host via `ElementInternals`; label/help are shadow spans wrapping slots, wired with `internals.ariaLabelledByElements`. Covers textfield, checkbox, progress bar, combobox, and button |
| [Host role — light DOM label and help](./demo-light-label.html) | Same host-role components labelled by page-level elements via `host.ariaLabelledByElements` |
| [Hybrid with toggle](./demo-hybrid.html) | Both patterns in one component; toggle button switches live between slotted and sibling mode |
| [`referenceTarget` labelling](./demo-reftarget.html) | Same four components wired with `shadowRoot.referenceTarget = 'role'` — no `LabellingController`, no JS wiring; requires a browser flag (instructions on page) |
| [Form association](./demo-form.html) | `textfield-form`, `checkbox-form`, `combobox-form` — `FieldAssociationController` + `button-form` alongside native equivalents |
| [Platform-Provided Behaviors shim](./demo-form-behaviors.html) | `button-behaviors` using `ButtonAssociationController` — dialog, popover, form commands, and custom `CommandEvent` with cancellation |

---

## Follow-up actions

Decisions and open questions from review threads that need a ticket (or similar tracked follow-up) rather than being fully resolved in this doc. Each links back to the section with full context.

- [ ] **Slot API consistency (default vs. named slots).** Settle the rule for when a component's label is a named slot vs. a default slot, audit existing components against it, and scope migration work for anything found out of compliance. Part of the code-quality initiative, tracked separately from this RFC — recommended while affected components are still in Beta. See [Open question: default vs named slots for label content](#open-question-default-vs-named-slots-for-label-content).
- [ ] **`setValidity()` on `FieldAssociationController`.** Add the pass-through so `reportValidity()` has something to actually report; explore whether every field type needs to expose `setValidity()` / `reportValidity()`, or only a subset. See [`FieldAssociationController`](#fieldassociationcontroller).
- [ ] **`setFormValue`'s `state` argument and `FormData` values.** Test, and expose if needed, the second `state` argument on `setValue()`; ensure `setValue()` can accept a `FormData` object for multi-value fields (e.g. a future multi-select combobox). See [`FieldAssociationController`](#fieldassociationcontroller).
- [ ] **Autocomplete handling.** Not yet tested against any field component. See [`FieldAssociationController`](#fieldassociationcontroller).
- [ ] **Whether `ButtonAssociationController` is needed at all.** Explore whether a native `<button>` in the shadow DOM already covers keyboard activation, focus, and role without the shim — Space did not activate the button in this repo's demos. See [`ButtonAssociationController`](#buttonassociationcontroller).
- [ ] **Whether a dedicated `RadioGroupController` is needed.** Determine whether the responsibilities it composes are better consumed directly, without a wrapping controller — timeboxed to 0.5–1 sprint point; can land as a PR-as-RFC. See [`RadioGroupController`](#radiogroupcontroller).
- [ ] **`swc-option` as the only supported combobox option.** No ticket needed today, but any accessible use case `swc-option` doesn't support should become a feature request against combobox/option (or grounds for a new component) rather than a reason to hand-author option markup. See [Combobox](#combobox).
- [ ] **Deque / axe-core test alterations.** Document exactly what was changed in tests because of Deque false positives/negatives, and why — not just that an exclusion exists. See [axe-core policy and ElementInternals](#axe-core-policy-and-elementinternals).
- [ ] **a11y guide before form fields release.** Write the guide and reference it from each field's docs page instead of duplicating axe-core policy per component. See [axe-core policy and ElementInternals](#axe-core-policy-and-elementinternals).
- [ ] **Quarterly Deque re-check reminder.** File a scheduled ticket to verify in a few months whether the test alterations above are still needed once Deque ships fixes. See [axe-core policy and ElementInternals](#axe-core-policy-and-elementinternals).

---

## Run locally

```bash
npm install
npm start
```

Open [http://localhost:8080/index.html](http://localhost:8080/index.html).

---

## Further reading

### What comes after `HTMLSubmitButtonBehavior`

The Platform-Provided Behaviors proposal is designed to be extensible. The next strategically significant behavior would be **label association** — letting a custom element claim `<label for>` wiring and participate in the browser's click-to-focus chain.

This is complementary to `referenceTarget`, which handles `aria-labelledby` cross-root resolution but does not wire `<label for>` clicks or the `labels` property. Track both as browsers move toward shipping `referenceTarget` unflagged and the Platform-Provided Behaviors proposal progresses.

| Gap | `referenceTarget` | A future label behavior |
|-----|------------------|--------------------------|
| `aria-labelledby` from external element resolves to inner input | ✅ Closes | — |
| `<label for>` click focuses inner input | ❌ Does not help | ✅ Would close |
| `labels` property returns associated `<label>` elements | ❌ Not addressed | ✅ Would mirror `HTMLInputElement.labels` |
| `LabellingController` and `accessible-labelledby`/`accessible-describedby` become unnecessary | Partially | More fully |

### [Inside ElementInternals — an interactive field manual](https://plasticmind.github.io/elementinternals-a11y/) (plasticmind)

An eight-module interactive curriculum that teaches `attachInternals()` from the ground up — form participation, constraint validation, ARIA semantics, and real-world component archetypes.

### [Let Equals Equal Equals](https://bennypowers.dev/posts/let-equals-equal-equals/) (Benny Powers)

This article covers a silent failure mode in cross-root element refs: assigning `ariaLabelledByElements` across a shadow boundary succeeds without any error, but the getter returns `null` and screen readers receive nothing. It explains why putting the role on an **inner shadow element** — and keeping ARIA attributes in the same root — avoids the problem entirely.

---

## References

- [`Element.ariaLabelledByElements` (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaLabelledByElements)
- [`Element.ariaDescribedByElements` (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaDescribedByElements)
- [`Element.ariaActiveDescendantElement` (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaActiveDescendantElement)
- [`ElementInternals` (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals)
- [Can I use — ariaLabelledByElements](https://caniuse.com/?search=ariaLabelledByElements)
- [Can I use — ariaDescribedByElements](https://caniuse.com/?search=ariaDescribedByElements)
- [Can I use — ariaActiveDescendantElement](https://caniuse.com/?search=ariaActiveDescendantElement)
- [Can I use — ariaControlsElements](https://caniuse.com/?search=ariaControlsElements)
- [Can I use — referenceTarget](https://caniuse.com/?search=referenceTarget)
- [Deque axe-core elementInternals issues](https://github.com/dequelabs/axe-core/issues?q=label%3AelementInternals)
- [Reflected ARIA attributes guide (MDN)](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Reflected_attributes)
- [WHATWG html#12150 — Platform-Provided Behaviors (Stage 1)](https://github.com/whatwg/html/issues/12150)
- [WHATWG html#12409 — Platform-Provided Behaviors spec PR](https://github.com/whatwg/html/pull/12409)
- [MSEdge explainer — ElementInternalsType / Platform-Provided Behaviors](https://github.com/MicrosoftEdge/MSEdgeExplainers/blob/main/ElementInternalsType/explainer.md)
- [Blink-dev Intent to Prototype — Platform-Provided Behaviors](http://www.mail-archive.com/blink-dev@chromium.org/msg15958.html)
- [Blink-dev Intent to Ship — Platform-Provided Behaviors](http://www.mail-archive.com/blink-dev@chromium.org/msg16533.html)
- [W3C public-html thread — Platform-Provided Behaviors](https://lists.w3.org/Archives/Public/public-html/2026Jun/0001.html)
