import type { SlotContent } from '@visual-flow/story-core';
import { CardIcon } from './icons';

export function SlotFace({
  content,
  accent,
  tone = 'dark',
  layout = 'stack',
}: {
  content: SlotContent;
  accent: string;
  tone?: 'dark' | 'light';
  layout?: 'stack' | 'row';
}) {
  const ink = tone === 'light' ? '#f8fafc' : '#0f172a';
  const muted = tone === 'light' ? '#e2e8f0' : '#334155';
  if (content.kind === 'plate' || content.kind === 'connector' || content.kind === 'path') return null;
  if (content.kind === 'lane') {
    return (
      <div style={{ width: '100%', height: '100%', padding: 36, boxSizing: 'border-box' }}>
        <span style={{ fontSize: 40, fontWeight: 650, color: '#e2e8f0' }}>{content.title}</span>
      </div>
    );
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
        <CardIcon name={content.icon} fit />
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
      <CardIcon name={icon} />
    </span>
  );
}
