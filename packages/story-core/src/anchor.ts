import type { Camera, ElementState } from './types';

/**
 * An element anchored to the view (`Element.anchor: "view"`) stands still on screen while the camera moves
 * (F4 of FA P5). During a move it blends its two ends as shares of their cameras' windows, where it is seen,
 * and the blend is placed through the camera of that moment. The timeline does this, so every ease, path and
 * timing window keeps it still, and every reader of `stateAt` and `blendSnapshots` sees the same.
 */

/** The two cameras of a move, and the camera of this moment of it. */
export interface MoveCameras {
  from: Camera;
  to: Camera;
  now: Camera;
}

/** A state as shares of a camera's window: where it is seen. Fields other than the box are kept. */
export function toView(state: ElementState, camera: Camera): ElementState {
  return {
    ...state,
    x: (state.x - camera.x) / camera.width,
    y: (state.y - camera.y) / camera.height,
    width: state.width / camera.width,
    height: state.height / camera.height,
  };
}

/** The inverse: shares of a window back to world units. */
export function fromView(state: ElementState, camera: Camera): ElementState {
  return {
    ...state,
    x: camera.x + state.x * camera.width,
    y: camera.y + state.y * camera.height,
    width: state.width * camera.width,
    height: state.height * camera.height,
  };
}
