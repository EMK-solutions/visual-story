import type { SlotContent } from '@visual-flow/story-core';
import { IconGlyph } from './IconGlyph';

export function SlotFace({
  content,
  accent,
  tone = 'dark',
  layout = 'stack',
  value,
  marker,
}: {
  content: SlotContent;
  accent: string;
  tone?: 'dark' | 'light';
  layout?: 'stack' | 'row';
  /** The number a stat shows on this frame (tweened between stills). */
  value?: number;
  /** The marker before a list row: a bullet or its number. */
  marker?: string;
}) {
  const ink = tone === 'light' ? '#f8fafc' : '#0f172a';
  const muted = tone === 'light' ? '#e2e8f0' : '#334155';
  // A group draws only its frame (Stage); its title and parts are child elements.
  if (
    content.kind === 'plate' ||
    content.kind === 'group' ||
    content.kind === 'card' ||
    content.kind === 'list' ||
    content.kind === 'connector' ||
    content.kind === 'path'
  ) {
    return null;
  }
  if (content.kind === 'shape') {
    if (!content.label) return null;
    return (
      <span style={{ fontSize: 'inherit', fontWeight: 650, color: tone === 'light' ? '#0f172a' : '#f8fafc', textAlign: 'center' }}>
        {content.label}
      </span>
    );
  }
  if (content.kind === 'lane') {
    return (
      <div style={{ width: '100%', height: '100%', padding: 36, boxSizing: 'border-box' }}>
        <span style={{ fontSize: 40, fontWeight: 650, color: '#e2e8f0' }}>{content.title}</span>
      </div>
    );
  }
  if (content.kind === 'stat') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, width: '100%', padding: '0 44px', boxSizing: 'border-box' }}>
        <span style={{ fontSize: 112, fontWeight: 750, color: accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
          {formatStat(content, value ?? content.value)}
        </span>
        <span style={{ fontSize: 34, fontWeight: 600, color: muted }}>{content.label}</span>
      </div>
    );
  }
  // A chip sits on its tone colour: `tone` says whether that colour is light.
  const chipInk = tone === 'light' ? '#0f172a' : '#f8fafc';
  if (content.kind === 'chip') {
    return (
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 26, fontWeight: 700, color: chipInk, whiteSpace: 'nowrap' }}>
        {content.icon ? (
          <span style={{ width: 28, height: 28, display: 'grid', placeItems: 'center' }}>
            <IconGlyph icon={content.icon} fit color={chipInk} />
          </span>
        ) : null}
        {content.text}
      </span>
    );
  }
  if (content.kind === 'text' && content.style === 'title') {
    return (
      <span
        style={{
          width: '100%',
          fontSize: 'inherit',
          fontWeight: 700,
          color: ink,
          textAlign: 'left',
          lineHeight: 1.15,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {marker ? <span style={{ color: accent, marginRight: '0.45em' }}>{marker}</span> : null}
        {content.text}
      </span>
    );
  }
  if (content.kind === 'text' && content.style === 'body') {
    return <span style={{ width: '100%', fontSize: 30, lineHeight: 1.35, color: muted, textAlign: 'left' }}>{content.text}</span>;
  }
  if (content.kind === 'text') {
    return (
      <span style={{ fontSize: 'inherit', fontWeight: 650, color: ink, textAlign: 'center', lineHeight: 1.15 }}>
        {content.text}
      </span>
    );
  }
  if (content.kind === 'copy') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 28,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <span style={{ fontSize: 64, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 32, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (content.kind === 'icon') {
    return (
      <span
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          background: accent,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <IconGlyph icon={content.icon} fit />
      </span>
    );
  }
  if (content.kind === 'chapter') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 24,
          padding: 48,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <Badge accent={accent} icon={content.icon} size={120} />
        <span style={{ fontSize: 56, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 28, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (content.kind === 'detail') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 28,
          padding: 56,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <Badge accent={accent} icon={content.icon} size={96} />
        <span style={{ fontSize: 64, fontWeight: 700, color: ink }}>{content.title}</span>
        <span style={{ fontSize: 32, lineHeight: 1.35, color: muted }}>{content.body}</span>
      </div>
    );
  }
  if (layout === 'row') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 36, padding: '0 48px', width: '100%' }}>
        <Badge accent={accent} icon={content.icon} size={88} />
        <span style={{ fontSize: 42, fontWeight: 650, color: ink }}>{content.label}</span>
      </div>
    );
  }
  return (
    <>
      <Badge accent={accent} icon={content.icon} size={120} />
      <span style={{ fontSize: 48, fontWeight: 650, color: ink }}>{content.label}</span>
    </>
  );
}

/** A stat's number with its prefix, suffix, decimals and thousands separators. */
function formatStat(content: { prefix?: string; suffix?: string; decimals?: number }, value: number): string {
  const decimals = content.decimals ?? 0;
  const number = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${content.prefix ?? ''}${number}${content.suffix ?? ''}`;
}

function Badge({ accent, icon, size }: { accent: string; icon: string; size: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        background: accent,
        display: 'grid',
        placeItems: 'center',
        flex: '0 0 auto',
      }}
    >
      <IconGlyph icon={icon} />
    </span>
  );
}
