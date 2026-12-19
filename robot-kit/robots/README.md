# Visual mechanics of the three models

A caller supplies a position, velocity and heading. The rig draws the limbs or banks the aircraft. The [workbench](WORKBENCH.md) replays these transforms and the [exported clip audit](../studies/README.md) identifies a startup slip on G1 and two brief settling events on Spot. The descriptions below explain how the visual rigs generate the reference data.

[The reproducible audit](AUDIT.md) gives the exact size of each emitted mesh, frame ancestry, inertia tensors, measured joint excursions and contact errors. [The studio renderer](studio/README.md) exports the actual animated geometry without requiring a GPU.

| Model | Origin | Resting width × height × length | What moves |
|---|---|---|---|
| Unitree G1, 29-axis variant | Vendor description and visual meshes plus original finishing | 470 × 1315 × 239 mm | 12 leg, 3 waist and 14 arm axes |
| Boston Dynamics Spot | Independent procedural model | 502 × 613 × 1116 mm | Four sets of 3 leg angles and a moving chassis |
| Ryze Tello EDU | Independent procedural model with fitted guards | 175 × 42 × 168 mm | Four rotors and a banked, translating airframe |

Width and depth depend on stance, especially for the humanoid. The measurements above come from transformed surface vertices. They include guards, service covers and cosmetic geometry. All dimensions of our original parts are design estimates unless a reference is identified below. The physical products use proprietary components and control systems. None of the three models communicates with hardware.

## What a frame means

World distances are metres. Positive X is the robot's left at zero yaw, positive Y is up and positive Z is forward. A positive yaw rotates the nose toward the robot's left. At heading ψ the forward vector is (sin ψ, 0, cos ψ) and the left vector is (cos ψ, 0, −sin ψ). The caller supplies the actual displacement. Each leg solver subtracts this displacement from its last planted position in the rotated frame. 

```js
import {createRobot, createDaylight} from './robots/index.mjs'

const sun = [.48, .80, .36]   // direction toward the light
app.scene.envAtlas = createDaylight(pc, app, sun)
app.scene.skyboxIntensity = .65
const robot = createRobot(pc, app, 'g1', {sun})
let z = 0
function frame(dt) {
  z += .9 * dt
  robot.update({dt, x: 0, y: 0, z, yaw: 0, speed: .9, lateral: 0, altitude: 0, light: 1})
}
app.on('update', frame)
// At teardown, call app.off('update', frame), then robot.destroy().
```

The factory accepts `g1`, `spot` and `tello`. An optional `layer` takes a PlayCanvas layer. The default scene uses the World layer. `scale` is a uniform multiplier. Leave it at 1 for the dimensions here. Set `shadow: false` when supplying a separate receiver. The optional `bias` lifts that receiver by 15 mm by default to clear the campus paving inlays.

| Input | Units | Meaning |
|---|---|---|
| dt | s | Clamped to 0–0.16 s. Integrator subdivisions last at most 1/90 s. |
| x, y, z | m | Ground point directly below the root. Terrain height enters once through y. |
| yaw | rad | Absolute heading, interpolated over the shortest turn. |
| speed, lateral | m/s | Signed local forward and left components. Supply zeros at rest. |
| altitude | m | Additional vertical distance of the Tello floor reference above y. |
| light | 0 to 1 | Local direct illumination used to attenuate the projected shadow. |

`inspect()` returns a copy of the solved state. G1 exposes radians by URDF joint name and one solved position, quaternion, lift, contact flag and target residual per ankle. Spot exposes its body pose and three angles, toe centre and contact flag per leg. Tello exposes visual rotor rates in degrees per second, angles in degrees, relative loading, power and the four pad positions. There are no sensor readings.

## G1 • following the manufacturer's frame graph

The [pinned Unitree description](https://github.com/unitreerobotics/unitree_ros/tree/42af0795621533717003885bdcbe1c88266a1ce4/robots/g1_description) supplies 40 link frames, 29 revolute joints, 10 fixed joints and 36 STL surfaces. The two rubber hands are single rigid bodies. The waist and wrists use the full 29-axis variant. The model retains the supplementary sensor frames. The link masses sum to 35.11514202 kg. This value belongs to this URDF revision. The [product family](https://www.unitree.com/g1/) lists multiple variants with different joint and hand options. In particular, the URDF effort fields describe model limits and must not be read as measured motor torque.

1. Convert the source frame by the cyclic permutation (forward, left, up) → (left, up, forward). This proper rotation preserves triangle winding. Reorder each quaternion's vector part the same way, keeping its scalar component.
2. Apply each fixed transform first, then the local axis rotation. Each leg has hip pitch, roll and yaw, knee pitch, ankle pitch and roll. Each arm has shoulder pitch, roll and yaw, elbow flexion and three wrist axes. The neck and hands remain fixed to their parent frames.
3. Estimate foot placement with a 55.5% stance fraction. Cadence in cycles/s is 0.75 + 0.84 times the sum of planar speed and 0.16 times absolute yaw rate. A half-period separates the feet. During swing a quintic blend anticipates the next landing. A squared sine lifts the foot by up to 64 mm. A touchdown spanning a substep subtracts the time already spent on the ground. Each foot returns separately over 170 ms at rest, offset by 160 ms.
4. Solve ankle position **and** orientation. The desired ankle-roll pivot sits 35.4 mm above the sole. Each Jacobian column contains the joint axis crossed with the pivot displacement and the axis scaled by 0.24 m/rad. The rotational residual uses the short-arc quaternion vector scaled by 0.48. The solver applies (JᵀJ + 0.005²I)⁻¹Jᵀe, clamps each angular increment to ±0.17 rad and enforces the URDF position interval. It evaluates at most ten poses per leg per substep. The stopping tolerance is 0.015 mm in this mixed residual norm.
5. Shoulder swing, torso counter-rotation and arm flexion follow gait phase. Pelvis height falls as the leg approaches its available reach. The solver uses no balance policy. Arm self-contact, forces, payloads and falls are outside the model.

The visual build retains every vendor triangle index. Quantization collapses 40 faces, documented [here](../studies/README.md). Positions use a 16-bit integer per axis in each link's own bounds. Normals use three signed bytes. Separate creases preserve hard panel edges. The smoked visor fills the otherwise open sensor cavity. Its luminous outline, camera details, rear service panel, charge indicators, materials and colour boundaries are original visual additions. The added surfaces have their own records and no extra mass. The vendor license is reproduced in [UNITREE-LICENSE.txt](UNITREE-LICENSE.txt) and in the generated module.


## Spot • four linked mechanisms

[Spot specifications](https://support.bostondynamics.com/s/article/spot-specifications) give a 1,100 mm length, 500 mm width, 610 mm default walking height and 33.8 kg mass with battery. Our resting silhouette differs by +15.7 mm in length, +1.9 mm in width and +2.9 mm in height. These differences compare external envelopes, without establishing accuracy of internal pivots. The [kinematic reference](https://dev.bostondynamics.com/docs/concepts/about_spot.html) describes two hip axes and one knee per leg.

| Leg | Hip centre in chassis XYZ, m | Idle pad centre in local XYZ, m | Swing group |
|---|---|---|---|
| fl | +0.197, 0, +0.300 | +0.216, 0.032, +0.300 | A |
| fr | −0.197, 0, +0.300 | −0.216, 0.032, +0.300 | B |
| hl | +0.197, 0, −0.300 | +0.216, 0.032, −0.300 | B |
| hr | −0.197, 0, −0.300 | −0.216, 0.032, −0.300 | A |

The `hx` concept corresponds to abduction about the fore–aft axis. `hy` is hip flexion about the lateral axis. `kn` bends the knee. Each hip rotates with the chassis. The fore–aft pivot carries the lateral pivot, which carries the thigh and knee. The shank inherits the upper link rotation and then applies relative knee pitch. These values cannot be sent to an actuator as encoder commands. The reference reports ±45° abduction, ±91° flexion around a 50° bias and 14–160° knee flexion. The audit checks corresponding angle envelopes in the scripted trials.

The torso origin starts 495 mm above the ground. Transform the desired paw centre into the moving chassis frame and let the vector from hip to paw be (x, y, z). Rotate the leg's flexion plane through atan2(x, −y), then solve the intersection of circles of radii 293 and 298 mm in the resulting plane. Choose the rear intersection. The reach cap preserves at least 14° of flexion. Both links point down their local Y axis before rotation. The pad is a separate rounded shell with a 32 mm centre height. Its upper cuff follows the distal end while the pad remains upright.

Diagonal groups alternate over a 56% stance. Cadence is 1 + 1.08 times the sum of speed and 0.375 times absolute yaw rate. Swing height varies between 40 and 85 mm. The chassis shifts laterally by up to 12 mm and vertically by up to 10 mm during a step. The body and pads settle in two groups, 110 ms apart, over 135 ms each. The two front stereo housings, side sensor windows, rear connectors, cable covers, gasket seams, payload rails, shoulder rings, knee fasteners, carbon struts and grooved feet are generated in [spot.mjs](spot.mjs). All dimensions originate in that code. The design includes no arm or payload.

## Tello EDU • reading the aircraft at a distance

The [Ryze specification](https://www.ryzerobotics.com/tello-edu/specs) lists 87 g with battery and propellers, a 98 × 92.5 × 41 mm body specification, 3-inch propellers and a 3.8 V, 1.1 Ah pack. Published maxima are 8 m/s, 13 minutes, 100 m flight distance and 30 m height. The camera specification gives a field of view of 82.6° and 2592 × 1936 photos. The campus viewer has its own camera and travel limits. It does not model the radio, battery discharge, rangefinder, barometer or imaging response.

The independent airframe uses millimetres internally. The fixed hull scales by 0.001 into the metre-based scene. Each motor supports two swept, twisted blades. A 37.92 mm tip section with 4 mm sweep gives about 76.3 mm diameter, close to the nominal 76.2 mm. The **175 × 168 mm guarded footprint** includes propellers and outer bumpers. It should not be compared directly with the listed body footprint.

| Rotor | Position relative to ground origin, mm | Rotation sign about viewer Y |
|---|---|---|
| 1 • rear right | −45.8, 38.34, −42.2 | − |
| 2 • front right | −45.8, 38.34, +42.2 | + |
| 3 • rear left | +45.8, 38.34, −42.2 | + |
| 4 • front left | +45.8, 38.34, +42.2 | − |

Tapered arm webs, motor cables, brushed sleeves, concentric shafts, mounting bands and braces join the central snap cover. A generated 512 × 256 texture supplies the smoked circuit board and print. The nose lens, lower camera, paired range windows, battery latch, ribbing, connector recess and side key are separate geometry. The guard lips remain rigid. The [source](tello.mjs) gives every section and radius.

Forward acceleration includes −lateral velocity times yaw rate. Leftward acceleration includes forward velocity times yaw rate. Add a signed quadratic drag cue of 0.34 v |v|, then use atan2 of effective acceleration and 9.81 m/s² for the pitch and signed roll demands. Clamp these demands to ±22° before adding the small hover perturbation. A first-order response at 11 s⁻¹ filters the attitude. Attitude fades to zero over the last 70 mm of descent. A 23 mm pivot keeps the deck near the centre of rotation. Spin-up and spin-down use rates of 12 and 7 s⁻¹ respectively.

The four animations use alternating torque signs and vertical acceleration. A collective factor of (1 + filtered vertical acceleration in g) / (cos pitch × cos roll) compensates for bank. In left, up, forward coordinates the moment of upward load F at (x,y,z) is (−zF,0,xF). The mixer weights front–rear and left–right differences by the remaining pitch and roll error. The differences fade at constant velocity. Yaw loads the opposing diagonal pairs. The displayed speed scales with the square root of relative load, centred near 1,373°/s. This deliberately slow visual rate and translucent exposure surfaces reduce strobing. It is not a measured RPM. A grounded aircraft fades out its exposure discs and stops the blades exactly. There is no physical rotor thrust, wake, ground effect or closed-loop flight controller.

## Light, contact and limits of the evidence

[daylight.mjs](daylight.mjs) computes a 512² RGBP atlas with sky, ground, façade and solar terms. This approximate environment supplies the moving specular highlights. The surface texture is attached to each moving part. [shadow.mjs](shadow.mjs) renders the active robot's silhouette to a 384² orthographic mask, projects it along the light vector and combines nine weighted taps with analytic contact lobes. G1 has two lobes per sole, Spot one per paw, Tello one per landing point. The receiver is a single local plane. It cannot conform to separate stair treads, wrap a kerb or establish physical contact.

The constant-profile audit measures internal consistency in its own scored windows. The [exported clips](../studies/README.md) also include startup and stopping, where different results occur. At 1 m/s straight ahead the largest drift in a near-contact frame is approximately 0.497 mm for G1 and 0.492 mm for Spot. The motion test also includes a 1.94 rad/s turn in place. The audit reports it separately. The script checks 19 legged trajectories, opposing propeller signs, power-down, link endpoint closure, sampled angle ranges and the trial speeds of all 29 G1 joints. Angular speeds are sampled at 60 Hz. They are not guaranteed between frames or for novel inputs. The URDF masses and tensors are preserved for inspection. No torque, friction, centre-of-pressure or servo equation uses them. A defensible comparison against hardware would require synchronized reference footage, calibrated camera poses, joint logs and held-out paths on each physical robot.

## Holding ground through a turn

The sample schedule advances the root along the final heading. The gait solver samples intermediate headings. For each substep I rotate the final displacement into that intermediate frame and subtract it from each planted foot. Otherwise a small sideways component accumulates with every turn. The G1 can now preserve an ankle heading up to 0.65 rad from the body. Its 67 mm minimum centreline offset prevents the diagonal test from forcing a correction just before lift-off. The upper and lower Spot links share a rotating chassis basis.

Both rigs reserve 4.3% of the vertical swing at either end for lifting or settling with the horizontal pivot held still. With a 32 mm minimum arc, 32 sin²(π × 0.043) exceeds the 0.5 mm contact threshold. The remaining normalized swing u uses the quintic tail T(u) = (1−u)³(1+3u+6u²). Apply 1 − T(u new)/T(u previous) of the remaining displacement toward a moving landing point. Once the tail reaches zero, the horizontal position is held. [The implementation](plant.mjs) handles touchdown across substeps. [The timing sweep](TIMING.md) separates horizontal motion from residual vertical movement in 30 further simulations.

The improved G1 window is a curved 29-sample-wide shell with recessed lens barrels, glints and pupils. A one-ring geometric estimate shades concave areas of the imported mesh. Two contact lobes follow each ankle quaternion. Spot adds side sensor inserts and bearing fasteners. The Tello has paired hub and motor marking details following [Ryze’s description of CCW identification](https://www.ryzerobotics.com/tello/faq). These details are interpretations of the exterior. They carry no optical or manufacturing calibration.

## Portable exports

The [workbench notes](WORKBENCH.md) describe the three binary glTF files, component dictionaries, offline inspector and validation report. From the source root the following commands reproduce the additional files.

```sh
node robots/export-glb.mjs
node robots/check-models.mjs
node robots/timing.mjs --write
```

GLB output defaults to `dist/robot-models`. For the full HTML rebuild, use the [reproduction commands](../studies/README.md). For optional standards validation install `gltf-validator@2.0.0-dev.3.10` and run `node robots/check-models.mjs dist/robot-models --khronos`. The ordinary checks require no packages. The catalog hook is optional. Pass a `catalog` callback to `createRobot` to capture Spot lofts and Tello geometry batches at construction.

## Reproduction

Run from the root of the source distribution. The runtime already contains all assets.

```sh
node robots/audit.mjs
node robots/audit.mjs --write
```

The first command runs assertions and prints the measured rows using Node 22 or newer. The second also regenerates AUDIT.md. Optional source regeneration uses Python 3.10+ and the bundled manufacturer files.

```sh
python3 robots/build_g1.py --offline source/unitree
```

The importer pins the source commit and verifies the SHA-256 manifest for the license, URDF and each of 36 STL files. The offline invocation verifies the local copy without network access. The runtime does not use that cache. Retain the original Unitree notice with redistributed source and binary packages. The original procedures in this directory follow the [project terms](../NOTICE.md). Manufacturer names identify the machines studied and imply no endorsement.
