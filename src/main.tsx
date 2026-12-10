import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initAuth } from './cloud';
import { fontFaces } from './shared/fonts';
import { RESUME_CSS } from './shared/resumeCss';
import './app.css';
import './site.css';
import './ats.css';

// Resume sheet styles live in TS so the server-side PDF renderer can import the same string.
const style = document.createElement('style');
style.textContent = fontFaces() + RESUME_CSS;
document.head.append(style);

void initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
