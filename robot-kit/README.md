# Robot source

[Download the complete, runnable kit](https://github.com/JessieSalas/open-campus-3d/releases/download/v1.0.0/Robot-Models.zip). It includes the inspector, GLBs, part indexes, validation results and SHA-256 manifest. In the extracted kit, open `Robot-Workbench.html`. The [inspection guide](robots/WORKBENCH.md) covers picking, measuring and exporting traces.

The repository includes the source data needed to rebuild these artifacts. From this folder with Node.js 22 and Python 3.12, run

```sh
node robots/export-glb.mjs .
node robots/check-models.mjs .
python3 robots/check-source.py
node robots/verify-motion.mjs
node robots/verify-study.mjs
node robots/build-lab.mjs
```

These commands write the three GLBs, component indexes and HTML inspector into this directory. The original release uses the bundled measurements. If you change the meshes or motion, regenerate the studies as documented in [measurement methods](studies/README.md). The archive-only checksum test expects an unmodified release ZIP extraction. See [motion](robots/README.md), [limitations](robot-fidelity.md) and [licenses](NOTICE.md).
