import { useSyncExternalStore } from 'react';

/*
 * A tiny path router. "/" is the assistant, "/how-it-works" is the architecture page and "/slides" is the deck.
 * The backend serves index.html for any unknown path, so a reload on any of them works.
 * ?site= is kept when moving between pages.
 */

export type Route = 'assistant' | 'how' | 'slides';

function readRoute(): Route {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/how-it-works') return 'how';
  if (path === '/slides') return 'slides';
  return 'assistant';
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

/** The active page, read from the path. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, readRoute, () => 'assistant' as Route);
}

export function routePath(route: Route): string {
  if (route === 'how') return '/how-it-works';
  if (route === 'slides') return '/slides';
  return '/';
}

/** Pushes a page onto the history and tells the router. Used by the in-app links. */
export function navigate(route: Route): void {
  if (readRoute() === route) return;
  window.history.pushState(null, '', `${routePath(route)}${window.location.search}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}
