# Robot geometry and motion audit

Generated with `node robots/audit.mjs --write` from the distribution root. This is a repeatable test of emitted meshes, transforms and state. It does not measure a physical robot. Coordinates below use the viewer frame unless specified.

## Geometry

The first pose is at zero elapsed time, unit scale and zero yaw. Bounds enclose transformed vertices in metres. All draws include auxiliary geometry, including the translucent rotor exposure discs even at zero opacity. The draw count excludes shadow passes. Vertices shared by multiple surfaces are counted in each draw.

| Model | Draws | Vertices | Triangles | Width, height, length | Lowest Y |
|---|---|---|---|---|---|
| g1 | 45 | 247431 | 384994 | 0.47018, 1.31457, 0.23937 | 0.000002 |
| spot | 14 | 60252 | 74016 | 0.50190, 0.61288, 1.11572 | 0.000000 |
| tello | 24 | 35358 | 50740 | 0.17539, 0.04223, 0.16819 | 0.000000 |

## Scripted trials

Each segment runs for six seconds at 60 frames/s, preceded by half a second at rest. In order, the trials use 1 m/s forward, 0.65 m/s backward, 0.8 m/s with 0.5 rad/s yaw, 1 rad/s in place, then 0.65 m/s forward with 0.22 m/s lateral. The next four profiles use maximum viewer speed (1.45 m/s G1, 1.55 m/s Spot) straight ahead, maximum speed with 1.94 rad/s yaw, a stationary 1.94 rad/s turn, then maximum reverse speed with −1.94 rad/s yaw. Only G1 has the final stationary dance segment. Additional Tello trials verify alternating rotor directions, differential loading during pitch, roll and yaw transients, equalized loading during steady translation, and zero power, tilt and blade rates on landing. Layer creation and teardown run against a null graphics device. GPU shaders are not evaluated here.

Support is the minimum simultaneous near-ground foot count. A support sample is within 0.5 mm of the planned contact height. Lift is the largest vertical excursion of an ankle or paw above its resting height. Chain error compares the runtime transform of the endpoint to the solved position. For Spot it includes both upper and lower endpoints. IK error compares the solved G1 ankle with its requested position. Drift measures the 3D displacement of a supporting pivot between successive contact frames, after a 1 s warm-up, without subtracting residual lift. Values are rounded to expose small solver differences. A zero drift score does not imply physical balance.

| Robot | Trial | Support | Peak lift mm | Max chain mm | Max IK mm | p95 drift mm/frame | Max drift mm/frame |
|---|---|---|---|---|---|---|---|
| g1 | Forward | 1 | 64.0016 | 0.0007 | 0.0116 | 0.0024 | 0.4974 |
| g1 | Reverse | 1 | 62.5878 | 0.0007 | 0.0084 | 0.0011 | 0.4631 |
| g1 | Curve | 1 | 63.9967 | 0.0006 | 0.0124 | 0.0027 | 0.4481 |
| g1 | Turn | 1 | 39.5288 | 0.0007 | 0.0144 | 0.0230 | 0.4734 |
| g1 | Diagonal | 1 | 64.0005 | 0.0005 | 0.0110 | 0.0012 | 0.4783 |
| g1 | Fast | 1 | 63.9956 | 0.0020 | 0.0135 | 0.0060 | 0.4717 |
| g1 | Fast turn | 1 | 64.0087 | 0.0024 | 0.0145 | 0.0124 | 0.4179 |
| g1 | Tight turn | 1 | 46.6065 | 0.0023 | 0.0122 | 0.0030 | 0.4467 |
| g1 | Retreat | 1 | 64.0084 | 0.0025 | 0.0148 | 0.0115 | 0.4179 |
| g1 | Dance | 1 | 29.3315 | 0.0021 | 0.0144 | 0.0323 | 0.8294 |
| spot | Forward | 2 | 85.0000 | 0.0006 | — | 0.0003 | 0.4921 |
| spot | Reverse | 2 | 84.9972 | 0.0006 | — | 0.0004 | 0.4355 |
| spot | Curve | 2 | 84.9977 | 0.0005 | — | 0.0022 | 0.4537 |
| spot | Turn | 2 | 65.9604 | 0.0005 | — | 0.0000 | 0.4310 |
| spot | Diagonal | 2 | 84.9982 | 0.0004 | — | 0.0002 | 0.3941 |
| spot | Fast | 2 | 85.0000 | 0.0015 | — | 0.0009 | 0.4240 |
| spot | Fast turn | 2 | 84.9997 | 0.0017 | — | 0.0916 | 0.4701 |
| spot | Tight turn | 2 | 84.9806 | 0.0017 | — | 0.0001 | 0.3947 |
| spot | Retreat | 2 | 84.9997 | 0.0020 | — | 0.0916 | 0.4701 |

## Spot leg angle traces

Observed minimum and maximum in radians followed by the peak sampled absolute angular speed in rad/s. The hip pivots follow the rotating chassis. Hip roll is measured about the chassis fore–aft axis. Pitch is measured about the resulting local lateral axis. The knee is relative to the thigh. These are drawing coordinates. For both Spot and G1, angular speeds use two successive 60 Hz frames within each six-second trial and include the first step from rest. Inter-trial resets are excluded.

| Leg | Hip roll | Hip pitch | Knee pitch |
|---|---|---|---|
| fl | -0.37866, 0.33729, 8.99057 | 0.11970, 1.20581, 18.88665 | -1.75708, -0.70506, 21.50460 |
| fr | -0.27911, 0.24961, 5.87645 | 0.19883, 1.16651, 21.88090 | -1.76038, -1.10355, 17.44756 |
| hl | -0.25253, 0.19563, 5.97158 | 0.23561, 1.13767, 15.74617 | -1.79700, -1.04583, 15.35850 |
| hr | -0.26539, 0.43238, 9.51792 | -0.33422, 1.19343, 29.66875 | -1.79706, -0.52978, 30.22551 |

## G1 axes

The next three tables use original Unitree URDF coordinates and joint names. Positive X points forward, Y left, Z upward. Offsets are metres. Roll, pitch and yaw, angular limits and observed simulation extrema are radians. Speeds in rad/s and efforts in N m are URDF metadata. Only position limits are enforced.

| Joint | Axis | Limits | Speed | Effort | Observed min, max, peak speed |
|---|---|---|---|---|---|
| left_hip_pitch_joint | 0, 1, 0 | -2.5307, 2.8798 | 32 | 88 | -0.71909, 0.21949, 10.40208 |
| left_hip_roll_joint | 1, 0, 0 | -0.5236, 2.9671 | 32 | 88 | -0.36773, 0.37243, 6.54284 |
| left_hip_yaw_joint | 0, 0, 1 | -2.7576, 2.7576 | 32 | 88 | -0.59165, 0.52908, 7.46209 |
| left_knee_joint | 0, 1, 0 | -0.087267, 2.8798 | 20 | 139 | 0.29622, 1.05765, 14.85172 |
| left_ankle_pitch_joint | 0, 1, 0 | -0.87267, 0.5236 | 30 | 35 | -0.79967, 0.14781, 10.54385 |
| left_ankle_roll_joint | 1, 0, 0 | -0.2618, 0.2618 | 30 | 35 | -0.11606, 0.14000, 4.29896 |
| right_hip_pitch_joint | 0, 1, 0 | -2.5307, 2.8798 | 32 | 88 | -0.75158, 0.17676, 11.39155 |
| right_hip_roll_joint | 1, 0, 0 | -2.9671, 0.5236 | 32 | 88 | -0.28441, 0.27055, 4.73699 |
| right_hip_yaw_joint | 0, 0, 1 | -2.7576, 2.7576 | 32 | 88 | -0.60207, 0.50885, 5.82160 |
| right_knee_joint | 0, 1, 0 | -0.087267, 2.8798 | 20 | 139 | 0.29613, 1.17359, 14.72771 |
| right_ankle_pitch_joint | 0, 1, 0 | -0.87267, 0.5236 | 30 | 35 | -0.80202, 0.11980, 11.00203 |
| right_ankle_roll_joint | 1, 0, 0 | -0.2618, 0.2618 | 30 | 35 | -0.09298, 0.14989, 3.11101 |
| waist_yaw_joint | 0, 0, 1 | -2.618, 2.618 | 32 | 88 | -0.35999, 0.35999, 2.11026 |
| waist_roll_joint | 1, 0, 0 | -0.52, 0.52 | 30 | 35 | -0.09500, 0.09500, 0.55687 |
| waist_pitch_joint | 0, 1, 0 | -0.52, 0.52 | 30 | 35 | 0.00216, 0.15000, 1.27605 |
| left_shoulder_pitch_joint | 0, 1, 0 | -3.0892, 2.6704 | 37 | 25 | -1.20985, 0.42974, 8.80512 |
| left_shoulder_roll_joint | 1, 0, 0 | -1.5882, 2.2515 | 37 | 25 | 0.13194, 0.89999, 6.79713 |
| left_shoulder_yaw_joint | 0, 0, 1 | -2.618, 2.618 | 37 | 25 | -0.34999, 0.14000, 2.28344 |
| left_elbow_joint | 0, 1, 0 | -1.0472, 2.0944 | 37 | 25 | -0.09999, 1.13775, 8.05551 |
| left_wrist_roll_joint | 1, 0, 0 | -1.972222054, 1.972222054 | 37 | 25 | -0.31999, 0.49999, 4.80108 |
| left_wrist_pitch_joint | 0, 1, 0 | -1.614429558, 1.614429558 | 22 | 5 | -0.19000, 0.19000, 1.11375 |
| left_wrist_yaw_joint | 0, 0, 1 | -1.614429558, 1.614429558 | 22 | 5 | -0.34999, 0.42999, 4.56688 |
| right_shoulder_pitch_joint | 0, 1, 0 | -3.0892, 2.6704 | 37 | 25 | -1.20847, 0.42978, 7.09793 |
| right_shoulder_roll_joint | 1, 0, 0 | -2.2515, 1.5882 | 37 | 25 | -0.89999, -0.13194, 6.79713 |
| right_shoulder_yaw_joint | 0, 0, 1 | -2.618, 2.618 | 37 | 25 | -0.14000, 0.34999, 2.28344 |
| right_elbow_joint | 0, 1, 0 | -1.0472, 2.0944 | 37 | 25 | -0.09999, 1.13059, 8.05643 |
| right_wrist_roll_joint | 1, 0, 0 | -1.972222054, 1.972222054 | 37 | 25 | -0.49999, 0.31999, 4.80108 |
| right_wrist_pitch_joint | 0, 1, 0 | -1.614429558, 1.614429558 | 22 | 5 | -0.19000, 0.19000, 1.11375 |
| right_wrist_yaw_joint | 0, 0, 1 | -1.614429558, 1.614429558 | 22 | 5 | -0.42999, 0.34999, 4.56688 |

## G1 frame graph

| Parent | Child | XYZ | RPY | Joint |
|---|---|---|---|---|
| pelvis | pelvis_contour_link | 0, 0, 0 | 0, 0, 0 | Fixed (pelvis_contour_joint) |
| pelvis | left_hip_pitch_link | 0, 0.064452, -0.1027 | 0, 0, 0 | left_hip_pitch_joint |
| left_hip_pitch_link | left_hip_roll_link | 0, 0.052, -0.030465 | 0, -0.1749, 0 | left_hip_roll_joint |
| left_hip_roll_link | left_hip_yaw_link | 0.025001, 0, -0.12412 | 0, 0, 0 | left_hip_yaw_joint |
| left_hip_yaw_link | left_knee_link | -0.078273, 0.0021489, -0.17734 | 0, 0.1749, 0 | left_knee_joint |
| left_knee_link | left_ankle_pitch_link | 0, -0.000094445, -0.30001 | 0, 0, 0 | left_ankle_pitch_joint |
| left_ankle_pitch_link | left_ankle_roll_link | 0, 0, -0.017558 | 0, 0, 0 | left_ankle_roll_joint |
| pelvis | right_hip_pitch_link | 0, -0.064452, -0.1027 | 0, 0, 0 | right_hip_pitch_joint |
| right_hip_pitch_link | right_hip_roll_link | 0, -0.052, -0.030465 | 0, -0.1749, 0 | right_hip_roll_joint |
| right_hip_roll_link | right_hip_yaw_link | 0.025001, 0, -0.12412 | 0, 0, 0 | right_hip_yaw_joint |
| right_hip_yaw_link | right_knee_link | -0.078273, -0.0021489, -0.17734 | 0, 0.1749, 0 | right_knee_joint |
| right_knee_link | right_ankle_pitch_link | 0, 0.000094445, -0.30001 | 0, 0, 0 | right_ankle_pitch_joint |
| right_ankle_pitch_link | right_ankle_roll_link | 0, 0, -0.017558 | 0, 0, 0 | right_ankle_roll_joint |
| pelvis | waist_yaw_link | 0, 0, 0 | 0, 0, 0 | waist_yaw_joint |
| waist_yaw_link | waist_roll_link | -0.0039635, 0, 0.035 | 0, 0, 0 | waist_roll_joint |
| waist_roll_link | torso_link | 0, 0, 0.019 | 0, 0, 0 | waist_pitch_joint |
| torso_link | logo_link | 0.0039635, 0, -0.054 | 0, 0, 0 | Fixed (logo_joint) |
| torso_link | head_link | 0.0039635, 0, -0.054 | 0, 0, 0 | Fixed (head_joint) |
| torso_link | waist_support_link | 0.0039635, 0, -0.054 | 0, 0, 0 | Fixed (waist_support_joint) |
| torso_link | imu_in_torso | -0.03959, -0.00224, 0.13792 | 0, 0, 0 | Fixed (imu_in_torso_joint) |
| pelvis | imu_in_pelvis | 0.04525, 0, -0.08339 | 0, 0, 0 | Fixed (imu_in_pelvis_joint) |
| torso_link | d435_link | 0.0576235, 0.01753, 0.41987 | 0, 0.8307767239493009, 0 | Fixed (d435_joint) |
| torso_link | mid360_link | 0.0002835, 0.00003, 0.40618 | 0, 0.04014257279586953, 0 | Fixed (mid360_joint) |
| torso_link | left_shoulder_pitch_link | 0.0039563, 0.10022, 0.23778 | 0.27931, 0.000054949, -0.00019159 | left_shoulder_pitch_joint |
| left_shoulder_pitch_link | left_shoulder_roll_link | 0, 0.038, -0.013831 | -0.27925, 0, 0 | left_shoulder_roll_joint |
| left_shoulder_roll_link | left_shoulder_yaw_link | 0, 0.00624, -0.1032 | 0, 0, 0 | left_shoulder_yaw_joint |
| left_shoulder_yaw_link | left_elbow_link | 0.015783, 0, -0.080518 | 0, 0, 0 | left_elbow_joint |
| left_elbow_link | left_wrist_roll_link | 0.1, 0.00188791, -0.01 | 0, 0, 0 | left_wrist_roll_joint |
| left_wrist_roll_link | left_wrist_pitch_link | 0.038, 0, 0 | 0, 0, 0 | left_wrist_pitch_joint |
| left_wrist_pitch_link | left_wrist_yaw_link | 0.046, 0, 0 | 0, 0, 0 | left_wrist_yaw_joint |
| left_wrist_yaw_link | left_rubber_hand | 0.0415, 0.003, 0 | 0, 0, 0 | Fixed (left_hand_palm_joint) |
| torso_link | right_shoulder_pitch_link | 0.0039563, -0.10021, 0.23778 | -0.27931, 0.000054949, 0.00019159 | right_shoulder_pitch_joint |
| right_shoulder_pitch_link | right_shoulder_roll_link | 0, -0.038, -0.013831 | 0.27925, 0, 0 | right_shoulder_roll_joint |
| right_shoulder_roll_link | right_shoulder_yaw_link | 0, -0.00624, -0.1032 | 0, 0, 0 | right_shoulder_yaw_joint |
| right_shoulder_yaw_link | right_elbow_link | 0.015783, 0, -0.080518 | 0, 0, 0 | right_elbow_joint |
| right_elbow_link | right_wrist_roll_link | 0.1, -0.00188791, -0.01 | 0, 0, 0 | right_wrist_roll_joint |
| right_wrist_roll_link | right_wrist_pitch_link | 0.038, 0, 0 | 0, 0, 0 | right_wrist_pitch_joint |
| right_wrist_pitch_link | right_wrist_yaw_link | 0.046, 0, 0 | 0, 0, 0 | right_wrist_yaw_joint |
| right_wrist_yaw_link | right_rubber_hand | 0.0415, -0.003, 0 | 0, 0, 0 | Fixed (right_hand_palm_joint) |

## G1 link masses and centres

The URDF link masses sum to 35.11514202 kg. This sum describes the selected asset variant. An em dash marks an omitted field. Inertia coefficients are in kg m², ordered xx, xy, xz, yy, yz, zz.

| Link | Mass kg | COM m | Inertia |
|---|---|---|---|
| pelvis | 3.813 | 0, 0, -0.07605 | 0.010549, 0, 0.0000021, 0.0093089, 0, 0.0079184 |
| pelvis_contour_link | 0.001 | 0, 0, 0 | 1e-7, 0, 0, 1e-7, 0, 1e-7 |
| left_hip_pitch_link | 1.35 | 0.002741, 0.047791, -0.02606 | 0.001811, 0.0000368, -0.0000344, 0.0014193, 0.000171, 0.0012812 |
| left_hip_roll_link | 1.52 | 0.029812, -0.001045, -0.087934 | 0.0023773, -0.0000038, -0.0003908, 0.0024123, 0.0000184, 0.0016595 |
| left_hip_yaw_link | 1.702 | -0.057709, -0.010981, -0.15078 | 0.0057774, -0.0005411, -0.0023948, 0.0076124, -0.0007072, 0.003149 |
| left_knee_link | 1.932 | 0.005457, 0.003964, -0.12074 | 0.011329, 0.0000482, -0.0000449, 0.011277, -0.0007146, 0.0015168 |
| left_ankle_pitch_link | 0.074 | -0.007269, 0, 0.011137 | 0.0000084, 0, -0.0000029, 0.0000189, 0, 0.0000126 |
| left_ankle_roll_link | 0.608 | 0.026505, 0, -0.016425 | 0.0002231, 2e-7, 0.0000891, 0.0016161, -1e-7, 0.0016667 |
| right_hip_pitch_link | 1.35 | 0.002741, -0.047791, -0.02606 | 0.001811, -0.0000368, -0.0000344, 0.0014193, -0.000171, 0.0012812 |
| right_hip_roll_link | 1.52 | 0.029812, 0.001045, -0.087934 | 0.0023773, 0.0000038, -0.0003908, 0.0024123, -0.0000184, 0.0016595 |
| right_hip_yaw_link | 1.702 | -0.057709, 0.010981, -0.15078 | 0.0057774, 0.0005411, -0.0023948, 0.0076124, 0.0007072, 0.003149 |
| right_knee_link | 1.932 | 0.005457, -0.003964, -0.12074 | 0.011329, -0.0000482, 0.0000449, 0.011277, 0.0007146, 0.0015168 |
| right_ankle_pitch_link | 0.074 | -0.007269, 0, 0.011137 | 0.0000084, 0, -0.0000029, 0.0000189, 0, 0.0000126 |
| right_ankle_roll_link | 0.608 | 0.026505, 0, -0.016425 | 0.0002231, -2e-7, 0.0000891, 0.0016161, 1e-7, 0.0016667 |
| waist_yaw_link | 0.244 | 0.003964, 0, 0.018769 | 0.000099587, -0.000001833, -0.000012617, 0.00012411, -1.18e-7, 0.00015586 |
| waist_roll_link | 0.047 | 0, -0.000236, 0.010111 | 0.000007515, 0, 0, 0.000006398, 9.9e-8, 0.000003988 |
| torso_link | 8.562 | 0.002601, 0.000257, 0.153719 | 0.065674966, -0.00008597, -0.001737252, 0.053535188, 0.000086899, 0.030808125 |
| logo_link | 0.001 | 0, 0, 0 | 1e-7, 0, 0, 1e-7, 0, 1e-7 |
| head_link | 1.036 | 0.005267, 0.000299, 0.449869 | 0.004085051, -0.000002543, -0.000069455, 0.004185212, -0.000003726, 0.001807911 |
| waist_support_link | 0.001 | 0, 0, 0 | 1e-7, 0, 0, 1e-7, 0, 1e-7 |
| imu_in_torso | — | — | — |
| imu_in_pelvis | — | — | — |
| d435_link | — | — | — |
| mid360_link | — | — | — |
| left_shoulder_pitch_link | 0.718 | 0, 0.035892, -0.011628 | 0.0004291, -0.0000092, 0.0000064, 0.000453, 0.0000226, 0.000423 |
| left_shoulder_roll_link | 0.643 | -0.000227, 0.00727, -0.063243 | 0.0006177, -0.000001, 0.0000087, 0.0006912, -0.0000053, 0.0003894 |
| left_shoulder_yaw_link | 0.734 | 0.010773, -0.002949, -0.072009 | 0.0009988, 0.0000079, 0.0001412, 0.0010605, -0.0000286, 0.0004354 |
| left_elbow_link | 0.6 | 0.064956, 0.004454, -0.010062 | 0.0002891, 0.0000653, 0.0000172, 0.0004152, -0.0000056, 0.0004197 |
| left_wrist_roll_link | 0.08544498 | 0.01713944778, 0.00053759094, 4.8864e-7 | 0.00004821544023, -0.00000424511021, 5.10599e-9, 0.00003722899093, -1.23525e-9, 0.00005482106541 |
| left_wrist_pitch_link | 0.48404956 | 0.02299989837, -0.00111685314, -0.00111658096 | 0.00016579646273, -0.00001231206746, 0.00001231699194, 0.0004295405741, 8.1417712e-7, 0.00042953697654 |
| left_wrist_yaw_link | 0.08457647 | 0.02200381568, 0.00049485096, 0.00053861123 | 0.00004929128828, -4.5735494e-7, 0.00000445867591, 0.00005973338134, 4.3217198e-7, 0.00003928083826 |
| left_rubber_hand | 0.17 | 0.05361310808, -0.0029590524, 0.00215413091 | 0.00010099485234748, 0.00003618590790516, -7.4301518642e-7, 0.00028135871571621, 0.00000330189743286, 0.00021894770413514 |
| right_shoulder_pitch_link | 0.718 | 0, -0.035892, -0.011628 | 0.0004291, 0.0000092, 0.0000064, 0.000453, -0.0000226, 0.000423 |
| right_shoulder_roll_link | 0.643 | -0.000227, -0.00727, -0.063243 | 0.0006177, 0.000001, 0.0000087, 0.0006912, 0.0000053, 0.0003894 |
| right_shoulder_yaw_link | 0.734 | 0.010773, 0.002949, -0.072009 | 0.0009988, -0.0000079, 0.0001412, 0.0010605, 0.0000286, 0.0004354 |
| right_elbow_link | 0.6 | 0.064956, -0.004454, -0.010062 | 0.0002891, -0.0000653, 0.0000172, 0.0004152, 0.0000056, 0.0004197 |
| right_wrist_roll_link | 0.08544498 | 0.01713944778, -0.00053759094, 4.8864e-7 | 0.00004821544023, 0.00000424511021, 5.10599e-9, 0.00003722899093, 1.23525e-9, 0.00005482106541 |
| right_wrist_pitch_link | 0.48404956 | 0.02299989837, 0.00111685314, -0.00111658096 | 0.00016579646273, 0.00001231206746, 0.00001231699194, 0.0004295405741, -8.1417712e-7, 0.00042953697654 |
| right_wrist_yaw_link | 0.08457647 | 0.02200381568, -0.00049485096, 0.00053861123 | 0.00004929128828, 4.5735494e-7, 0.00000445867591, 0.00005973338134, -4.3217198e-7, 0.00003928083826 |
| right_rubber_hand | 0.17 | 0.05361310808, 0.0029590524, 0.00215413091 | 0.00010099485234748, -0.00003618590790516, -7.4301518642e-7, 0.00028135871571621, -0.00000330189743286, 0.00021894770413514 |

## g1 emitted surfaces

| Node | Finish | Vertices | Triangles | Minimum XYZ m | Maximum XYZ m |
|---|---|---|---|---|---|
| pelvis | G1 / graphite | 12696 | 21216 | -0.06445, 0.63655, -0.04875 | 0.06445, 0.78650, 0.04875 |
| pelvis_contour_link | G1 / satin pearl | 20599 | 36102 | -0.06776, 0.63199, -0.05813 | 0.06778, 0.75624, 0.06143 |
| left_hip_pitch_link | G1 / graphite | 2332 | 3632 | 0.06445, 0.60004, -0.04189 | 0.16326, 0.72080, 0.05044 |
| left_hip_roll_link | G1 / satin pearl | 3013 | 3842 | 0.06734, 0.52557, 0.01030 | 0.16523, 0.70644, 0.11772 |
| left_hip_yaw_link | G1 / satin pearl | 4068 | 5924 | 0.07107, 0.29982, 0.00201 | 0.15975, 0.55805, 0.12547 |
| left_knee_link | G1 / satin pearl | 12769 | 17096 | 0.08271, 0.03402, -0.01229 | 0.15441, 0.38862, 0.11687 |
| left_ankle_pitch_link | G1 / satin pearl | 1319 | 1422 | 0.11206, 0.02841, -0.02450 | 0.12506, 0.06586, 0.01150 |
| left_ankle_roll_link | G1 / elastomer | 8250 | 13066 | 0.08076, 0.00000, -0.06584 | 0.15634, 0.05900, 0.14237 |
| right_hip_pitch_link | G1 / graphite | 2322 | 3624 | -0.16326, 0.60004, -0.04189 | -0.06445, 0.72080, 0.05044 |
| right_hip_roll_link | G1 / satin pearl | 3030 | 3852 | -0.16523, 0.52557, 0.01030 | -0.06734, 0.70644, 0.11772 |
| right_hip_yaw_link | G1 / satin pearl | 4072 | 5924 | -0.15975, 0.29982, 0.00201 | -0.07107, 0.55805, 0.12547 |
| right_knee_link | G1 / satin pearl | 12746 | 17044 | -0.15441, 0.03402, -0.01229 | -0.08271, 0.38862, 0.11687 |
| right_ankle_pitch_link | G1 / satin pearl | 1319 | 1422 | -0.12506, 0.02841, -0.02450 | -0.11206, 0.06586, 0.01150 |
| right_ankle_roll_link | G1 / elastomer | 8211 | 13074 | -0.15634, 0.00000, -0.06584 | -0.08076, 0.05900, 0.14237 |
| waist_yaw_link | G1 / satin pearl | 5367 | 6724 | -0.04247, 0.78435, -0.04250 | 0.04246, 0.83035, 0.04237 |
| waist_roll_link | G1 / satin pearl | 478 | 482 | -0.01100, 0.80900, -0.01397 | 0.01100, 0.84795, 0.00604 |
| torso_link | G1 / satin pearl | 33176 | 44658 | -0.10771, 0.82806, -0.07061 | 0.10771, 1.13836, 0.07966 |
| logo_link | G1 / graphite | 4930 | 4866 | -0.07451, 1.04098, -0.07257 | 0.07480, 1.07017, 0.07682 |
| head_link | G1 / smoked visor | 11470 | 18654 | -0.07777, 1.10880, -0.06636 | 0.07782, 1.31457, 0.07398 |
| Optical accents | G1 / optic trim | 84 | 80 | -0.04800, 1.16980, 0.04500 | 0.04800, 1.26100, 0.05850 |
| Sensor window | G1 / optical cover | 580 | 1064 | -0.04765, 1.17080, 0.04416 | 0.04765, 1.26000, 0.05830 |
| Lens barrels | G1 / barrel rings | 336 | 504 | -0.02825, 1.22640, 0.04430 | 0.02825, 1.23760, 0.04695 |
| Coated optical elements | G1 / depth optics | 252 | 336 | -0.02760, 1.22752, 0.04645 | 0.02760, 1.23648, 0.04727 |
| Entrance pupils | G1 / pupil | 168 | 168 | -0.02614, 1.23004, 0.04690 | 0.02614, 1.23396, 0.04731 |
| Coating flecks | G1 / optic glints | 168 | 168 | -0.02644, 1.23271, 0.04695 | 0.02423, 1.23437, 0.04744 |
| waist_support_link | G1 / satin pearl | 1957 | 3008 | -0.06733, 0.79488, -0.05758 | 0.06750, 0.83619, 0.05905 |
| left_shoulder_pitch_link | G1 / satin pearl | 1989 | 3534 | 0.09236, 1.03600, -0.03370 | 0.17711, 1.11613, 0.03206 |
| left_shoulder_roll_link | G1 / satin pearl | 5360 | 8004 | 0.10709, 0.96825, -0.04202 | 0.18890, 1.10826, 0.04053 |
| left_shoulder_yaw_link | G1 / satin pearl | 3280 | 4982 | 0.12443, 0.85484, -0.04213 | 0.19825, 1.00759, 0.03777 |
| left_elbow_link | G1 / satin pearl | 1434 | 1774 | 0.14754, 0.78568, -0.02706 | 0.21598, 0.92406, 0.05735 |
| left_wrist_roll_link | G1 / satin pearl | 4719 | 7122 | 0.15736, 0.73879, 0.00329 | 0.22269, 0.80685, 0.06335 |
| left_wrist_pitch_link | G1 / satin pearl | 1348 | 1718 | 0.16636, 0.68493, 0.01543 | 0.22927, 0.79142, 0.08933 |
| left_wrist_yaw_link | G1 / satin pearl | 4282 | 6372 | 0.17904, 0.67103, 0.03080 | 0.23510, 0.74348, 0.10223 |
| left_rubber_hand | G1 / elastomer | 23719 | 45748 | 0.18323, 0.55019, 0.05527 | 0.23509, 0.68734, 0.16679 |
| right_shoulder_pitch_link | G1 / satin pearl | 1987 | 3534 | -0.17710, 1.03600, -0.03370 | -0.09235, 1.11613, 0.03206 |
| right_shoulder_roll_link | G1 / satin pearl | 5385 | 8036 | -0.18888, 0.96825, -0.04202 | -0.10708, 1.10826, 0.04053 |
| right_shoulder_yaw_link | G1 / satin pearl | 3290 | 4998 | -0.19824, 0.85484, -0.04212 | -0.12442, 1.00759, 0.03777 |
| right_elbow_link | G1 / satin pearl | 1423 | 1774 | -0.21597, 0.78568, -0.02706 | -0.14753, 0.92406, 0.05735 |
| right_wrist_roll_link | G1 / satin pearl | 4704 | 7120 | -0.22268, 0.73879, 0.00329 | -0.15735, 0.80685, 0.06335 |
| right_wrist_pitch_link | G1 / satin pearl | 1351 | 1590 | -0.22926, 0.68493, 0.01543 | -0.16635, 0.79142, 0.08933 |
| right_wrist_yaw_link | G1 / satin pearl | 4535 | 6828 | -0.23509, 0.67103, 0.03079 | -0.17903, 0.74349, 0.10223 |
| right_rubber_hand | G1 / elastomer | 22801 | 43852 | -0.23508, 0.55019, 0.05527 | -0.18322, 0.68734, 0.16679 |
| Optical accents | G1 / cassette gasket | 44 | 22 | -0.04700, 0.90350, -0.07226 | 0.04700, 1.03050, -0.07116 |
| Optical accents | G1 / cassette panel | 52 | 26 | -0.04600, 0.90650, -0.07196 | 0.04600, 1.02750, -0.07156 |
| Optical accents | G1 / charge display | 16 | 8 | -0.01200, 0.92760, -0.07246 | 0.01300, 0.93040, -0.07246 |

## spot emitted surfaces

| Node | Finish | Vertices | Triangles | Minimum XYZ m | Maximum XYZ m |
|---|---|---|---|---|---|
| Chassis | Spot &#124; composite, coated aluminium and elastomer | 32446 | 39120 | -0.17000, 0.36948, -0.56260 | 0.17000, 0.61288, 0.55312 |
| Indicators | Spot &#124; camera status | 694 | 784 | -0.12450, 0.44524, -0.55366 | 0.12450, 0.59503, 0.53064 |
| Front left upper | Spot &#124; composite, coated aluminium and elastomer | 4978 | 6096 | 0.14833, 0.22337, 0.07423 | 0.25095, 0.57667, 0.38203 |
| Front left lower | Spot &#124; composite, coated aluminium and elastomer | 1068 | 1424 | 0.15011, 0.02394, 0.08201 | 0.23519, 0.29938, 0.31023 |
| Front right upper | Spot &#124; composite, coated aluminium and elastomer | 4978 | 6096 | -0.25095, 0.22337, 0.07423 | -0.14833, 0.57667, 0.38203 |
| Front right lower | Spot &#124; composite, coated aluminium and elastomer | 1068 | 1424 | -0.23519, 0.02394, 0.08201 | -0.15011, 0.29938, 0.31023 |
| Rear left upper | Spot &#124; composite, coated aluminium and elastomer | 4978 | 6096 | 0.14835, 0.22433, -0.52456 | 0.25095, 0.57855, -0.21797 |
| Rear left lower | Spot &#124; composite, coated aluminium and elastomer | 1068 | 1424 | 0.15011, 0.02399, -0.51680 | 0.23519, 0.30032, -0.28973 |
| Rear right upper | Spot &#124; composite, coated aluminium and elastomer | 4978 | 6096 | -0.25095, 0.22433, -0.52456 | -0.14835, 0.57855, -0.21797 |
| Rear right lower | Spot &#124; composite, coated aluminium and elastomer | 1068 | 1424 | -0.23519, 0.02399, -0.51680 | -0.15011, 0.30032, -0.28973 |
| Front left toe | Spot &#124; composite, coated aluminium and elastomer | 732 | 1008 | 0.18350, 0.00000, 0.26750 | 0.24850, 0.05700, 0.33250 |
| Front right toe | Spot &#124; composite, coated aluminium and elastomer | 732 | 1008 | -0.24850, 0.00000, 0.26750 | -0.18350, 0.05700, 0.33250 |
| Rear left toe | Spot &#124; composite, coated aluminium and elastomer | 732 | 1008 | 0.18350, 0.00000, -0.33250 | 0.24850, 0.05700, -0.26750 |
| Rear right toe | Spot &#124; composite, coated aluminium and elastomer | 732 | 1008 | -0.24850, 0.00000, -0.33250 | -0.18350, 0.05700, -0.26750 |

## tello emitted surfaces

| Node | Finish | Vertices | Triangles | Minimum XYZ m | Maximum XYZ m |
|---|---|---|---|---|---|
| Flight deck | Carbon nylon | 12068 | 16968 | -0.08770, 0.00242, -0.08410 | 0.08770, 0.04213, 0.08410 |
| Flight deck | Intake and rubber | 8026 | 10240 | -0.05263, 0.00000, -0.04903 | 0.05263, 0.03554, 0.04903 |
| Flight deck | EDU smoked polycarbonate | 896 | 1788 | -0.01624, 0.02880, -0.03253 | 0.01624, 0.03754, 0.03253 |
| Flight deck | Satin graphite | 5716 | 8380 | -0.08750, 0.00502, -0.08390 | 0.08750, 0.04223, 0.08390 |
| Flight deck | Motor sleeve | 2728 | 3800 | -0.05077, 0.01731, -0.04717 | 0.05077, 0.04035, 0.04717 |
| Flight deck | Optical coating | 494 | 596 | -0.00689, 0.00575, -0.00793 | 0.00689, 0.02557, 0.03442 |
| Flight deck | Lens highlight | 132 | 120 | -0.00221, 0.02318, 0.03436 | -0.00060, 0.02438, 0.03449 |
| Flight deck | Flight status | 194 | 200 | -0.00286, 0.02255, -0.03442 | 0.00903, 0.02513, 0.03331 |
| Flight deck | Wire insulation | 192 | 216 | -0.04280, 0.02412, -0.04005 | 0.04280, 0.02545, 0.04005 |
| Flight deck | Rotor exposure | 2208 | 3808 | -0.08388, 0.03829, -0.08028 | 0.08388, 0.03829, 0.08028 |
| Rotor 1 | Carbon nylon | 120 | 236 | -0.04841, 0.03643, -0.04481 | -0.04319, 0.04015, -0.03959 |
| Rotor 1 | Rotor exposure | 160 | 252 | -0.08386, 0.03841, -0.05756 | -0.00774, 0.03841, -0.02684 |
| Rotor 1 | Spinning blades | 300 | 560 | -0.08392, 0.03713, -0.04883 | -0.00768, 0.03955, -0.03557 |
| Rotor 2 | Carbon nylon | 120 | 236 | -0.04843, 0.03643, 0.03957 | -0.04317, 0.04015, 0.04483 |
| Rotor 2 | Intake and rubber | 192 | 216 | -0.04653, 0.04008, 0.04049 | -0.04507, 0.04018, 0.04391 |
| Rotor 2 | Rotor exposure | 160 | 252 | -0.06698, 0.03841, 0.00496 | -0.02462, 0.03841, 0.07944 |
| Rotor 2 | Spinning blades | 300 | 560 | -0.05691, 0.03713, 0.00485 | -0.03469, 0.03955, 0.07955 |
| Rotor 3 | Carbon nylon | 120 | 236 | 0.04317, 0.03643, -0.04483 | 0.04843, 0.04015, -0.03957 |
| Rotor 3 | Intake and rubber | 192 | 216 | 0.04409, 0.04008, -0.04293 | 0.04751, 0.04018, -0.04147 |
| Rotor 3 | Rotor exposure | 160 | 252 | 0.00775, 0.03841, -0.05767 | 0.08385, 0.03841, -0.02673 |
| Rotor 3 | Spinning blades | 300 | 560 | 0.01086, 0.03713, -0.05850 | 0.08074, 0.03955, -0.02590 |
| Rotor 4 | Carbon nylon | 120 | 236 | 0.04318, 0.03643, 0.03958 | 0.04842, 0.04015, 0.04482 |
| Rotor 4 | Rotor exposure | 160 | 252 | 0.01588, 0.03841, 0.00923 | 0.07572, 0.03841, 0.07517 |
| Rotor 4 | Spinning blades | 300 | 560 | 0.02554, 0.03713, 0.00895 | 0.06606, 0.03955, 0.07545 |
