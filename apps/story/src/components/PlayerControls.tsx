import type { OutlineBeat, StorylineOutline } from '@visual-flow/story-core';
import type { TimeRange } from './scene-range';
import { StorylineStrip, type StripFrames } from './StorylineStrip';
import { TimeSlider } from './TimeSlider';
import { ViewerControls, type ViewerControlsProps } from './ViewerControls';

export interface PlayerControlsProps extends ViewerControlsProps {
  outline: StorylineOutline;
  /** The part of the story the strip and the slider cover; absent: all of it. */
  range?: TimeRange;
  /** The author's names of the frames; absent: key snapshots by number. */
  frames?: StripFrames;
  onJump: (beat: OutlineBeat) => void;
  onSeek: (seconds: number) => void;
  /** The slider was let go. */
  onSettle?: () => void;
}

/** The controls under a picture that plays: the storyline strip, the time slider and the row of buttons and switches (`children`). */
export function PlayerControls({ outline, range, frames, onJump, onSeek, onSettle, ...controls }: PlayerControlsProps) {
  const { timeSeconds, durationSeconds, isWaiting } = controls;
  return (
    <>
      <StorylineStrip outline={outline} range={range} frames={frames} timeSeconds={timeSeconds} onJump={onJump} onSeek={onSeek}>
        <TimeSlider timeSeconds={timeSeconds} durationSeconds={durationSeconds} range={range} isDisabled={isWaiting} onSeek={onSeek} onSettle={onSettle} />
      </StorylineStrip>
      <ViewerControls {...controls} />
    </>
  );
}
