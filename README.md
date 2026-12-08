# PSL Ratio Lab

A browser-based 3D geometric facial landmark and proportion analyzer built with a modular three-file structure (`index.html`, `style.css`, and `app.js`) and MediaPipe Face Landmarker (`478` landmarks).

## Features

- **Photo Upload & Webcam Tracking:** Upload a front photo (with drag-and-drop support) plus an optional 90° side profile photo, or run live tracking from a webcam.
- **Toggleable Canvas Overlays:** Switch facial guides, jawline contour lines, and the 478-point landmark mesh on or off independently.
- **0–8 Heuristic Scoring & Curve:** Computes weighted geometric metrics across proportions, harmony, regional landmark alignment, and optional profile gonial angle on an informal 0–8 scale centered around `~4.0`, plotted on an SVG bell curve.
- **Pose Warning Badge:** Flags head roll or horizontal turn skew that can distort 2D landmark measurements.
- **Recent Scans & Summary Export:** Saves recent scans locally in the browser (`localStorage`) with click-to-inspect support, a reset option for the active scan, and a one-click summary copy button.
- **Dark & Bright Themes:** Includes a true-black dark mode with bright-mode-inspired rainbow accents alongside a bright mode toggle.

## Project Structure

- `index.html` — Page layout, upload controls, canvas viewport, score curve, ratios list, and scan history container.
- `style.css` — Dark/bright theme variables, responsive grid layout, overlay controls, and scan list styling.
- `app.js` — MediaPipe vision setup, image/webcam rendering, geometric ratio and 0–8 score calculations, and `localStorage` scan history.

## Accuracy & Scale Notes

- The PSL scale is an informal internet heuristic with no scientific or validated formula; landmark scores are rough approximations rather than objective or medical measurements.
- Camera lens distortion, distance, lighting, facial expression, head pose (roll, pitch, yaw), and 2D depth limits all affect landmark geometry.

## Publishing on GitHub Pages

1. Push `index.html`, `style.css`, and `app.js` (along with this `README.md`) to a GitHub repository.
2. Open the repository on GitHub and go to **Settings > Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose your branch (such as `main`) and `/ (root)` folder, and save.
4. Open the generated GitHub Pages URL once the deployment finishes.