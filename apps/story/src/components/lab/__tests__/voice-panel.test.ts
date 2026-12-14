import type { StoryLine } from '@visual-flow/story-core';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useSavedVoice } from '../use-saved-voice';
import { VoicePanel } from '../VoicePanel';

/** The panel with the hook that the lab gives it. */
function Panel(props: Omit<ComponentProps<typeof VoicePanel>, 'saved'>) {
  return createElement(VoicePanel, { ...props, saved: useSavedVoice(props.name, props.open) });
}

const panel = (name: string | null, lines: StoryLine[] | null): string =>
  renderToStaticMarkup(createElement(Panel, { name, lines, open: true, onOpenChange: () => undefined }));

const line = (id: string, text: string): StoryLine => ({ beatId: id, text });

describe('VoicePanel', () => {
  it('says in its title line that the story changed, and the words when it did not', () => {
    const record = { service: 's', lines: ['Alpha.'], transcript: { words: [{ text: 'Alpha', startSeconds: 0, endSeconds: 1 }], durationSeconds: 2 } };
    const withRecord = (lines: StoryLine[] | null): string => {
      const Recorded = () => createElement(VoicePanel, { name: 'story', lines, open: true, onOpenChange: () => undefined, saved: { ...useSavedVoice('story', false), hasSound: true, record } });
      return renderToStaticMarkup(createElement(Recorded));
    };
    expect(withRecord([line('a', 'Beta.')])).toContain('story changed');
    expect(withRecord([line('a', 'Alpha')])).toContain('1 word · 0:02');
    expect(withRecord(null)).not.toContain('story changed');
  });

  it('asks to save the story first, and offers no Record button', () => {
    const html = panel(null, [line('a', 'One.')]);
    expect(html).toContain('Save the story first');
    expect(html).not.toContain('>Record<');
  });

  it('asks to fix the script when the story does not compile', () => {
    const html = panel('story', null);
    expect(html).toContain('Fix the script first.');
    expect(html).not.toContain('>Record<');
  });

  it('shows the lines and Record when ready', () => {
    const html = panel('story', [line('a', 'First line.'), line('b', 'Second line.')]);
    expect(html).toContain('First line.');
    expect(html).toContain('>Record<');
  });

  it('leaves out empty lines and numbers the rest without gaps', () => {
    const html = panel('story', [line('a', 'Alpha.'), line('b', ''), line('c', '  '), line('d', 'Delta.')]);
    expect(html).toMatch(/>1<\/span><span>Alpha\.</);
    expect(html).toMatch(/>2<\/span><span>Delta\.</);
    expect(html).not.toContain('>3<');
  });

  describe('with a saved voice', () => {
    const record = { service: 's', lines: ['Alpha.'], transcript: { words: [{ text: 'Alpha', startSeconds: 0, endSeconds: 1 }], durationSeconds: 2 } };
    const withVoice = (origin: { source?: 'generated'; voice?: string }, saved: { record: typeof record | null } = { record }): string => {
      const Saved = () =>
        createElement(VoicePanel, {
          name: 'story',
          lines: [line('a', 'Alpha.')],
          open: true,
          onOpenChange: () => undefined,
          saved: { ...useSavedVoice('story', false), hasSound: true, sound: { url: 'blob:x' }, origin, ...saved },
        });
      return renderToStaticMarkup(createElement(Saved));
    };

    it('speaks of a generated voice, not of a recording', () => {
      const html = withVoice({ source: 'generated', voice: 'Sulafat' });
      expect(html).toContain('Generated voice: Sulafat');
      expect(html).toContain('Record my voice');
      expect(html).not.toContain('Record again');
    });

    it('says "voice" in the privacy line of a generated voice that is not transcribed', () => {
      const html = withVoice({ source: 'generated', voice: 'Sulafat' }, { record: null });
      expect(html).toContain('Sends the voice to Google.');
      expect(html).not.toContain('Sends the recording');
    });

    it('keeps the words for an own recording', () => {
      const html = withVoice({});
      expect(html).toContain('Record again');
      expect(html).not.toContain('Generated voice');
      expect(withVoice({}, { record: null })).toContain('Sends the recording to Google.');
    });
  });
});
