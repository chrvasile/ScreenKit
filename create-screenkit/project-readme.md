# My ScreenKit prototype

A mobile app prototype that runs inside a simulated iPhone, Android phone, or iPhone Duo. Made with [ScreenKit](https://github.com/chrvasile/ScreenKit).

## Start it

```bash
npm run dev
```

Then open the address it shows in your browser. If it says something is missing, run `npm install` first.

## Where things are

- `src/prototype/screens/` holds your screens, one file each. `HomeScreen.tsx` is the first one. New files are picked up automatically: `ProfileScreen.tsx` appears at `/profile`.
- `src/design-system/` holds the colours, type, spacing, and components. Swap in your own.
- `CLAUDE.md` and `AGENTS.md` are instructions for AI coding tools, so they build with your design system.

## Credits

ScreenKit is [MIT licensed](LICENSE). Third-party credits are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
