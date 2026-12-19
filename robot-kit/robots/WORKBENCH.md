# Working with the model inspector

The HTML runs by itself, including from a local file. WebGL 2, JavaScript modules, import maps and local Blob execution must be available. If an organization restricts those features, use an approved browser or import the GLBs separately. The included browser exercise covers Chromium, including narrow layouts. No claim of compatibility with every device is made.

## Movement

The default camera points from the front-left quarter. Positive X is the model’s left, positive Y up and positive Z forward at zero heading. Drag to orbit. Select a view at lower left for an aligned inspection. Wheel or pinch to zoom. The scale bar is valid at the current orbit center and changes with distance.

Choose an axis. The curve shows the selected clip’s samples. Click or drag on the graph to seek. The bars below it show the complete interval in gray, the observed range in green and the current value as a dot. G1 uses the pinned URDF intervals. Spot uses a mapped SDK reference convention with uncalibrated signs and origins. Tello uses a ±1,800°/s display scale. The axis number in the inspector starts at 1 and the data ID starts at 0.

**Details** gives the world pivot and axis in this pose, the frame, native G1 parameters when available, and linked geometry. A paw follows the Spot leg solution through a separate upright branch. The interface associates it with the three leg axes without adding them to its ancestry. **Feet** or **Attitude** opens the pose study and its CSV. The amber state highlights unusually large motion while near the floor or a sample without any foot inside the height band. It is a diagnostic of the drawing.

The motion challenges are deliberate. Check **G1 → Walk → Feet → Left peak** to inspect startup. For Spot, check **Trot → Feet → No flag** and then **Turn → Feet → No flag**. Compare the actual vertex minima to the half-millimetre threshold. The [measurement notes](../studies/README.md) explain why a fixed-speed test could miss both.

## Surface inspection

A click casts a ray through the active camera. It selects the closest positive two-sided triangle intersection beyond the near plane. The transparent rotor exposure pass is skipped. Selection pauses playback. The orange point follows that local surface as the object moves. Picking from **Pieces** instead uses the area-weighted centroid. A thin internal component may be obscured even while selected. Use **Isolate** to see it by itself, with the original vertex attributes. The isolated rotor blades become opaque.

**Details** includes the render material, local bounds, computed surface area, centroid, motion, transform chain and source file. **Examine a face** accepts a zero-based triangle number within the selected piece. The diagram preserves proportions but rotates the face into its own plane. The warm marker denotes a selected surface point. Each G1 manufacturer surface also has a pinned source URL and digital comparison. Use the direct buttons on affected parts to examine examples where geometric normals changed materially or faces collapsed.

| Input | Action |
|---|---|
| Space | Play or pause when the studio has keyboard focus |
| Left / right arrows | Move one 1/60 s sample |
| 1 / 2 / 3 | G1, Spot, Tello |
| F or Escape | Frame the complete model, or dismiss an open panel with Escape |
| C | Center the view on the selected pivot or piece |
| I | Isolate or restore a selected piece |
| M | Toggle the local XYZ box or rotation axis and its normal plane |
| D | Place two moving surface points and track their three-dimensional separation |
| T | Project a motion trail over the model |
| L | Toggle the selected label |

The trail uses the selected pivot, exact picked point or piece centroid in the centered studio coordinates. Small dots are quarter seconds, larger dots whole seconds. Future samples appear orange. Trail segments and measurement anchors are projected through geometry to keep them visible. The two-point distance is straight through space and may pass through the model. After placing both points you can change the clip while keeping their local coordinates. A third click starts a new measurement.

## Saving measurements

**Export** works offline. The table of model records includes all axes and per-piece provenance. The axis CSV stores the root trace and one signal per axis. The movement study exports world bounds, pivots, lowest drawn vertices, the G1 metadata mass center where applicable and per-foot or rotor state. Select a piece for a JSON report with its current world matrix and a centroid path CSV. Pick two points for a distance CSV and local anchor JSON.

All CSVs from the inspector have a header plus 241 data rows. Sample 0 is at zero seconds and sample 240 at four seconds. The animation advances in discrete samples. At high playback speeds, busy displays can skip intermediate draws. A repeating clip holds the last sample for one tick before restarting. Step or scrub for exact sample access. The computation is independent of display frame rate. With reduced motion enabled, selecting a model starts paused.

## Browser regression exercise

Run from the distribution root. These checks alone need Playwright Core and Chromium. Install them separately or use an existing development installation. Set `CAMPUS_CHROMIUM` to a compatible Chromium executable when outside Playwright’s default search location. Set `CAMPUS_GPU=metal` only where appropriate. `CAMPUS_SCREENSHOTS` optionally points to a folder for visual checks.

```sh
node robots/inspect-test.cjs
```

The test opens a fresh offline context, loads the standalone HTML by local URL, checks all links from the 45 axis rows to associated surfaces, places model points, validates downloaded records and exercises five viewport sizes. It records any HTTP requests as failures. The included [test record](../studies/browser-tests.json) identifies the browser and document digest for this build.
