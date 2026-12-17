import { useSyncExternalStore } from 'react';
import config from '../brand.config.json';

export const brand = config;
export type RoleKey = keyof typeof brand.roles;

const listeners = new Set<() => void>();
let currentName = brand.name;

export function brandName(): string {
  return currentName;
}

export function setBrandName(name: string) {
  const next = typeof name === 'string' && name.trim() ? name.trim() : brand.name;
  if (next === currentName) return;
  currentName = next;
  applyDocumentMeta();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useBrandName(): string {
  return useSyncExternalStore(subscribe, brandName, brandName);
}

export function asset(name: string): string {
  return `${import.meta.env.BASE_URL}assets/${name}`;
}

function applyDocumentMeta() {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', `${currentName} — ${brand.description}`);
  const icon = document.querySelector('link[rel="icon"]');
  if (icon) icon.setAttribute('href', asset(brand.assets.mark));
}

export function applyBrandTheme() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const t = brand.theme;
  const vars: Record<string, string> = {
    '--brand-accent': t.accent,
    '--brand-accent-dark': t.accentDark,
    '--brand-accent-darker': t.accentDarker,
    '--brand-accent-soft': t.accentSoft,
    '--brand-success': t.success,
    '--brand-text': t.text,
    '--brand-bg': t.background,
    '--brand-panel-top': t.panelTop,
    '--brand-panel-bottom': t.panelBottom,
    '--brand-shadow': t.shadow,
    '--brand-glow': t.glow,
    '--brand-font': t.font,
    '--brand-display-font': t.displayFont,
    '--brand-bg-image': `url("${asset(brand.assets.background)}")`,
  };
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
  document.title = `${currentName} — ${brand.tagline}`;
  applyDocumentMeta();
}
