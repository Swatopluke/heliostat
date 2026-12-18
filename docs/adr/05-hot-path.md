# 5. Hot-path — accepted

**Context.** One aggregate habitat does not warrant a native runtime.

**Options.** Rust/WASM or JS.

**Decision.** Profile TS before moving kernels.

**Consequences.** Revisit when p95 burst exceeds 8 ms after allocation profiling.
