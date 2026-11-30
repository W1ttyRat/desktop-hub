# Live2D files

The model folders hold this project's own models (`.moc3` and texture).

## Cubism Core (not in the repo)

The Live2D mascot style needs Live2D Cubism Core. It is proprietary Live2D software under the
[Live2D Proprietary Software License Agreement](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html),
so this repository does not include it.

1. Get the Cubism SDK for Web from the [official download page](https://www.live2d.com/en/sdk/download/web/). You must
   accept Live2D's licence terms there.
2. Copy `Core/live2dcubismcore.min.js` from the zip to `resources/live2d/core/live2dcubismcore.min.js` (create the
   folder; git ignores it).
3. Restart `npm run dev`, or build again.

Developed with Core 5.1.0.

Without the file, typecheck, tests and builds still work. The app draws every character in the Illustrated style and
shows a hint in the panel. A build contains Core only if the file was there at build time.

If you give a build with Core to others, check the licence first: it sets conditions on redistribution and may require a
publication licence ([SDK release licence](https://www.live2d.com/en/sdk/license/)).
