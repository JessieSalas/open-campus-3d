# What the files establish

The workbench turns the drawing itself into a measurable record. A selected point belongs to an indexed face. A face belongs to one rigid frame. Each frame has a parent transform at each of 241 samples. This makes it possible to revisit the same location on a moving surface, to trace its motion, and to state exactly which physical questions remain open.

## Two checks that changed the interpretation

The [earlier solver study](../robots/TIMING.md) held each rig still, then measured repeated motions after warm-up. The portable animation clips instead include acceleration, full motion and settling. I compared the actual binary glTF animation channels against a fresh replay of the original solvers, then independently evaluated every exported sample from the GLBs using a separate binary64 reader with no renderer code.

At each sample I computed the lowest transformed vertex of the final ankle-roll link or paw. I treated Y ≤ 0.5 mm as near the plane. Between adjacent near-plane samples of the same foot I measured the XZ displacement of its ankle or paw pivot, including the root translation. This selects pairs from geometry alone. The solver flags were compared afterward.

| Action | Consecutive low pairs | Largest horizontal step | Sample pair | Frames with no low foot |
|---|---:|---:|---:|---|
| G1 walk | 298 | 8.40336 mm | 37 → 38 | 0 |
| G1 turn | 335 | 0.15959 mm | 22 → 23 | 0 |
| Spot trot | 586 | 0.20385 mm | 195 → 196 | 1 at 202 |
| Spot turn | 664 | 0.16921 mm | 172 → 173 | 1 at 179 |

**G1 startup.** During left stance the prescribed root advances 14.667 mm between samples 37 and 38. The desired support point reaches the rig’s fitted −235 mm local Z limit in [g1.mjs](../robots/g1.mjs). The foot moves by approximately 8.4 mm before lift. The IK residual remains small because it measures closure against the clamped target. The visible slide and the small residual answer different questions.

**Spot settling.** In each exported clip one sample has all four paws beyond the 0.5 mm band. The lowest tread vertex is 0.57302 mm or 0.57304 mm respectively. That classification changes if the threshold is relaxed. No force estimate or inference about flight follows from this discrete pose. The armature and exported clips remain unchanged. The inspector links directly to all three events.

The independent reader visited 163,973,026 transformed vertices across six clips and 1,446 samples. Its largest component difference from the live-derived world bounds was under 0.00043 mm. The 2,892 individual ankle or paw samples agreed with the solver flags in these clips. The evidence covers stored samples. glTF interpolation at unsampled times is a separate question.

## An exact local bound for the imported G1 surfaces

[check-source.py](../robots/check-source.py) verifies the pinned URDF, license and 36 binary STLs by SHA-256. It compares all joint origins and native limits, axes and ancestry with the accompanying model record. For each of the 36 inertial entries it checks the mass, center and six tensor values. All source inertial origin rotations are zero. Four further link frames have no mass entry. The model description sums to 35.11514202 kg. The fitted visor and panel accents carry no assigned mass.

The source and stored visual mesh have the same ordered triangles after the native vector transformation (X, Y, Z) → (Y, Z, X). The 382,618 vendor triangles yield 1,147,854 ordered corners. RMS displacement is 0.00111690 mm. The largest observed displacement is 0.00303561 mm. These statistics weight repeated corners according to their occurrence in the index list.

There is a strict bound as well. All stored coordinates are finite binary32 values in metres. Multiplication by 2¹⁴⁹ puts every coordinate on the integer lattice exactly. For each distinct paired corner, let D be the integer difference on that lattice. The checker confirms

```text
10^14 × (Dx² + Dy² + Dz²) < 31² × 2^298.
```

Consequently the distance of every corresponding pair of corners is below 31 / 10⁷ m, or 0.0031 mm. Let uᵢ and vᵢ be corresponding vertices of a source and exported triangle. For nonnegative weights λᵢ summing to one,

```text
‖Σ λᵢ uᵢ − Σ λᵢ vᵢ‖ ≤ Σ λᵢ ‖uᵢ − vᵢ‖ < 0.0031 mm.
```

This bounds the symmetric Hausdorff distance for the paired local surfaces, even if a triangle collapses. It holds after applying the same rigid transform to both members. It excludes fitted additions, separately rounded pose matrices and any discrepancy between the digital source and manufactured hardware. The displayed RMS, maximum and triangle areas use ordinary double-precision arithmetic. The strict integer comparison concerns the corner bound alone.

**Why that still leaves defects.** The source had no faces below 10⁻¹² mm² by the stated area test. Quantization collapses 40 faces under that criterion. Another 106 faces have geometric normals more than 90° from their corresponding STLs. The 146 affected source faces sum to roughly 0.253 mm². The bounds above constrain displacement, with no lower bound on triangle altitude or normal stability. A further two collapsed faces belong to the added sensor window, IDs 27 and 28 within g1-0021. All are retained and individually addressable. The browser shows the face sketch, the local normal and the first flagged face on affected pieces. The full index lists are in [source-check.json](source-check.json) and [measurements.json](measurements.json).

## Coordinates, motion and point selection

- **Space.** Right handed with X left, Y up and Z forward at zero yaw. World distance is measured in metres unless a key explicitly uses millimetres. The G1 description fields preserve X forward, Y left and Z up. Tello geometry starts in millimetres below a 0.001 scale. The workbench subtracts horizontal root translation for display only.
- **Frame transforms.** Positions are column vectors. Apply local translation × rotation × scale and multiply along the root-to-leaf chain. Orientation arrays are XYZW quaternions. The inspector replays stored samples. Degrees, radians and units appear explicitly in each export. G1 and Spot axis rows are angles. Tello rows are signed visual rates in degrees per second. The control strip uses sample times i / 60 s for i = 0 … 240.
- **Surface definition.** The link-local area is the sum of the half cross-product magnitudes of all stored triangles. The area-weighted mean of triangle centroids defines a representative surface point. Double surfaces and internal overlaps still count. A geometric centroid may lie in empty space. It is independent of mass or density. A selected surface anchor instead uses a barycentric combination on the exact clicked triangle.
- **Picking.** For each candidate frame, transform the camera ray by its inverse world matrix. Keep its new direction unnormalized. This preserves the ray parameter across differently scaled nodes. Reject disjoint bounding boxes, run the double-sided ray–triangle test, and keep the smallest positive depth beyond the near plane. The two distance anchors have stored indices and weights. An anchor directly under an auxiliary transparency effect still resolves to indexed geometry.
- **Time differences.** Path length sums 240 successive world displacements. Maximum center speed uses the largest one-step displacement × 60. Peak orientation rate uses 60 times the shortest relative quaternion angle. A displayed instantaneous scalar rate uses a central difference at interior samples and a one-sided difference at endpoints. Values are animation samples, with no claim about inaccessible motion between samples.
- **Foot study.** G1 flags use planned lift under 0.5 mm. Spot flags use the upright toe pivot at or below 32.5 mm. The actual vertex test was separately applied to the GLB. The G1 mass-center estimate is the weighted mean of poses applied to the supplied link centers. It omits unassigned mass. The Spot shank test compares the ending point of a fitted 298 mm segment with the independently positioned paw center. Tello applies the same vertex procedure to the rotating hub and blades for its rotor minima.
- **Visual scope.** An indexed piece can be an entire vendor link, a single generated trim strip, or a repeated group. An axis can have no geometry on its own frame. A virtual caliper measures Euclidean distance between two moving points, with no material-thickness or path-clearance inference.

### How one frame contributes to the apparent movement

Take the earlier and later 4 × 4 local matrices Aᵢ and Bᵢ. The world displacement of a point x is the difference between the two matrix products applied to x. Replacing transforms root first gives the identity

```text
(B₀ … Bₙ − A₀ … Aₙ)x
 = Σᵢ B₀ … Bᵢ₋₁ (Bᵢ − Aᵢ) Aᵢ₊₁ … Aₙ x.
```

Replacing transforms tip first gives a second exact split with the other frame values on each side of the difference. The inspector averages these two contributions per frame and divides by elapsed time. The vectors still sum to the finite-difference velocity. This descriptive allocation is order-dependent prior to averaging and is not unique. It measures neither work nor torque. The equations apply to kinematic frame chains, including the separately animated Spot paw.

## Data dictionary

| File | Contents |
|---|---|
| [measurements.json](measurements.json) | Model frame definitions, source metadata, 45 axis definitions and 1,129 visual piece records. Source lines are one-based. All frame IDs, triangle and vertex offsets are zero-based. |
| [pieces.csv](pieces.csv) | One row per rendered geometry record. Ordinary axes follow ancestry. Paired axes link the solver-controlled Spot paw to its leg. The innermost recorded source line is the catalog insert and the final line is the outer call when available. |
| [paths.csv](paths.csv) | 2,258 rows for the two exported clips of every piece, including travel, peak center speed, peak angular rate and sampled height interval. |
| [playback.json](playback.json) | Per-clip sample rows, axis bands, per-piece path arrays, world bounds, support profiles and encoded frame transforms. The first two studies match the two exported GLB motions. Additional study poses are local to the inspector. Decode `poses` as Base64 little-endian float32 and reshape to [241, frameCount, 7]. Each record is XYZ translation and XYZW quaternion. Scales are fixed in the frame definitions. |
| [audit.json](audit.json) | Live rig and GLB comparison. A tracked sample is one three-component translation or four-component quaternion at one stored time. Resolve antipodal quaternion signs first. The 115 tracks yield 27,715 checked samples and zero maximum component difference after float32 encoding. `fullPoseTravelMm` is the longest single centroid path in that action. |
| [source-check.json](source-check.json) | Ordered vendor corner and native metadata comparison, including lists of collapsed and severely tilted faces. |
| [glb-check.json](glb-check.json) | Independent glTF reader, all world bounds, floor thresholds, motion exceptions and numerical mismatch maxima. |
| [verification.json](verification.json) | Piece isolation, face coverage, synthetic probe rays, path reconstruction and link-velocity decomposition checks. |
| [browser-tests.json](browser-tests.json) | Offline browser checks and the HTML SHA-256. |

The 45 G1, 762 Spot and 322 Tello records refer to portable geometry only. The earlier [solver audit](../robots/AUDIT.md) also counts the translucent exposure effect and therefore reports 4,816 additional Tello triangles. The effect is procedural in the workbench. Numeric inventories and two-point measurements consistently omit it.

## Offline reproduction

Use a fresh copy to regenerate files. The basic scripts use Node 22 or newer and Python 3.10 or newer. The original measurements used Node 22.22.3 and PlayCanvas 2.24.0. All commands below run from the package root.

```sh
python3 robots/check-package.py
node robots/check-models.mjs .
python3 robots/check-source.py
node robots/verify-motion.mjs
node robots/verify-study.mjs
node robots/audit.mjs
node robots/timing.mjs
```

The geometry checks validate every catalog interval against stored positions and indices, then verify the isolated vertex attributes for every piece. For each piece a synthetic ray starts 0.002 mm along the largest face’s normal and intersects the isolated piece. This tests addressing and intersection arithmetic. It does not establish that every part is visible in an assembled robot. The velocity reconstruction checks two sample centers per piece, one per motion profile. The independent GLB audit instead measures all stored times.

To rebuild the artifacts, first copy the package into a writable working directory. The original hashes refer to the distributed files and may change under different engines or runtimes.

```sh
python3 robots/build_g1.py --offline source/unitree
node robots/export-glb.mjs .
node robots/check-models.mjs .
python3 robots/check-source.py --write
node robots/study-build.mjs
node robots/verify-motion.mjs --write
node robots/verify-study.mjs --write
node robots/build-lab.mjs
```

The original glTF validator record comes from a prior run on the unchanged GLB bytes. Optional validation uses `gltf-validator@2.0.0-dev.3.10` and `node robots/check-models.mjs . --khronos`. The [browser checks](../robots/WORKBENCH.md) separately require a Chromium binary and Playwright Core. Check the [terms](../NOTICE.md) before sharing the assets. No hardware interface is used.
