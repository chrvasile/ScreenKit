# ScreenKit

## Project context

ScreenKit is a scaffolding tool for building interactive mobile app prototypes. Prototypes built from this template render inside a simulated phone (iPhone, Android, or iPhone Duo) and are used to test interaction patterns and product ideas with users.

The design system lives in `src/design-system/`. Out of the box it is a small **neutral starter** (grey palette, the Allo typeface, a few components) meant to be replaced or extended with the team's own design system — tokens (colours, typography, spacing, radii, shadows, motion) and components. Whatever is in there is the source of truth: build with it, not around it.

## Design System Rules

These rules apply to every file you create or modify.

1. **Never hardcode values.** Do not hardcode hex colour values, pixel sizes, font names, font weights, or spacing values anywhere in prototype code. Every value must come from the design system.

2. **Always import from the design system.** Import tokens from `src/design-system/tokens` and components from `src/design-system/components`.

3. **Check before building.** Before creating any UI element, check `src/design-system/components/` for a matching component. If it exists, use it. If one partially matches, extend it rather than duplicating it. If nothing matches, build the new element from tokens (see "Idea to Prototype" below).

4. **Token usage in Tailwind.** Design tokens are available as Tailwind utility classes (e.g. `bg-primary` for the background role, `text-primary` for content, `border-default`, `rounded-CARD`, `rounded-BUTTON`, `p-S`, `gap-M`, `font-body`). Prefer these over inline styles where possible.

5. **No external component libraries.** Do not install or use component libraries such as shadcn/ui, Radix, MUI, Chakra, or similar. All UI must come from the design system in this repo or be built from scratch using its tokens.

6. **Platform-native interaction patterns.** Interactive elements must feel native to the device the prototype is shown on, and follow it when the device changes. Read the platform with `usePlatform()` (exported from `src/shell`): it returns `'iOS'` for iPhones and the iPhone Duo, and `'Android'` for Android phones. Never hardcode a platform or assume iOS. Design system components (e.g. `Button`) already adapt by themselves; anything you build from tokens must adapt too.

   **On iOS:**
   - Pressable elements use Framer Motion `whileTap={{ scale: 0.97 }}` for touch feedback.
   - Navigation transitions: push = slide from right, modal = slide from bottom.
   - Bottom sheets animate up from below using Framer Motion `AnimatePresence`.
   - Haptic equivalents are visual (scale, opacity shift) — not literal haptics.

   **On Android (Material Design 3):**
   - Pressable elements show a ripple, not a shrink: give the element `position: relative`, put `<Ripple />` (from `src/design-system/components`) inside it, and do not use `whileTap` scale.
   - Navigation transitions: forward = the new screen slides in a short distance (`AndroidSharedAxisDistance`) from the right while fading in, and the old screen fades out; back is the reverse. It is never a full-width slide. Use `AndroidMotionTransitions.push.slow`.
   - Bottom sheets and full-screen dialogs arrive from the bottom over a dimmed backdrop using `AndroidMotionTransitions.modal`, and leave faster than they arrive (`AndroidMotionEasing.emphasizedAccelerate` with `AndroidMotionDuration.fast`), using Framer Motion `AnimatePresence`.
   - Use timed transitions rather than `MotionSpring` (the springs are tuned for the iOS feel).

7. **Motion tokens are mandatory.** Never hardcode durations, easing curves, or spring parameters. Import motion tokens from `src/design-system/tokens` (defined in `motion.ts`):
   - `MotionTransitions.<group>.<speed>` — pick the group by what is happening (`scaleIn`, `scaleOut`, `fade`, `move`, `push`, `modal`), then the speed (`fast`, `normal`, `slow`). Convert with `framerFromDef(...)` for Framer Motion or `cssTransition(...)` for CSS.
   - `MotionSpring.default | gentle | bouncy` for spring-driven motion (sheets, drags).
   - `MotionDuration` / `MotionEasing` for anything lower level.
   - The tokens above are the iOS feel. Android has its own set with the same groups and speeds: `AndroidMotionTransitions`, `AndroidMotionDuration`, `AndroidMotionEasing`. `transitionsFor(usePlatform())` returns the right set for the selected device, e.g. `framerFromDef(transitionsFor(platform).modal.normal)`.
   If no token fits, add one to `motion.ts` rather than hardcoding a value.

8. **Safe area awareness.** The "safe area" is the set of edge regions that sit behind device chrome — the notch, Dynamic Island, front camera, and home indicator — where content would be clipped or obscured on a real device. Screen content must never render into the safe area.

   - **Read insets from the frame, never hardcode them.** Call `useSafeArea()` (exported from `src/shell`). It returns `{ top, bottom, left, right }` in points for the active device preset. Add the relevant inset to your padding on every edge that has one, or wrap content in the `SafeArea` component from `src/design-system/components` (its `edges` prop defaults to top + bottom — pass `left`/`right` too when they matter). `HomeScreen.tsx` is the reference pattern.
   - **Respect all four edges.** Classic iPhones only have top and bottom insets. On the **iPhone Duo**, the outer screen and the inner screen in landscape put the status bar and controls in an 84pt **rail** down the **right** edge, so those presets carry a right inset instead of a top one (the inner screen in portrait goes back to a normal top status bar). Always reading the live `useSafeArea()` values makes the same code correct on every device.
   - **Folded iPhone Duo = two separate screens.** When the Duo is partially folded (the `duo-inner-landscape-folded` preset), `useFrame()?.spec.foldRegion` (`{ axis, center, thickness }`) describes a hinge region down the middle. **No element may render across the fold**: lay the screen out as two panes with the fold as the gutter, keep each piece of content wholly inside one pane, and put nothing tappable over the fold. When the Duo is fully open (`duo-inner-landscape`), `foldRegion` is absent and content may span the full width. `HomeScreen.tsx` shows the minimal version.

## Workflow: Figma to Prototype

When a designer provides a Figma file or Figma MCP output:

1. Render the screen visually as provided in the Figma spec.
2. After rendering, perform a reconciliation pass:
   a. For every colour value in the Figma spec, check whether it matches a token in `src/design-system/tokens/colors.ts`. If it matches (exact or near-exact), replace the hardcoded value with the token reference.
   b. For every UI element in the Figma spec, check whether a matching component exists in `src/design-system/components/`. If it does, replace the raw implementation with the component.
   c. For every animation or transition in the Figma spec (duration, easing, delay), match it to the closest token in `src/design-system/tokens/motion.ts`.
3. Do not silently skip reconciliation. If a colour, element, or motion value could not be matched, leave a comment in the code: `// No design system match found for [value/element] — using raw value`.
4. The output should be a screen that looks identical to the Figma spec but is built on design system primitives wherever possible.

## Workflow: Idea to Prototype

When a designer describes what they want in natural language:

1. Generate the UI using design system components and tokens exclusively. Do not invent visual decisions.
2. If the design system does not have a component for something, build it from scratch using only tokens — not arbitrary values.
3. Follow the platform-native interaction patterns (iOS or Android, whichever device is selected) as described in the Design System Rules section.
4. Structure output as one file per screen in `src/prototype/screens/`.
5. If the designer asks for navigation or linking between screens, implement it using React Router with screen transitions appropriate to the navigation type (push or modal) and the platform.

## Prototype Structure

- One file per screen in `src/prototype/screens/`.
- Prototype-specific components (not from the design system) go in `src/prototype/components/`.
- Do not put prototype logic inside design system files.
- For routing between screens, use React Router. On iOS, push navigation slides from right and modal navigation slides from bottom; on Android, follow the Android patterns in rule 6.
- Prototypes can be as simple or as complex as needed — from a three-screen flow to a full vision prototype with branching logic.

## Screens and routes

Every screen file in `src/prototype/screens/` is picked up automatically and given a route — no registration needed. `HomeScreen.tsx` is `/`; other files map from their name (`OnboardingStartScreen.tsx` → `/onboarding-start`, `settings/ProfileScreen.tsx` → `/settings/profile`). To choose a different path, export it from the screen file: `export const routePath = '/somewhere';`.

## Bringing in your own design system

- Replace the values in `src/design-system/tokens/` with your own. **Keep the exported names** (`colors`, `colorRoles`, `Spacing`, `Radii`, `BorderWidth`, `fontFamilies`, `typographySizeMap`, `MotionTransitions`, …) and the colour-role names — the phone shell and Tailwind config read them.
- Add components to `src/design-system/components/` (one folder each, `index.tsx` + `types.ts`) and export them from `components/index.ts`.
- Custom fonts: put files in `public/fonts/`, add `@font-face` rules in `src/index.css`, and update `fontFamilies` in `tokens/typography.ts`. Only use fonts you are licensed to distribute.
- Icons: `LineIcon` uses a curated set of Tabler outline icons (source SVGs in `icons/tabler/`, default stroke `DEFAULT_ICON_STROKE` = 1.25). Every icon outside the phone screen (toolbar, menus, Duo bar, Slowdown) comes from `LineIcon`. If an icon is missing, add it from Tabler with `npm run add:icons -- <tabler-name>` rather than drawing one; the device outlines (iPhone, Android, Duo) and the phone's status bar stay hand-drawn. Custom icon sets: `npm run import:icons -- <folder-of-svgs>`.

## What Not To Do

- Do not install new npm packages without being asked.
- Do not modify files in `src/design-system/` unless explicitly asked to update the design system.
- Do not use `any` in TypeScript.
- Do not create global CSS overrides that could break design system component styles.
- Do not use `px` values directly in component code — use spacing tokens.
