import type React from 'react';

/*
 * Finds every screen in src/prototype/screens/ and gives it a route, so adding a screen file is
 * all it takes to make it reachable. HomeScreen.tsx is "/", and other files map from their name:
 * screens/OnboardingStartScreen.tsx → /onboarding-start, screens/settings/ProfileScreen.tsx →
 * /settings/profile. A screen can pick its own path with `export const routePath = '/somewhere'`.
 */

export type PrototypeScreen = {
  routePath: string;
  Component: React.ComponentType;
};

type ScreenModule = {
  default?: React.ComponentType;
  routePath?: string;
  [key: string]: unknown;
};

const screenModules = import.meta.glob<ScreenModule>('./screens/**/*.tsx', { eager: true });

const HOME_SCREEN_NAME = 'HomeScreen';
const SCREEN_SUFFIX = 'Screen';
const WORD_BOUNDARY = /([a-z0-9])([A-Z])/g;
const NON_WORD = /[^a-z0-9]+/gi;
const DASH_BOUNDARY = /(^-|-$)/g;

const toKebab = (value: string) =>
  value.replace(WORD_BOUNDARY, '$1-$2').replace(NON_WORD, '-').replace(DASH_BOUNDARY, '').toLowerCase();

const getScreenName = (modulePath: string) => (modulePath.split('/').pop() ?? modulePath).replace(/\.tsx$/, '');

const inferRoutePath = (modulePath: string) => {
  if (getScreenName(modulePath) === HOME_SCREEN_NAME) return '/';
  const segments = modulePath
    .replace('./screens/', '')
    .replace(/\.tsx$/, '')
    .split('/')
    .map((segment) => toKebab(segment.replace(new RegExp(`${SCREEN_SUFFIX}$`), '')))
    .filter(Boolean);
  return `/${segments.join('/')}`;
};

const getComponent = (module: ScreenModule, screenName: string): React.ComponentType | undefined => {
  const candidate = module.default ?? module[screenName];
  return typeof candidate === 'function' ? (candidate as React.ComponentType) : undefined;
};

export const prototypeScreens: PrototypeScreen[] = Object.entries(screenModules)
  .map(([modulePath, module]) => {
    const Component = getComponent(module, getScreenName(modulePath));
    if (!Component) return null;
    return { routePath: module.routePath ?? inferRoutePath(modulePath), Component };
  })
  .filter((screen): screen is PrototypeScreen => screen != null)
  .sort((a, b) => (a.routePath === '/' ? -1 : b.routePath === '/' ? 1 : a.routePath.localeCompare(b.routePath)));
