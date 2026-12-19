# Foot contact under different display schedules

Each row below starts with a new model. I hold it still for half a second, then run the indicated profile for six seconds on level ground. I score consecutive supporting pivot samples after a one-second warm-up. Horizontal displacement uses only world X and Z. Three-dimensional displacement also includes vertical lift inside the 0.5 mm contact band. All values are millimetres per displayed interval. Longer intervals generally contain more travel. No measurement comes from physical hardware.

The variable schedule repeats intervals of 8, 17, 13, 29, 9, 42, 12 and 20 ms. The fast profiles use 1.45 m/s for G1 and 1.55 m/s for Spot. Turning profiles use 1.94 rad/s and a wrapped heading. Each foot contributes a separate sample. A different phase at touchdown changes which samples enter the statistic. Constant frame rates alone cannot establish robustness to abrupt stops or terrain changes.

| Robot | Profile | Schedule | Samples | Min support | p95 horizontal | Max horizontal | Max 3D |
|---|---|---|---:|---:|---:|---:|---:|
| g1 | Straight | 30 Hz | 159 | 1 | 0.00070 | 0.00127 | 0.45577 |
| g1 | Straight | 60 Hz | 332 | 1 | 0.00030 | 0.00059 | 0.49733 |
| g1 | Straight | 90 Hz | 505 | 1 | 0.00055 | 0.00132 | 0.45823 |
| g1 | Straight | 120 Hz | 679 | 1 | 0.00019 | 0.00063 | 0.49729 |
| g1 | Straight | variable | 290 | 1 | 0.00052 | 0.00121 | 0.47484 |
| g1 | Spin | 30 Hz | 167 | 1 | 0.00001 | 0.00001 | 0.43490 |
| g1 | Spin | 60 Hz | 343 | 1 | 0.00000 | 0.00512 | 0.44614 |
| g1 | Spin | 90 Hz | 520 | 1 | 0.00000 | 0.00001 | 0.44623 |
| g1 | Spin | 120 Hz | 697 | 1 | 0.00000 | 0.00512 | 0.40850 |
| g1 | Spin | variable | 303 | 1 | 0.00000 | 0.00384 | 0.43730 |
| g1 | Fast turn | 30 Hz | 152 | 1 | 0.00301 | 0.00540 | 0.39145 |
| g1 | Fast turn | 60 Hz | 326 | 1 | 0.00095 | 0.00153 | 0.41794 |
| g1 | Fast turn | 90 Hz | 499 | 1 | 0.00190 | 0.00360 | 0.46711 |
| g1 | Fast turn | 120 Hz | 674 | 1 | 0.00073 | 0.00127 | 0.49263 |
| g1 | Fast turn | variable | 294 | 1 | 0.00116 | 0.00166 | 0.49294 |
| spot | Straight | 30 Hz | 308 | 2 | 0.00002 | 0.00002 | 0.49204 |
| spot | Straight | 60 Hz | 656 | 2 | 0.00002 | 0.00002 | 0.49206 |
| spot | Straight | 90 Hz | 1004 | 2 | 0.00002 | 0.00002 | 0.49206 |
| spot | Straight | 120 Hz | 1354 | 2 | 0.00002 | 0.00002 | 0.49208 |
| spot | Straight | variable | 594 | 2 | 0.00002 | 0.00002 | 0.46785 |
| spot | Spin | 30 Hz | 314 | 2 | 0.00002 | 0.00002 | 0.26854 |
| spot | Spin | 60 Hz | 666 | 2 | 0.00002 | 0.00002 | 0.39472 |
| spot | Spin | 90 Hz | 1008 | 2 | 0.00002 | 0.00002 | 0.26854 |
| spot | Spin | 120 Hz | 1358 | 2 | 0.00001 | 0.00002 | 0.39471 |
| spot | Spin | variable | 592 | 2 | 0.00002 | 0.00002 | 0.45549 |
| spot | Fast turn | 30 Hz | 276 | 2 | 0.00001 | 0.00002 | 0.00005 |
| spot | Fast turn | 60 Hz | 634 | 2 | 0.00002 | 0.00002 | 0.47008 |
| spot | Fast turn | 90 Hz | 970 | 2 | 0.00002 | 0.00002 | 0.00005 |
| spot | Fast turn | 120 Hz | 1328 | 2 | 0.00002 | 0.00002 | 0.47009 |
| spot | Fast turn | variable | 546 | 2 | 0.00001 | 0.00002 | 0.47392 |

Recreate with `node robots/timing.mjs --write` from the source root. This diagnostic uses full-precision model state transformed by the supplied heading and displacement. The main audit instead reads transformed render frames for G1 and applies the render transform to Spot paw centres. Last-digit differences are expected.
