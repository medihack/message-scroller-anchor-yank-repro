# MessageScroller anchor-yank repro

Minimal reproduction for [shadcn-ui/ui#11175](https://github.com/shadcn-ui/ui/issues/11175):
anchored-turn scroll bugs in `@shadcn/react`'s `MessageScroller`, using the
headless primitive with a plain-CSS 1:1 mirror of the registry
`message-scroller.tsx` classes (see `src/styles.css` — every class that
affects layout or measurement is mapped; the load-bearing one is
`MessageScrollerItem`'s `[contain-intrinsic-size:auto_10rem] [content-visibility:auto]`).

```bash
npm install
npm run dev
```

The right-hand panel logs, purely imperatively (logging never mutates the
observed layout): every programmatic viewport scroll, tail-spacer height
changes, and viewport-relative movements of the anchored row.

## Buttons

**Bug 1 — placeholder defeats the tall-turn guard.** Appends a
viewport-filling user turn + working row in one commit. The anchor pass
measures the fresh row as its 10rem placeholder, so a spacer is reserved;
one frame later the real height resolves, the spacer recomputes `>0 → 0`,
and the handoff performs exactly the yank its guard comment says it exists
to prevent (`ANCHORED ROW MOVED: 80 -> -497`).

**Bug 2 — handoff fires on non-reply growth.** Appends a short prompt
(real height < 10rem, so Bug 1 cannot interfere) + working row. The turn
anchors with a real-height spacer (168px). Working scaffolding then grows
(activity panel, approval card, status line) and drains the spacer to 0
with **zero reply text streamed** — follow-output engages, and the first
actual reply chunk drags the anchored prompt off the top
(`ANCHORED ROW MOVED: 63 -> -173`). The docs say the handoff happens "once
the reply fills the viewport"; here no reply exists at handoff time.

**Bug 3 — `defaultScrollPosition="last-anchor"` falls back to `"end"`.**
Remounts the scroller ("reopen a saved thread") with an overflowing last
reply. At the first-content pass the unrendered reply measures as its
10rem placeholder, so the "last anchored turn already fits" check passes
wrongly and the opener falls back to the absolute end
(`OPENED AT: scrollTop 1693 of max 1693; anchored row top -810`).

## Control checkbox

"registry item styling (content-visibility)" toggles the placeholder pair
on the items:

| | styling ON (registry default) | styling OFF |
|---|---|---|
| Bug 1 | yank to end | turn held at top (intended) |
| Bug 2 | handoff with zero reply | **still** handoff with zero reply |
| Bug 3 | opens at end | opens at anchor (documented) |

Bugs 1 and 3 are the placeholder measurement conflict; Bug 2 is a design
gap in the handoff trigger, independent of measurement.

## Side quest

In Bug 2 the reply chunk is deliberately appended in its own commit. If
the working row instead unmounts in the *same* commit the reply mounts
(a natural thing for a chat app to do), the same-count reconciliation
re-anchors to the **oldest never-registered** anchor and teleports the
viewport to the very top of the transcript — that is
[#11128](https://github.com/shadcn-ui/ui/issues/11128)'s mount-time
registration gap amplifying through the documented
`scrollAnchor={role === "user"}` pattern.

## Versions

`@shadcn/react` 0.3.0 (also reproduces on 0.2.1 — the published
message-scroller dist is identical between the two), React 19, Vite 8.
