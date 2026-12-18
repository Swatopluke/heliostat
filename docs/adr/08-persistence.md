# 8. Persistence — accepted

**Context.** Checkpoints must survive reload without an account.

**Options.** localStorage, server, IndexedDB.

**Decision.** Versioned IndexedDB structured clone, pause on restore, reject unknown versions.

**Consequences.** Add explicit migration before changing schema; clearing site data loses progress.
