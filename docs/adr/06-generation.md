# 6. Generation — accepted

**Context.** Exploration order cannot alter a world.

**Options.** Global random stream, keyed streams, noise library.

**Decision.** Seeded independent streams and local layered noise; generate only one system, lazy detail cache.

**Consequences.** Save generated records with version, bound visible textures. No global universe array.
