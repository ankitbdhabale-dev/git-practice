# 2-Axis Drone Camera Stabilizer

An interactive 1st-year BTech physics project demonstrating roll and pitch stabilization with a complementary filter. The simulation combines a two-axis gimbal, a free-flight drone and real-world terrain.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. The free satellite map works without a Google key. Select a preset or search for a location.

## Features

- Chase, Orbit and stabilized FPV views with mouse pan, zoom and orbit
- Dual touch joysticks and keyboard flight controls
- Complementary Filter ON, Noisy Accel, Gyro Drift and Rigid Mount modes
- Esri satellite terrain, elevation tiles and OpenStreetMap buildings and trees
- Optional Google Photorealistic 3D Tiles and geocoding
- Physics notes and local demo video playback

## Controls

W/S move forward and back, A/D strafe, arrows control altitude and yaw, and Q/E rotate. R resets the view and Shift+R resets the flight. Drag to orbit, right-drag or Shift-drag to pan, and scroll to zoom. Dragging in FPV opens external Orbit inspection.

## Physics

The filter blends 98% gyro integration with 2% accelerometer angle at each 60 Hz step. The gimbal commands opposing roll and pitch angles. Servo response and sensor noise are simplified for teaching.

## Optional Google Maps

Copy `.env.example` to `.env` and supply a Google Maps key, or enter a session key in Map settings. Enable Map Tiles API and Geocoding API in a billed Google Cloud project. Without a key, or if Google tiles fail, the simulator uses the free map. Google requests may incur charges. See [Google Maps Tile policies](https://developers.google.com/maps/documentation/tile/policies).

The Vite development server and the Vercel function provide the optional geocoding endpoint. Map coverage and service availability vary. Imagery and map data remain subject to their providers' terms.

## Build and deploy

```sh
npm test
npm run build
npm run preview
```

For Vercel, import the repository as a Vite project. The default build output is `dist`. No environment variable is required for the free map.

## Stack and credits

Three.js, Vite, 3D Tiles Renderer, Esri World Imagery, Mapzen elevation tiles, and OpenStreetMap. Built with AI-assisted prototyping using Codex.
