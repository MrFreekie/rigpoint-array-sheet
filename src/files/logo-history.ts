// The logos chosen before, kept on this device by the installed app only. A page open in a browser keeps nothing.

import { isValidLogo } from './logo';

const KEY = 'arraysheet-logos';
export const LOGO_HISTORY_MAX = 8;

/** True when the app runs from its own icon rather than in a browser tab. */
export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const own = ['standalone', 'minimal-ui', 'window-controls-overlay'];
  return own.some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches) || (navigator as { standalone?: boolean }).standalone === true;
}

/** Newest first. Anything unreadable in storage is left out. */
export function readLogoHistory(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string' && v !== '' && isValidLogo(v)).slice(0, LOGO_HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

function write(logos: string[]): string[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(logos));
  } catch {
    // Storage is full or blocked: the logo still works for this file.
  }
  return logos;
}

export const rememberLogo = (logo: string): string[] => write([logo, ...readLogoHistory().filter((l) => l !== logo)].slice(0, LOGO_HISTORY_MAX));

export const forgetLogo = (logo: string): string[] => write(readLogoHistory().filter((l) => l !== logo));
