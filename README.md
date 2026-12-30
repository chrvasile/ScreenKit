# ScreenKit

**Prototype mobile apps inside realistic phone shells.**

ScreenKit puts your screens inside a simulated phone: iPhone, Android, or the folding **iPhone Duo**, each with its real screen size and safe areas. Around the phone you get tools for looking closely at what you've made: slow-motion replay for inspecting animations, quick screenshots, and a safe-zone overlay. What you build in it is up to you.

https://github.com/user-attachments/assets/0988d82e-e33a-451d-b8ba-55ba56f22eb6

## Get started

You need [Node.js](https://nodejs.org) 20 or newer. In a terminal, run:

```bash
npx create-screenkit my-prototype
```

This makes a folder called `my-prototype` with a fresh copy of ScreenKit in it and installs what it needs. Then start it:

```bash
cd my-prototype
npm run dev
```

Open the address it shows in your browser. Your first screen is in `src/prototype/screens/HomeScreen.tsx`.

The command only creates new projects. If the folder already has files in it, it stops and changes nothing.

## What's included

- **Phone frame** — a choice of devices: Small / Medium / Large iPhones (notch, original Dynamic Island, and new Dynamic Island), an Android phone (Pixel 8), and the iPhone Duo. Each uses the real device's screen size and safe areas, with a safe-zone overlay.
- **iPhone Duo in 3D** — a toolbar under the Duo with rotate and closed / half-open / open, plus a hinge you can drag anywhere from flat to folded. The phone is Apple's own 3D model, folding realistically with Apple-style screen blur. Whenever the hinge comes to rest — flat, shut, or part-folded — the screen is live and clickable, laid out for that pose.
- **Screenshots** — capture the current screen as a PNG.
- **Slowdown** — Record an interaction on the phone, then replay it at 1×, ½×, ¼×, or ⅒×, scrub the timeline, or step one frame at a time (← →, Shift for 0.1s). Works in all popular browsers.
- **Design system slot** — a small neutral starter design system you can replace with your own.
- **Light/Dark mode** — surround your screen with a light or dark colour to work more comfortably and reduce eye strain.

## Bring your own design system

Everything visual comes from `src/design-system/`:

- `tokens/` — colours, typography, spacing, radii, shadows, and motion. Swap the values for your own, keeping the exported names.
- `components/` — add your own components here.
- Fonts — the starter uses [Allo](https://github.com/joshpuckett/allo), a free, open-source typeface. To use your own, see the comments in `src/index.css`. Only include fonts you're licensed to share.
- Icons — `LineIcon` ships about 250 [Tabler](https://tabler.io/icons) outline icons (MIT, licence in `icons/tabler/`), drawn at a 1.25 stroke by default (`DEFAULT_ICON_STROKE`). Add any other Tabler icon by name with `npm run add:icons -- rocket planet`, or bring your own set with `npm run import:icons -- path/to/your/svgs`.

Open **Design System** from the ⋯ menu to see everything at a glance.

## Contributing

Bug reports, ideas, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to get involved, and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for how we treat each other. To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Third-party credits are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

ScreenKit is an independent project maintained by [Christian Vasile](https://christianvasile.com).
