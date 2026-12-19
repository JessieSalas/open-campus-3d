# Rebuilding the studio film

This second renderer is a visual check on the rigs. The same public factory constructs the models. The exporter samples their transforms using the PlayCanvas null graphics device. A small C++ rasterizer projects those meshes and renders on the CPU. In the nine-second cut, G1 walks for the first three seconds, Spot follows for three and Tello takes off in the last three.

The backdrop, floor, directional shadow map, specular response and screen-space occlusion belong to this renderer. It uses a simplified finish per surface and omits translucent exposure discs. It holds the robot at the origin and scrolls the floor by the integrated distance. **This is an offline studio render.** For the campus scenes and live controls, use the main viewer.

Run these commands from the source distribution root on a little-endian machine with Node 22+, C++17 and FFmpeg with libx264. The output directory is disposable. The offline renderer expects only its own locally generated intermediate file.

```sh
mkdir -p ../robot-render
c++ -std=c++17 -O3 -ffast-math robots/studio/studio.cpp -o ../robot-render/studio
node robots/studio/export.mjs ../robot-render
cd ../robot-render
./studio sequence.bin 2304 1296 |
  ffmpeg -y -f rawvideo -pixel_format rgb24 -video_size 2304x1296 -framerate 30 \
    -i pipe:0 -vf scale=1920:1080:flags=lanczos -pix_fmt yuv420p \
    -c:v libx264 -preset fast -crf 15 -movflags +faststart Calibrated.mp4
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,nb_frames,duration Calibrated.mp4
```

The finished file should have 270 frames at 1920 × 1080 spanning 9 seconds. To make one still per model, pass the same zero-based frame index to all three sequences.

```sh
./studio sequence.bin 1920 1080 36 |
  ffmpeg -y -f rawvideo -pixel_format rgb24 -video_size 1920x1080 \
    -i pipe:0 -frames:v 3 still%d.png
```

The exporter writes frame count, mesh groups, vertex attributes, index buffers, camera parameters and column-major transforms. This private intermediate format is tied to the two source files. Recreate it whenever the rig changes. The C++ renderer is independent of the WebGL driver, but shares the same model data. Agreement between these two renderings therefore checks how the data is drawn and says nothing about geometric accuracy relative to physical hardware. Retain the [Unitree notice](../UNITREE-LICENSE.txt) when distributing the source geometry or mesh-bearing intermediates.
