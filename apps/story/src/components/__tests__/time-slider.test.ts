// @vitest-environment jsdom
import { storylineOutline } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorylineStrip } from '../StorylineStrip';
import { TimeSlider } from '../TimeSlider';
import { voiceDemo } from '../voice-demos';

const outline = storylineOutline(voiceDemo('voice-clean-read'));

afterEach(cleanup);

const showStripWithSlider = (onSeek = vi.fn()) =>
  render(
    createElement(
      StorylineStrip,
      { outline, timeSeconds: 1, onJump: vi.fn() },
      createElement(TimeSlider, { timeSeconds: 1, durationSeconds: outline.durationSeconds, isDisabled: false, onSeek }),
    ),
  );

describe('the time slider under the storyline', () => {
  it('sits inside the strip, between its marks and the line that names the key snapshot', () => {
    showStripWithSlider();
    const strip = screen.getByTestId('storyline');
    const slider = screen.getByRole('slider', { name: 'Time' });
    const current = screen.getByTestId('storyline-current');
    expect(strip.contains(slider)).toBe(true);
    expect(slider.compareDocumentPosition(current) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('runs over the whole story and seeks where it is dragged', () => {
    const onSeek = vi.fn();
    showStripWithSlider(onSeek);
    const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Time' });
    expect(Number(slider.max)).toBeCloseTo(outline.durationSeconds, 6);
    fireEvent.change(slider, { target: { value: '2.5' } });
    expect(onSeek).toHaveBeenCalledWith(2.5);
  });

  it('covers a part of the story, and says when it is let go', () => {
    const [onSeek, onSettle] = [vi.fn(), vi.fn()];
    render(createElement(TimeSlider, { timeSeconds: 3, durationSeconds: 10, range: { startSeconds: 2, endSeconds: 6 }, isDisabled: false, onSeek, onSettle }));
    const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Time' });
    expect([slider.min, slider.max]).toEqual(['2', '6']);
    fireEvent.change(slider, { target: { value: '4' } });
    expect(onSettle).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider);
    expect(onSettle).toHaveBeenCalledTimes(1);
  });

  it('leaves the strip alone when there is no slider', () => {
    render(createElement(StorylineStrip, { outline, timeSeconds: 0, onJump: vi.fn() }));
    expect(screen.queryByRole('slider')).toBeNull();
  });
});
