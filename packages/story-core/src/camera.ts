import { easeProgress } from './interpolate';
import type { Camera, Frame, TransitionEase, ViewBox } from './types';

export function fullFrameCamera(frame: Frame): Camera {
  return { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
}

export function cameraOrFrame(frame: Frame, camera: Camera | undefined): Camera {
  return camera ?? fullFrameCamera(frame);
}

/** The window moves with the transition curve. Size and position share that curve. */
export function interpolateCamera(from: Camera, to: Camera, t: number, ease: TransitionEase = 'settle'): Camera {
  const travel = easeProgress(ease, t);
  return {
    x: from.x + (to.x - from.x) * travel,
    y: from.y + (to.y - from.y) * travel,
    width: from.width + (to.width - from.width) * travel,
    height: from.height + (to.height - from.height) * travel,
  };
}

/** A camera and the part of the output that it fills. */
interface CameraInView {
  viewport: ViewBox;
  camera: Camera;
}

/** What a camera's height has beyond the shape of its viewport: about 0, a rounding. */
const heightOff = ({ viewport, camera }: CameraInView): number => camera.height - viewport.height * (camera.width / viewport.width);

/**
 * Viewport and camera while the viewport changes its size. The camera's place and width follow the curve as in
 * `interpolateCamera`; its height follows the shape of the viewport of this moment, so nothing is stretched.
 */
export function interpolateView(from: CameraInView, to: CameraInView, t: number, ease: TransitionEase = 'settle'): CameraInView {
  const viewport = interpolateCamera(from.viewport, to.viewport, t, ease);
  const camera = interpolateCamera(from.camera, to.camera, t, ease);
  const off = heightOff(from) + (heightOff(to) - heightOff(from)) * easeProgress(ease, t);
  return { viewport, camera: { ...camera, height: viewport.height * (camera.width / viewport.width) + off } };
}

/**
 * Map the camera window onto the design frame. The scale is uniform, from the window
 * width onto the frame width, so a zoom does not stretch what is inside the window.
 */
export function cameraView(camera: Camera, frame: Frame): { scale: number; transform: string } {
  const scale = camera.width === 0 ? 1 : frame.designWidth / camera.width;
  return {
    scale,
    transform: `translate(${-camera.x * scale}px, ${-camera.y * scale}px) scale(${scale})`,
  };
}
