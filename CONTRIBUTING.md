# Contributing to ScreenKit

Thanks for wanting to help. ScreenKit is used by designers as much as developers, so every kind of contribution is welcome: bug reports, ideas, wording fixes, and code.

## Ways to help

- **Report a bug.** [Open an issue](https://github.com/chrvasile/ScreenKit/issues/new/choose) and say what you did, what you expected, and what happened instead. A screenshot or screen recording helps a lot.
- **Suggest an idea.** Open an issue describing the problem you're trying to solve, not only the solution.
- **Send a change.** Small fixes can go straight to a pull request. For anything bigger, please open an issue first so we can agree on the direction before you spend time on it.

## House rules for code

The full rules live in [CLAUDE.md](CLAUDE.md) (also read by AI coding tools). The short version:

- **Use the design system.** No hardcoded colours, sizes, fonts, or animation timings. Everything comes from `src/design-system/tokens`.
- **No component libraries.** Build from the design system or from tokens.
- **Icons come from Tabler.** If one is missing, add it with `npm run add:icons -- <tabler-name>` rather than drawing a new one.
- **Respect the safe area** on all four edges, and never place content across the iPhone Duo's fold.
- **No new npm packages** without discussing it in an issue first.
- **No `any` in TypeScript.**
- **Don't change how existing animations feel** as a side effect of another fix. If motion needs to change, make that its own pull request.

If you use an AI coding tool to contribute, that's welcome. You're still responsible for the change, so please test it yourself before opening the pull request.

## What must never be committed

- **Apple's iPhone Duo 3D model** (`public/duo-model/`). It belongs to Apple and is downloaded onto each person's machine instead.
- **Fonts, icons, or images you don't have the right to share.** The starter design system is deliberately neutral.
- **A company's private design system.** Keep that in your own copy of ScreenKit.
- **Passwords, keys, or tokens** of any kind.

## Licensing

ScreenKit is [MIT licensed](LICENSE). By contributing, you agree that your contribution is released under the same license. If you adapt code from another project, say so in the pull request and add it to [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Being kind

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
