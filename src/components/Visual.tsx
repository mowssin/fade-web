import { icons, type IconName } from '../data';
import type { CSSProperties } from 'react';

export const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

export function Pixel({ children }: { children: string }) {
  return <span className="pixel">{children}</span>;
}

export function Icon({ name }: { name: IconName }) {
  return <span className="ico"><svg viewBox="0 0 16 16" aria-hidden="true"><path fillRule="evenodd" stroke="none" d={icons[name]} /></svg></span>;
}

export function Divider({ bottom = false }: { bottom?: boolean }) {
  return <div className={`divider${bottom ? ' bottom-divider' : ''}`} aria-hidden="true" />;
}

export function Heading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-heading"><p className="eyebrow">{eyebrow}</p><h1><Pixel>{title}</Pixel></h1><p>{description}</p></div>;
}

export const toneStyle = (tone: string, dark: string) => ({ '--tone': tone, '--dark': dark } as CSSProperties);
