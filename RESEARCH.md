# Browser engineering notes · December 2026

### Compatibility beats peak throughput
Safari 26 added WebGPU; Chrome's Android rollout started with Android 12+ on selected GPUs, not every device.[1][2] WebGL2 is widely available, not guaranteed by a UA string.[3] Pixi still recommends WebGL for stability.[18] Three's WebGPU path is another option for a future volumetric surface.[17] For a single projected system we can skip a scene graph, bake procedural sprites and composite a 2D instrument layer over a WebGL2 sky. Feature-test context creation, retain a CPU path and cap resolution. Test loss of acceleration, not just the best case.

### Predictability under load
A variable simulation step makes results frame-rate dependent and unbounded catch-up risks a spiral.[8] Use integer hours, bounded bursts, no wall-clock catch-up on resume. Dedicated workers can exchange messages without touching the DOM.[5] Shared memory adds secure-context and isolation requirements; COOP/COEP also change embedding/resource constraints.[4][19] Clone one small snapshot; do not block on Atomics. Archetype chunks group like entities; they become interesting with thousands of them.[13] For a handful of crew, store totals, not individual jobs. Reconsider WASM only for measured kernels, not a threaded runtime with a second memory model.[14]

### Repeatable discovery
Hierarchical random draws are a useful community suggestion (search excerpt only).[6] Give each object its own stream so visiting a moon never rolls the next planet. Mix several noise frequencies for continents versus small-scale relief.[15] Keep high-detail pixels only for visible bodies. Precision loss grows with coordinate magnitude; origin shifting is an alternative to larger world coordinates.[7] Orbit elements stay in doubles; draw a local schematic, not metre positions in shader floats.

### Player decisions, not flight software
Kerbalism couples life support, radiation and resource processing.[9] The lesson for this game: expose how long a design lasts before committing to it. An ideal coplanar Hohmann transfer uses two burns and coasts for half an ellipse.[12] Show a travel time alongside the velocity bill: a bigger tank cannot keep someone breathing. Start with a moon for a short, attainable first crossing. No launch-window wait.

### Phone operations
Apple recommends 44-point frequent game controls.[16] Use 44 CSS pixels as our web target, not a physical conversion. Track two pointer IDs and their separation for pinch.[11] Keep selection separate from purchases; expose the roster even if planets overlap. Long press must never be the only route to details. Replace side-by-side instruments with a vertical flow in portrait. Stop ticking when hidden rather than returning to dead crew.
## Sources

[1] https://webkit.org/blog/17333/webkit-features-in-safari-26-0
[2] https://developer.chrome.com/blog/new-in-webgpu-121
[3] https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext
[4] https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer
[5] https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API
[6] https://www.reddit.com/r/proceduralgeneration/comments/3d98b6/procedural_generation_from_seed_steps
[7] https://docs.godotengine.org/en/stable/tutorials/physics/large_world_coordinates.html
[8] https://gafferongames.com/post/fix_your_timestep
[9] https://github.com/Kerbalism/Kerbalism
[11] https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures
[12] https://orbital-mechanics.space/orbital-maneuvers/hohmann-transfer.html
[13] https://docs.unity3d.com/Packages/com.unity.entities@1.0/manual/concepts-archetypes.html
[14] https://web.dev/articles/scaling-multithreaded-webassembly-applications
[15] https://www.redblobgames.com/maps/terrain-from-noise
[16] https://developer.apple.com/design/human-interface-guidelines/game-controls
[17] https://threejs.org/docs/pages/WebGPURenderer.html
[18] https://pixijs.com/8.x/guides/components/renderers
[19] https://web.dev/articles/coop-coep