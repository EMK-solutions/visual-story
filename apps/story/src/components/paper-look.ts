import type { CSSProperties } from 'react';
import type { ElementLook, Project, ToneRole } from '@visual-flow/story-core';
import { toneColor } from './theme';

/** Shadows of `look.shadow`. */
const SHADOWS: Record<NonNullable<ElementLook['shadow']>, string> = {
  none: 'none',
  soft: '0 4px 12px rgba(0, 0, 0, 0.16), 0 18px 40px rgba(0, 0, 0, 0.22)',
  strong: '0 6px 16px rgba(0, 0, 0, 0.3), 0 32px 80px rgba(0, 0, 0, 0.45)',
};

/**
 * What an element's own look changes on its paper (corners, shadow, edge, colour), over what its
 * kind and surface give. Only the fields the look sets; an empty object when it sets none.
 */
export function paperLook(project: Project, look: ElementLook | undefined, color: string): CSSProperties {
  if (!look) return {};
  const tint = (tone: ToneRole | undefined): string => (tone ? toneColor(project, tone) : color);
  const style: CSSProperties = {};
  if (look.corners !== undefined) style.borderRadius = look.corners;
  if (look.shadow) style.boxShadow = SHADOWS[look.shadow];
  if (look.border) {
    style.border = look.border.width > 0 ? `${look.border.width}px solid ${tint(look.border.tone)}` : 'none';
    style.boxSizing = 'border-box';
  }
  if (look.fill) {
    const share = Math.round((look.fill.strength ?? 1) * 100);
    style.background = `color-mix(in srgb, ${tint(look.fill.tone)} ${share}%, transparent)`;
  }
  return style;
}
