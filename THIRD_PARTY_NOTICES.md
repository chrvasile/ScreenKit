# Third-party notices

ScreenKit itself is MIT licensed (see [LICENSE](LICENSE)). It builds on the work below.

## iPhone Duo · Fold Preview

The 3D iPhone Duo (`src/shell/duoModel/`) is adapted from
[chuspeeism/iphone-duo](https://github.com/chuspeeism/iphone-duo): the fold deformation, the
screen-handoff shader and where to find Apple's model.
MIT License, Copyright (c) 2026 jadon7.

## iPhone Duo animation

The screen's blur and dimming as the phone folds follow
[akashtdev/iphone-duo-animation](https://github.com/akashtdev/iphone-duo-animation).
MIT License, Copyright (c) 2026 Akash T.

## three.js

3D rendering uses [three.js](https://threejs.org).
MIT License, Copyright (c) three.js authors.

## Tabler Icons

The icons in `icons/tabler/` and the `LineIcon` component are from
[Tabler Icons](https://tabler.io/icons). MIT License, Copyright (c) 2020-2026 Paweł Kuna.
The full license is also kept alongside the icons in `icons/tabler/LICENSE`.

## The MIT License

The four projects above are each provided under these terms, with the copyright notices given
above:

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Allo

The toolbars and menus around the phone, and the starter design system, use
[Allo](https://github.com/joshpuckett/allo), a typeface by Josh Puckett, installed from the
`allo-font` package. It is not part of ScreenKit's MIT license: it is licensed under the SIL Open
Font License, Version 1.1, Copyright 2026 Josh Puckett, and Copyright (c) 2016 The Inter Project
Authors. The full license comes with the package (`node_modules/allo-font/OFL.txt`).

## Apple's iPhone Duo model

The iPhone Duo 3D model is Apple's. It is **not** part of this repository or covered by its MIT
license: `scripts/fetch-duo-model.mjs` downloads it from apple.com onto your own machine. Your use
of the model is subject to Apple's own terms.

## Trademarks

iPhone and Xcode are trademarks of Apple Inc. Android and Pixel are trademarks of Google LLC. ScreenKit is not
affiliated with or endorsed by Apple or Google.
