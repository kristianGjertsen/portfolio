# Page transitions

`PageTransitions` wraps the route content in `App.tsx`. It owns the single
header, WebGL canvas and animation clock. Pages keep their existing `Layout`
and footer; the shared context suppresses their local headers and the home
page's local canvas. The canvas and idle clock stay mounted across navigation.

## Navigation rules

- The visited pages are a singly linked stack (`tail.previous`). New paths append
  and move the view right; the incoming content enters from the right.
- Selecting an ancestor moves the view left and makes that node the tail. All
  newer nodes are discarded. A discarded page counts as new if visited again.
- Orientation flips on every actual page change, regardless of stack depth or
  direction. Selecting the current path, changing query parameters or a fragment
  does not flip it.
- Browser back/forward use these same rules. Browser history and the visited
  stack are deliberately different: forward can visit a page removed from the
  stack, in which case it appends again.
- During an animation, finish the current journey and then use the latest URL.
  Intermediate destinations that were never displayed are not added to the stack.
- The stack, last orientation and per-page scroll persist in session storage.
  Refresh restores them; an unrelated direct link starts a new stack. Unavailable
  storage falls back to an in-memory stack.

## Rendering

`ribbon.js` builds three alternating tiles with shared seam rings and collars at
both ends. The central body retains the original geometry. A camera uniform
moves to the neighbour; at completion, the periodic mesh is rebased without a
visible shape/normal change. Surface normals are calculated before translated
positions lose precision. The existing glass fragment shaders remain unchanged.

The renderer calls the content animation on its own frame before drawing, so
both use one eased progress value. Reduced motion completes immediately. The
same navigation runs with static backgrounds when WebGL is unavailable.
Outgoing content is inert; after arrival, focus moves to the heading (or main
landmark) without resetting the restored scroll. The header remains usable,
including during transitions.

## Verification

- `npm run test:transitions`: linked stack, truncation, browser-history rules,
  refresh, both seams, and visual equivalence before/after rebasing (also with
  pointer interaction).
- `npm run test:glass-arc`: all original mirror/join tests plus ribbon tests.
- `npm run dev`: test the real site at the URL printed by Vite. The earlier
  `/experiments/glass-arc.html` remains an isolated geometry preview.

Manual cases: visit several pages and jump to an early one; revisit a discarded
page; click several links during a transition; use browser back/forward; reload
a scrolled page; open a direct link; resize on mobile; enable reduced motion;
disable WebGL. The same canvas should survive every route change.
