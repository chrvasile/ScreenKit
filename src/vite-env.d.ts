/// <reference types="vite/client" />

// Provided by the `app-version` Vite plugin (see vite.config.ts): ScreenKit's version number from
// package.json, shown in the phone shell's ⋯ menu.
declare module 'virtual:app-version' {
  const appVersion: string;
  export default appVersion;
}
