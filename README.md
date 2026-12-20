# Open Campus 3D

Three California campuses you can walk through offline. Take Spot across Stanford’s Main Quad, look up through the ironwork at Sather Gate, or fly a virtual camera under the arches at Royce Hall.

[![Sather Gate, Royce Hall and Memorial Church rendered from the three worlds](docs/campuses.jpg)](https://github.com/JessieSalas/open-campus-3d/releases/latest)

**[Download all three worlds and robots](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Open-Campus-3D.zip)** · [Robot models only](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Robot-Models.zip) · [All files and checksums](https://github.com/JessieSalas/open-campus-3d/releases/tag/v1.1.0)

Extract the desktop ZIP (320 MiB) and open **index.html**. Pick one world at a time in a current desktop browser with WebGL 2 and hardware acceleration. Everything needed for playback is in the archive. No installation, account, cloud inference or API key is required. The source ZIP that GitHub generates is for developers.

| World | Walks | Triangles | Editor files | Sources |
|---|---:|---:|---|---|
| UC Berkeley · Sather Gate, Upper and Lower Sproul | 8 | 1,407,778 | [GLB](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Berkeley.glb) | [Credits](edition/Models/Berkeley-credits.md) · [Notes](edition/Models/Berkeley-notes.md) |
| UCLA · Dickson Plaza and Royce Hall | 5 | 1,301,105 | [GLB](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/UCLA.glb) · [PLY](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/UCLA-detail.ply) | [Credits](edition/Models/UCLA-credits.md) · [Notes](edition/Models/UCLA-notes.md) |
| Stanford · Main Quad, Memorial Church and Hoover Tower | 7 | 2,538,914 | [GLB](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Stanford.glb) · [PLY](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Stanford-detail.ply) | [Credits](edition/Models/Stanford-credits.md) · [Notes](edition/Models/Stanford-notes.md) |

Each GLB includes the fixed, textured surfaces, animated cameras and a credit record. The PLYs hold additional Gaussian detail for the two scenes that use it. Use the desktop edition for the sky, projected materials, robots, depth view and interactive controls. Keep the corresponding credit file with every export.

## Try this first

1. In Berkeley, choose **Both sides of Sather Gate**. Watch the background move through the bronze screens. Switch to depth to inspect their openings.
2. Drag to look around. Use **WASD** to move, **Q / E** to change height, **T** to switch routes, **R** to return and **H** to hide the interface. Try toggling **Surface detail** at the same camera position.
3. Choose the Unitree G1, Spot or Tello EDU in the robot menu. Compare the view at different heights. Open the separate workbench to isolate a part or export its movement.
4. Select **Hoover Tower** in Stanford’s route menu, or [open the tower view in your browser](https://thesis.do/open-campus?campus=stanford&walk=7). Scroll or pinch to zoom the lens while standing in the Quad. The tower is a distant landmark.

The [robot kit](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.1.0/Robot-Models.zip) contains three animated GLBs, six motion clips, part indexes, a self-contained inspector and source. See [motion and dimensions](robot-kit/robots/README.md) and [model limitations](robot-kit/robot-fidelity.md).

### Movement in version 1.1

The camera and robots stay inside a separate boundary for each campus. The viewer combines the reconstructed floor, local clearance and the parts of each plaza covered by the model. It checks intermediate positions during wheel and pinch movements. Distant scenery remains visible. Use **R** to return to the route.

Tello now travels at 0.72 scene units per second in open space, or 1.65 with **Shift**. Use **Q / E** to descend or climb. These are viewer controls, independent of the hardware specifications.

## How it works

Public photographs, airborne lidar, aerial imagery and architectural references establish the scene. Some surfaces are inferred. An optional layer fits small appearance changes from generated views to the existing mesh. Moving the camera exposes depth errors, so the player checks visibility each time it samples a view. See [the method, reproducible surface experiment and Sunnyvale comparison](docs/Method.md).

The locations combine different years. Their appearance, scale, clearances and routes are approximate. The robot rigs display prescribed motion. Use them for animation, route visualization and camera studies. Real navigation, obstacle clearance, contact forces and control performance require separate measurements.

## Build locally

Use Python 3.12 with the packages in [requirements.txt](requirements.txt). Allow several GB of free space for archives, intermediate geometry and exports. From a fresh checkout on macOS or Linux run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python build.py
```

The build downloads four [pinned 1.0 source archives](archives.json), verifies their SHA-256 digests and creates `out/index.html`, three HTML worlds and the editor files. The [tower builder](common/hoover.py) adds the new landmark and seventh route to a temporary copy of the Stanford inputs. On Windows use `.venv\Scripts\python.exe` if your machine has compatible dependency wheels. To work offline, first download [Berkeley](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/Berkeley-inputs.zip), [UCLA](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/UCLA-inputs.zip), [Stanford](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/Stanford-inputs.zip) and the [robot kit](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/Robot-Models.zip) into a folder. Then use `python build.py --assets /path/to/folder --offline`. Add `--check` for verification only or `--output /path/to/new-folder` to choose a different build destination. The builder refuses to overwrite an existing edition.

After building, run `node verify_limits.cjs` to test the route samples, stairs, walls, height limits and background exclusions in all three finished worlds.

To rebuild the robots independently use [robot-kit](robot-kit/README.md). To capture the first Berkeley walk install Node.js 22, playwright-core and FFmpeg, point `CAMPUS_CHROMIUM` to Chromium and run `bash run.sh Berkeley 1`. The capture and browser test scripts use macOS Metal. The prebuilt worlds require no build tools.

## Reuse

Original code is [MIT licensed](LICENSE). Original visual contributions and adaptations are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) where rights apply. Retain attribution, describe changes and observe applicable ShareAlike terms. Third-party components retain their licenses, including Unitree’s BSD 3-Clause terms and PlayCanvas’s MIT notice. See [credits for all visuals](CREDITS.md) and [robot notices](robot-kit/NOTICE.md).

OpenAI tools assisted with implementation, synthetic appearance and documentation. No university, museum or hardware manufacturer sponsors this independent project.
