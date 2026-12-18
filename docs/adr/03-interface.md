# 3. Interface — accepted

**Context.** Precise controls need keyboard and touch parity.

**Options.** React, Preact, Solid, immediate-mode canvas, DOM.

**Decision.** DOM instruments, SVG schematics and canvas picking.

**Consequences.** No hydration; preserve focus and scroll during updates manually.
