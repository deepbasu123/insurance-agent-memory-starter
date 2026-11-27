import type { SiteSkin } from '../types';

/*
 * The customer skin. "uk" is the default. Resolution order: ?site= in the URL (also saved),
 * then the skin saved in this browser, then bootstrap.site_default. There is no visible switch.
 */

export const SITE_STORAGE_KEY = 'insurance-demo.site';

const TITLE: Record<SiteSkin, string> = {
  uk: 'Insurance Memory | Agent memory demo',
  au: 'Insurance Memory | Agent memory demo',
};

const THEME_COLOUR: Record<SiteSkin, string> = {
  uk: '#2843d0',
  au: '#001464',
};

export function isSkin(value: unknown): value is SiteSkin {
  return value === 'uk' || value === 'au';
}

export function storedSite(): SiteSkin | null {
  try {
    const value = window.localStorage.getItem(SITE_STORAGE_KEY);
    return isSkin(value) ? value : null;
  } catch {
    return null;
  }
}

/** The skin the URL asked for, which is also remembered. Null when no skin was requested. */
export function requestedSite(): SiteSkin | null {
  const fromUrl = new URLSearchParams(window.location.search).get('site');
  if (isSkin(fromUrl)) {
    try {
      window.localStorage.setItem(SITE_STORAGE_KEY, fromUrl);
    } catch {
      // Storage can be unavailable. The URL still decides for this page load.
    }
    return fromUrl;
  }
  return storedSite();
}

/** Sets the skin tokens, the tab title and the browser theme colour. */
export function applySite(site: SiteSkin): void {
  document.documentElement.dataset.site = site;
  document.title = TITLE[site];
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLOUR[site];
}
