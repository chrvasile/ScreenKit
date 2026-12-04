import React from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../design-system/theme';
import { FrameProvider, IPhoneFrame } from '../shell';
import { prototypeScreens } from './screenRegistry';

export const App: React.FC = () => (
  // reducedMotion="user": when someone has "Reduce motion" on, every Framer Motion animation drops
  // its movement (slides, scales) and keeps only gentle fades.
  <MotionConfig reducedMotion="user">
    <ThemeProvider initialTheme="auto">
      <FrameProvider>
        <BrowserRouter>
          <PrototypeApp />
        </BrowserRouter>
      </FrameProvider>
    </ThemeProvider>
  </MotionConfig>
);

const PrototypeApp: React.FC = () => (
  <IPhoneFrame>
    <Routes>
      {prototypeScreens.map(({ Component, routePath }) => (
        <Route key={routePath} path={routePath} element={<Component />} />
      ))}
    </Routes>
  </IPhoneFrame>
);
