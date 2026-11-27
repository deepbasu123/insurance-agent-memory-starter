import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/hind/400.css';
import '@fontsource/hind/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/studio.css';
import { readTheme, ThemeProvider } from './app/ThemeContext';
import { requestedSite } from './site/skin';
import App from './app/App';

// The skin is set before the first paint, so the page never flashes the wrong colours.
document.documentElement.dataset.site = requestedSite() ?? 'uk';
document.documentElement.dataset.theme = readTheme();

const container = document.getElementById('root');
if (!container) throw new Error('The root element is missing from index.html');

createRoot(container).render(
  <StrictMode>
    <ThemeProvider><App /></ThemeProvider>
  </StrictMode>,
);
