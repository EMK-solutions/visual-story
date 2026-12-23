import type { Camera, ElementState } from './types';

/**
 * An element anchored to the view (`Element.anchor: "view"`) stands still on screen while the camera moves
 * (F4 of FA P5). During a move it blends its two ends as shares of their cameras' windows, where it is seen,
 * and the blend is placed through the camera of that moment. The timeline does this, so every ease, path and
 * timing window keeps it still, and every reader of `stateAt` and `blendSnapshots` sees the same.
 */

/** The size of a viewport, in output pixels. */
export interface ViewSize {
  width: number;
  height: number;
}

/** The two cameras of a move, and the camera of this moment of it. */
export interface MoveCameras {
  from: Camera;
  to: Camera;
  now: Camera;
  /** The viewports they fill, when the move changes their size: an anchored element then blends in viewport pixels, so it keeps its height. */
  sizes?: { from: ViewSize; to: ViewSize; now: ViewSize };
}

/** A state with `across` applied to its x and width, and `down` to its y and height. */
const resized = (state: ElementState, across: (length: number) => number, down: (length: number) => number): ElementState => ({
  ...state,
  x: across(state.x),
  y: down(state.y),
  width: across(state.width),
  height: down(state.height),
});

/** A state as seen in a camera's window: in shares of it, or in pixels of the viewport it fills with `size`. Fields other than the box are kept. */
export function toView(state: ElementState, camera: Camera, size?: ViewSize): ElementState {
  if (size) return resized(toView(state, camera), (share) => share * size.width, (share) => share * size.height);
  return {
    ...state,
    x: (state.x - camera.x) / camera.width,
    y: (state.y - camera.y) / camera.height,
    width: state.width / camera.width,
    height: state.height / camera.height,
  };
}

/** The inverse: shares of a window, or pixels of a viewport with `size`, back to world units. */
export function fromView(state: ElementState, camera: Camera, size?: ViewSize): ElementState {
  if (size) return fromView(resized(state, (pixels) => pixels / size.width, (pixels) => pixels / size.height), camera);
  return {
    ...state,
    x: camera.x + state.x * camera.width,
    y: camera.y + state.y * camera.height,
    width: state.width * camera.width,
    height: state.height * camera.height,
  };
}
