# 1. Build — accepted

**Context.** We need typed worker messages and small static builds.

**Options.** JS, TS/Vite, compiled engine.

**Decision.** TS strict plus Vite.

**Consequences.** Separate tsc gate; no server or engine runtime.
