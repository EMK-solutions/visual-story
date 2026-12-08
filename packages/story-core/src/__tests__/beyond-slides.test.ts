import { describe, expect, it } from 'vitest';
import { cameraOrFrame } from '../camera';
import { beyondSlidesStory } from '../fixtures/beyond-slides';
import document from '../fixtures/projects/beyond-slides.json';
import { storylineOutline } from '../outline';
import { blendSnapshots, stateAt } from '../timeline';
import { validateProject } from '../validate';

const project = beyondSlidesStory();
const outline = storylineOutline(project);

describe('Beyond slides demo', () => {
  it('is a valid project document as stored', () => {
    const result = validateProject(document);
    expect(result.ok ? [] : result.issues).toEqual([]);
  });

  it('tells four scenes with titles and stops on key snapshots only', () => {
    expect(outline.scenes.map((scene) => scene.title)).toEqual([
      'Slides cut',
      'Elements persist',
      'Zoom for depth',
      'Message → motion',
    ]);
    expect(outline.stops.map((stop) => stop.snapshotId)).toEqual([
      'deck',
      'idea-free',
      'flow-row',
      'cycle',
      'inside-chart',
      'cycle',
      'pipeline',
      'journey',
    ]);
    expect(outline.scenes[2]?.beats[0]).toMatchObject({ snapshotId: 'cycle', joined: true });
  });

  it('keeps the idea on screen in every key snapshot', () => {
    for (const stop of outline.stops) {
      const snapshot = project.story.snapshots.find((item) => item.id === stop.snapshotId);
      const idea = snapshot?.states.idea;
      const camera = cameraOrFrame(project.frame, snapshot?.camera);
      expect(idea?.opacity, stop.snapshotId).toBeGreaterThan(0.5);
      if (!idea) continue;
      const centerX = idea.x + idea.width / 2;
      const centerY = idea.y + idea.height / 2;
      const inside =
        centerX > camera.x && centerX < camera.x + camera.width && centerY > camera.y && centerY < camera.y + camera.height;
      expect(inside, stop.snapshotId).toBe(true);
    }
  });

  it('never cuts the idea: it is visible through every move after the first page', () => {
    const start = outline.stops[1]?.startSeconds ?? 0;
    for (let time = start; time <= outline.durationSeconds; time += 0.1) {
      const idea = stateAt(project, time).elements.find((element) => element.elementId === 'idea');
      expect(idea?.visible, `t=${time.toFixed(1)}`).toBe(true);
    }
  });

  it('keeps every camera at 16:9 and zooms at most 4x in one move', () => {
    const ratio = project.frame.designWidth / project.frame.designHeight;
    for (const snapshot of project.story.snapshots) {
      const camera = cameraOrFrame(project.frame, snapshot.camera);
      expect(camera.width / camera.height, snapshot.id).toBeCloseTo(ratio, 3);
    }
    for (const move of project.story.transitions) {
      const from = blendSnapshots(project, move.fromSnapshotId, move.toSnapshotId, 0).camera;
      const to = blendSnapshots(project, move.fromSnapshotId, move.toSnapshotId, 1).camera;
      const zoom = Math.max(from.width / to.width, to.width / from.width);
      expect(zoom, move.id).toBeLessThanOrEqual(4);
    }
  });
});
