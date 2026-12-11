<p align="center"><img src="docs/assets/pixel-spell-cover.png" alt="Illustrated pixel-art greenhouse with a glowing rune, rain, and fireflies" width="100%"><br><em>AI-generated cover illustration</em></p>

# Pixel Spell Lab

> Can a browser learn your handwriting well enough to tell a rain spell from a firefly?

I built a moonlit greenhouse to try it. Draw a circle for Sprout, a V for Rain, or a zigzag for Fireflies. You supply the examples, train the classifier, then draw again to see what grows, falls, or lights up.

![A V-shaped Rain rune above a cloud showering the greenhouse path](docs/assets/spell-cast.png)

The Rain spell in a frame from a recorded webcam session. You can try all three effects with a mouse or touchscreen.

## Teach the greenhouse three runes

Use Node.js 24 LTS and install the locked dependencies.

~~~sh
npm ci
npm run dev
~~~

Open the local URL printed by Vite. Choose **Try with mouse** and draw each rune in a single stroke.

1. In **Train**, select a rune and draw five examples. Repeat for the other two runes, then choose **Train model**.
2. In **Cast**, draw without selecting a label. An accepted prediction triggers its garden effect. **Preview FX** lets you see each effect before training.
3. In **Test**, give each rune two fresh labeled examples and choose **Evaluate**. Read the confusion matrix to see which shapes the model mixed up. Rejected strokes count as misses.

## Draw in the air

Run `npm run setup:vision` to download the pinned MediaPipe hand model and verify its SHA-256. Restart the dev server, or run setup before building for production. On localhost or HTTPS, choose **Enable camera**, pinch your thumb and index finger, draw with your fingertip, then release. Escape cancels a stroke.

Camera frames stay in the browser. The hand tracker supplies fingertip coordinates. A separate three-class linear model learns from your strokes. It samples each path at 32 evenly spaced points and can reject a drawing when the leading score is too low or too close to the runner-up. A confident prediction can still be wrong. Refreshing clears the examples and model.

## Build and preview

`npm run build` writes the production site to `dist/`. Run `npm run preview` to open it locally. Run `npm run setup:vision` before building if you want camera support in the production site.

## Run the checks

~~~sh
npm run typecheck
npm test
npm run setup:vision
npx playwright install chromium
npm run test:e2e
~~~

Playwright builds and serves the production app, drives the drawing pad, and checks camera handling with simulated input.

## Credits

- Tracking runtime and pre-trained FP16 hand model by Google MediaPipe, both Apache 2.0. [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web), [model card and artifact provenance](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full).
- Original Canvas 2D pixel art. The lab has no audio assets.
- The build bundles Thai and Latin WOFF2 subsets. Chakra Petch is by the Chakra Petch Project Authors and Sarabun is by the Sarabun Project Authors. Both use the SIL Open Font License 1.1. [Chakra Petch](https://fontsource.org/fonts/chakra-petch), [Sarabun](https://fontsource.org/fonts/sarabun), [license files](public/font-licenses).
- Built with [Vite](https://vite.dev/) and [TypeScript](https://www.typescriptlang.org/). Tested with [Vitest](https://vitest.dev/) and [Playwright](https://playwright.dev/).
