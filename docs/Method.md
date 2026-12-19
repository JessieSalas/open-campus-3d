# What a camera can see through a gate

At Sather Gate, the test is to move sideways. If the bronze is photographed against a tree and pasted onto a rectangle, the tree slides with the gate. The model instead puts the openings on the gate and lets a separate surface behind them determine what the moving camera sees. The three screens have 714 modeled openings. This count describes the model. It is not an inventory of the real gate.

To count them independently, run `python verify_gate.py path/to/Berkeley.glb` from the repository root with the build dependencies installed. The [checker](../verify_gate.py) joins the front and back at matching 3D positions, selects the bronze edge faces, checks edge pairing and vertex neighborhoods, then counts handles on each connected shell. The three thin screens have 146, 422 and 146 handles. This topological check does not test self-intersection or correspondence to the actual monument.

## From a site to a world

1. **Scale and layout.** Register architectural measurements, aerial imagery and airborne laser returns. Fit terrain, rooflines, building envelopes and vegetation where supported. Use additional modeled detail around the intended walks. The [Berkeley](../edition/Models/Berkeley-notes.md), [UCLA](../edition/Models/UCLA-notes.md) and [Stanford](../edition/Models/Stanford-notes.md) notes document differences in evidence and modeling assumptions.
2. **Photographic appearance.** Fit public ground photographs to surfaces. Account for occluders, different years, perspective and lighting. Use procedural surfaces, synthetic material patches and inferred relief where photographs leave gaps. A texture category describes a material, with no guarantee about each texel.
3. **New views.** Render a guide from a known camera, use OpenAI image generation to propose a more detailed view and estimate relative depth with [Depth Anything 3 Base](https://huggingface.co/depth-anything/DA3-BASE). A realistic proposal can be geometrically wrong. The optional finish uses ten additional proposals per campus. These supplement earlier baked materials.
4. **Registration.** In [calibrate.py](../calibrate.py), equalize grayscale contrast, estimate dense DIS optical flow both ways and test the round trip. Scale each relative depth map by the median ratio to valid rendered depth in stable regions. Reject extreme displacement, cycle error or log-depth error. Suppress the upper parts of four Berkeley guides to protect the crest and lettering. Bound coarse RGB changes and fine luminance detail independently.
5. **Cross-view checks.** Reproject each supported point into the other cameras. Compare appearance only when axial depth agrees within `0.07 + 0.014 × depth` scene units. Agreement raises weight. Contradiction suppresses it. A weakly supported view can still contribute. Do not treat a surviving pixel as measured evidence.
6. **Rendering.** A JPEG carries the difference from the existing model about a midpoint of 128. The compressed map stores row-wise differences of 16-bit unsigned integers. After a cumulative sum per row, the upper 12 bits encode log depth `2^(code/394 − 3)` and the lower four encode confidence. The [shader](../common/player/projector.js) tests visibility and viewing angle and applies a weighted color correction. This pass never moves a vertex. Toggle **Surface detail** to see its contribution. The base scene already contains inferred detail.

## Reproduce the last pass

Install the main build dependencies and a C++17 compiler. Place the [optional Surface Lab archive](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/Surface-Lab.zip) and the [three scene input ZIPs](../README.md#build-locally) in `downloads/`. From the repository root, after activating the virtual environment, run

```sh
python calibrate.py Berkeley
python calibrate.py UCLA
python calibrate.py Stanford
python verify.py --calibration lab-results
```

The script checks the archives against the hashes in the repository. It renders the final mesh at the stored camera poses and fits the provided synthetic proposals. This starts with authored scene assets and generated inputs. It does not re-create the hand modeling, source photo registration, generative service or original depth inference. No model weights or API credentials are required. See the resulting statistics for [Berkeley](berkeley-views.json), [UCLA](ucla-views.json) and [Stanford](stanford-views.json). Versions of image codecs, numerical libraries and hardware may change the bytes. The supplied runtime maps remain available in `project/`.

## Sunnyvale as a stress test

[Sunnyvale Heritage Park Museum](https://superspl.at/scene/d5d397aa) by Damjan Cvetkov Dimitrov is an on-site Gaussian capture. Its [packaged scene](https://code.playcanvas.com/examples_data/example_sunnyvale/sunnyvale.sog) contains 3,999,361 splats. A splat is a rendering primitive. Its count tells us neither how many photos were taken nor what sensors were used. The [archive’s typical process](https://zeitgeistarchive.com/) is general background. See the [credits](Sunnyvale-credits.md).

A separate remote model combined public ground images, airborne lidar, aerial color and synthetic appearance. The comparison film aligns both views along 600 camera positions. This is a visual demonstration. The depth test uses a different set of 48 additional poses. The on-site scene informed alignment and route design, so the test is not blind. Its rendered depth is a reference estimate, with uncertainty in foliage, translucency, registration and scene changes over time.

For every supported reference pixel with axial depth from 25 through 155 reference units, count one hit if predicted depth is positive and agrees to within ±0.5 reference units after alignment. Count missing predictions as misses. Pool the 6,235,084 eligible pixels. Neighboring pixels and views are correlated.

| Comparison on the additional poses | Hits | Fraction |
|---|---:|---:|
| Previous remote model | 229,984 | 3.689% |
| Revised remote model | 265,408 | 4.257% |

The revision gained 54,935 hits and lost 19,511, a net 35,424 or **0.568 percentage points**. Most of that gain came from additional airborne support. With patch rendering held fixed, the difference between the generated-view vote and the geometry-only selection was just **0.016 percentage points**. Most distant pixels still miss the strict threshold. This is one site and an internal comparison. It cannot establish state-of-the-art performance, physical accuracy or the quality of a campus reconstruction.

[Paired changes](Changes.json) · [Grouped sensitivity and comparisons](Statistics.json). In those records `old` denotes the development camera set, `new` denotes the additional poses, and `matchedVote` and `matchedGeometry` are the fixed-patch comparison. The summaries document the comparison and do not include the reference asset or a full benchmark rerun.

## Release checks

The desktop player was exercised on macOS in offline Chromium across all 19 walks, with movement and depth occlusion checks for all nine robot and campus pairings. The workbench passed its local export checks. Each of the three robot models passed the glTF validator without warnings or errors. The campus GLBs preserve the exported mesh and camera data. Files can be large. Browser memory and GPU limits vary. Windows and Linux playback have not been tested for this release.

