# 4. Simulation — accepted

**Context.** Accelerated time must not drift with frame rate.

**Options.** ECS library, object graph, custom records.

**Decision.** Custom component records, one dedicated worker, integer one-hour ticks, bounded batches.

**Consequences.** Message snapshots cost a copy; avoid SharedArrayBuffer and isolation headers. Pause when hidden.
