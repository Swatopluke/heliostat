# 2. Rendering — accepted

**Context.** Maps need legible labels on phones where WebGPU may be unavailable.

**Options.** Three and Babylon 3D, Pixi sprites, raw WebGPU/WebGL2, Canvas.

**Decision.** Raw WebGL2 sky with Canvas2D chart and CPU fallback.

**Consequences.** No duplicate WebGPU pipeline; shader budget stays low. Lose built-in scene graph and lighting.
