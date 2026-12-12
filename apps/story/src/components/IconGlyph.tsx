'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { icons as lucideIcons } from 'lucide-react';
import type { CustomIcon } from '@visual-flow/story-core';
import { LegacyIcon } from './icons';

/** `true`: it takes the share of its box that a backdrop leaves it. `whole`: all of its box. */
type Fit = boolean | 'whole';

interface GlyphProps {
  name: string;
  fit: Fit;
  color: string;
}

type IconSet = (props: GlyphProps) => ReactNode;

const CustomIconsContext = createContext<Record<string, CustomIcon>>({});

/** Custom icons drawn in the project (`Project.assets.icons`), for every glyph below it. */
export function CustomIconsProvider({ icons, children }: { icons?: Record<string, CustomIcon>; children: ReactNode }) {
  return <CustomIconsContext.Provider value={icons ?? {}}>{children}</CustomIconsContext.Provider>;
}

function size(fit: Fit): string | number {
  return fit === 'whole' ? '100%' : fit ? '46%' : 72;
}

function LucideGlyph({ name, fit, color }: GlyphProps) {
  const pascal = name.replace(/(^|-)([a-z0-9])/g, (_match, _dash: string, char: string) => char.toUpperCase());
  const Icon = lucideIcons[pascal as keyof typeof lucideIcons];
  if (!Icon) return <MissingGlyph fit={fit} color={color} />;
  return <Icon width={size(fit)} height={size(fit)} color={color} strokeWidth={1.75} aria-hidden />;
}

function CustomGlyph({ name, fit, color }: GlyphProps) {
  const icon = useContext(CustomIconsContext)[name];
  if (!icon) return <MissingGlyph fit={fit} color={color} />;
  return (
    <svg
      width={size(fit)}
      height={size(fit)}
      viewBox={icon.viewBox}
      fill="none"
      stroke={color}
      strokeWidth={icon.strokeWidth ?? 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {icon.paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function MissingGlyph({ fit, color }: Omit<GlyphProps, 'name'>) {
  return (
    <svg width={size(fit)} height={size(fit)} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 3" />
    </svg>
  );
}

/**
 * Icon sets by prefix. A new library (Iconify, Phosphor, a brand set) is one entry here;
 * the project document only stores `"<set>:<name>"`.
 */
const ICON_SETS: Record<string, IconSet> = {
  lucide: LucideGlyph,
  custom: CustomGlyph,
};

/** Draw an icon reference: `lucide:users`, `custom:slide-cut`, or a bare legacy name. */
export function IconGlyph({ icon, fit = false, color = 'white' }: { icon: string; fit?: Fit; color?: string }) {
  const split = icon.indexOf(':');
  if (split < 0) return <LegacyIcon name={icon} fit={fit !== false} />;
  const Set = ICON_SETS[icon.slice(0, split)];
  const name = icon.slice(split + 1);
  return Set ? <Set name={name} fit={fit} color={color} /> : <MissingGlyph fit={fit} color={color} />;
}
