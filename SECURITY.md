# Security

## Reporting a problem

If you find a security problem in ScreenKit, please **don't open a public issue**. Report it privately instead:

1. Go to the [Security tab](https://github.com/chrvasile/ScreenKit/security) of this repository.
2. Click **Report a vulnerability**.

Please give me a chance to fix the problem before sharing it publicly.

## What to know about ScreenKit

ScreenKit is a prototyping tool that runs on your own computer. It has no accounts, no server, and collects no data. Three things are worth knowing:

- **It downloads one file by itself.** `scripts/fetch-duo-model.mjs` fetches Apple's iPhone Duo 3D model from apple.com during `npm install` and when the project starts. It only saves that file into `public/duo-model/`, and only if it is exactly the file ScreenKit was tested with; it doesn't run it. To skip the download, install with `npm install --ignore-scripts` (the Duo then appears as a flat phone).
- **Slowdown records your screen, but keeps it to itself.** The Slowdown tool asks your browser for permission to share the screen so it can replay an interaction slowly. Recordings stay in your browser's memory, are never uploaded anywhere, and disappear when you refresh the page.
- **Prototypes are not production apps.** Don't put real passwords, keys, or customer data into a prototype, especially one you publish online.

## Supported versions

Only the latest version on the `main` branch receives fixes.
