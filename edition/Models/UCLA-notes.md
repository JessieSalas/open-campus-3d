## Revision 6

Only this optional exposure variant darkens the rear faces of the two side arcades according to an estimated projected solid angle of the twelve openings. The change followed inspection of archival comparisons and constitutes a post-hoc adjustment.

The revised mesh contains 1,301,105 triangles and 19 materials. Earlier counts below refer to the preceding build.

## Revision 6

Both ends of the Royce loggia now open into modeled lateral passages. The brick landing, circular inlays, side arches, hangers and seat courses are reconstructions. They use repeated elements and match visual cues rather than an independent survey. The original five walks retain their coordinates and cameras.

The revised mesh contains 1,301,105 triangles and 19 materials. Earlier counts below refer to the preceding build.

# Dickson Plaza, UCLA

Five continuous 25-second walks connect the plaza, Royce Hall, Haines Hall, Kaplan Hall, Powell Library and the Shapiro Fountain perimeter. They share a single metric scene. The camera starts near eye level and follows a graded path through the courtyard. The entrance and crossing walks continue up seven modeled stairs into the shaded portico. Both end before any approach to the closed doors.

| Route | Distance | What to inspect |
|---|---:|---|
| Royce Hall entrance | 38.19 m | A full view of the towers, followed by an ascent through the center bay |
| From arch to arch | 32.83 m | Walk through the west bay, across the covered arcade and out toward Powell |
| Dickson Plaza | 37.78 m | Paving joints, inset arches, carved lettering and the twin towers |
| East to Powell | 43.37 m | Side elevations, stairs, flagpole and the Powell Library entrance |
| Fountain walk | 41.44 m | Lawns, tree silhouettes, the west wing and oblique views of Royce |

## How the scene was made

**Architecture.** The site frame comes from an earlier architectural registration of Royce Hall, 2023 USGS laser returns and a 2022 USDA aerial mosaic. Public photographs taken at different times supply most of the principal masonry. Three calibrated Royce images are rectified at their original resolution. Other elevations use architectural controls and planar image correspondences. Curved openings are cut into the geometry, and recessed surfaces take separate material coordinates. Small stairs, rails, planted edges and other foreground details have real geometric depth.

**The portico.** In the frontal photograph the side lamps sit farther apart than the door centers. This is consistent with pendants several metres in front of the doors. Moving across the portico now reveals the brickwork and stone behind each lamp. The stepped stone profiles, panel bevels, pediment returns, groin vaults, fixtures, tiled landing and shade within the arcade are reconstructions. The close views show inferred shapes and reused textures. The available photographs do not resolve all of those details or determine exact construction dimensions.

**Exposure and sun.** The new surfaces use three calibrated source photographs to estimate the brightness of the shade relative to the outer stone. A geometric visibility test through both ends of each lower opening casts soft-edged light onto the landing and west wall. These are lighting estimates for a fixed environment. The door detail and differences in illumination can be judged up close, although the room behind the doors is outside the scene.

**Color.** Twenty-four edited images begin with known camera poses, rendered material classes and axial depths. A forward and reverse flow check on normalized image structure reduces local drift. Each receiving surface sample projects into these source cameras. Material, depth, viewing incidence, sample density, boundary confidence and cross-view agreement influence its weight. Broad tone and small-scale detail are treated separately. Historical textures have higher priority on lettering and well-covered walls. Ground transfer retains modeled shadow contrast where possible. The result is baked into shared surface textures before playback. The edited views are proposals and can disagree with the actual site.

**Vegetation.** The survey gives approximate crown locations and extents. Procedural branches, leaf clusters and surface-attached grass and shrub silhouettes supply near-field texture. Thirty additional perspective depth charts cover portions of the crowns and peripheral gaps. Their relief uses projected survey distributions and, for selected edited views, a monocular depth prior. We restrict compression and stretch over a box of camera centers, with a continuation through hidden chart regions. The spatial check covers those charts only. In the earlier three exterior walks only, the measured chart share averaged 7.19% of the image. The two new walks extend outside that camera volume.

**Light.** A rotated environment map from a different location approximates a morning sun at 20.17 degrees elevation. The original exterior geometry receives a 96-direction estimate of incident visibility, softened direct shadows, leaf coverage and an approximate indirect contribution. Color and shadows in the source photos cannot be fully separated. Three static environment probes add angle-dependent reflections to selected windows and the pool. The 66,252 broad Gaussian primitives supply distant support, with no learned directional appearance. Many samples never appear behind the nearer geometry.

## What to trust

The reconstruction is a historical composite of the plaza. Key photos of Royce date to 2019 and 2020. The work provides no 2026 site survey. The tower facade is better supported than the outer elevations, undercrofts, internal stairwells, vegetation and distant edges. Some repeated ornament, leaf silhouettes, paving patterns, occluded detail and deep shadows are invented or reused. Generated content may include spurious objects or marks. Extrapolating behind buildings or beyond the plaza exposes missing surfaces. The fountain has a static pool without jets. The earlier exterior walks do not show the pool surface. People, events and the 2024 encampment are outside the reconstruction.

The model combines 1,254,401 indexed triangles with 18 materials and 66,252 background primitives. The five routes contain 600 frames each, at 960 × 600 and 24 fps. Coordinates are metres, with x approximately east, y up and z approximately south. A camera has world eye E and rows of R equal to image right, down and forward. For world point X, project R(X − E) with K and sample at half-integer centers. Texture origin is at the top left. The camera volume for the chart proof has bounds [−10.15, 10.15] × [0.79, 3.31] × [6.8, 56.1] in the site frame. These are bounds for a mathematical check, independent of collision safety.

The previous UCLA reconstruction provides the outdoor survey, historical image registration and chart research. The new entrance model keeps those camera coordinates. The indoor route has no independent reference walk. Keep the separate credits document with the model.
