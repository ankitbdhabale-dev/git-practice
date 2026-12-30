# 2-Axis Drone Camera Stabilizer

An interactive 1st-year BTech physics simulation of roll and pitch stabilization. The complementary filter blends **98% gyro integration + 2% accelerometer angle** at each 60 Hz step.

## Run locally

Requires Node.js 22.12 or newer.

```sh
npm ci && npm run dev
```

Open the address printed by Vite. The free satellite map works without a Google Maps key.

## Tabletop model

- Arduino Uno and MPU6050 IMU, connected over I²C on A4/A5
- Two SG90 micro servos, with signals on D9/D10
- External 5V servo supply with a common ground shared with the Uno and IMU
- Roll and pitch brackets counter the frame’s tilt

The tabletop demonstration uses no flight motors or ESCs. Servo speed, backlash and sensor behavior are simplified in the simulation.

## Explore

- Fly over Bengaluru or search for a location
- Switch between Chase, Orbit and stabilized FPV views
- Compare Complementary Filter ON, Noisy Accel, Gyro Drift and Rigid Mount
- Use the virtual joysticks or W/S, A/D, arrow keys and Q/E
- Drag to orbit, right-drag or Shift-drag to pan, and scroll to zoom
- Press R to reset the view or Shift+R to reset flight

## Optional Google Maps

Copy `.env.example` to `.env` and provide a Google Maps key, or enter a session key in Map settings. Google Map Tiles and Geocoding APIs require a configured Google Cloud project and may incur charges. The app falls back to Esri satellite terrain and OpenStreetMap features when Google tiles are unavailable.

## Stack and credits

Three.js, Vite, 3D Tiles Renderer, Esri World Imagery, Mapzen elevation tiles and OpenStreetMap. Built with AI-assisted prototyping using Codex.

Run `npm test` for the physics tests and `npm run build` for a production build.
