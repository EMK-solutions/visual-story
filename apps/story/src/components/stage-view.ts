import { cameraView, frameOfViewport, resolveWorldStates, viewFrame, viewOf, zoomWidth, type Camera, type ElementState, type Frame, type FrameState, type Project, type Snapshot, type ViewBox } from '@visual-flow/story-core';
import { frameRest } from './map-view';

/** Where things are on the stage: the part of the output that the animation has, and the boxes of the stills. */

/** A box in pixels of the output. */
export const boxStyle = ({ x, y, width, height }: ViewBox) => ({ left: x, top: y, width, height });

/**
 * What the camera shows at a moment. `shown`: the viewport as the frame that the camera fills. `zoomWidth`: the width of
 * the camera where it says how close it is, so that a narrower viewport is no zoom.
 */
export function stageView({ frame }: Project, { viewport, camera }: Pick<FrameState, 'viewport' | 'camera'>): { shown: Frame; view: ReturnType<typeof cameraView>; zoomWidth: number } {
  const shown = frameOfViewport(viewport, frame);
  return { shown, view: cameraView(camera, shown), zoomWidth: zoomWidth({ viewport, camera }, frame) };
}

/** A box that covers the frame, whatever the camera does, so its content is in pixels of the frame. */
export const overFrame = ({ designWidth, designHeight }: Frame, { x, y, width }: Camera) =>
  ({ left: 0, top: 0, width: designWidth, height: designHeight, transform: `translate(${x}px, ${y}px) scale(${width / designWidth})`, transformOrigin: '0 0' }) as const;

/** World boxes per snapshot; a nested child's stored state is relative to its parent. */
const worldCache = new WeakMap<object, Record<string, ElementState>>();

export function worldStatesOf(project: Project, snapshot: Snapshot): Record<string, ElementState> {
  const cached = worldCache.get(snapshot);
  if (cached) return cached;
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  worldCache.set(snapshot, world);
  return world;
}

/** The box in which the face of each element is laid out: that of the first still that shows it. */
export function restingBoxes(project: Project): Record<string, ElementState> {
  const result: Record<string, ElementState> = {};
  const hasMap = project.story.elements.some(({ content }) => content.kind === 'map');
  for (const element of project.story.elements) {
    let sized: ElementState | undefined;
    for (const snapshot of project.story.snapshots) {
      const state = worldStatesOf(project, snapshot)[element.id];
      if (!state || state.width <= 0 || state.height <= 0) continue;
      if (!sized) sized = state;
      if (state.opacity > 0.001) {
        result[element.id] = hasMap ? frameRest(element, state, viewOf(project, snapshot).camera, viewFrame(project, snapshot)) : state;
        break;
      }
    }
    if (!result[element.id] && sized) result[element.id] = sized;
  }
  return result;
}
