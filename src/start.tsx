import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

export function start() {
  const root = document.getElementById('root');
  if (!root) throw new Error('root element missing');

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
