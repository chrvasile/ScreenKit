# Releasing ScreenKit: always ask about npm

This applies only in ScreenKit's own repository (the `origin` remote is `chrvasile/ScreenKit`). In a
project made from ScreenKit, ignore it.

ScreenKit also ships as the npm package `create-screenkit` (`npx create-screenkit my-prototype`).
Pushing to GitHub does **not** update that package, and the maintainer has asked to be reminded.

## Every time a change to ScreenKit is pushed to main

Whichever way it gets there (a direct push, `/push`, or merging a pull request), always ask:

> Do you want to push this to npm as well?

- Ask every time, even for a small change. Never skip it, and never assume the answer is yes.
- Say in one plain line what npx users would get, comparing `npm view create-screenkit version` with
  the version in `package.json`. If npm already has everything, say that instead of asking.
- Raise the version in `package.json` and `package-lock.json` with every push to main
  (`npm version patch --no-git-tag-version`). npm never accepts the same version number twice.

## If the answer is yes

1. Start from the pushed commit, with nothing uncommitted.
2. Run `npm run build:create`, then `npm publish --dry-run ./create-screenkit/dist`.
3. Check `npm whoami`. If it isn't logged in, the maintainer runs `npm login`.
4. Give the maintainer the `npm publish <full path>/create-screenkit/dist` command to run. Publishing
   needs their approval in the browser. Never create a token that bypasses two-factor authentication.
5. npm can take a few minutes to process it. When the new version is live, test the real
   `npx create-screenkit` in an empty folder and build the project it makes.
