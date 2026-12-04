import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './prototype/App';
// Allo, the typeface of the tool around the phone and of the starter design system. It comes from
// the allo-font package (SIL Open Font License), so its updates arrive like any other dependency's.
import 'allo-font';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
