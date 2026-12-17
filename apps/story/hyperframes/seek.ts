/**
 * Seekable Hyperframes composition for fourCardsStory().
 *
 * Build the seek script, then render locally (no Lambda, no Remotion):
 *
 *   pnpm --filter @visual-flow/story render
 *
 * That writes apps/story/hyperframes/output/four-cards.mp4 at 1920×1080.
 * The page calls stateAt on each seek and paints with placeElement.
 * `scale` moves the resting HTML. `reflow` sets the box so the HTML lays out
 * at that size. It does not run its own clock, and it does not scale a captured image.
 *
 * Requirements: Node.js >= 22.19, FFmpeg, and Chrome (Hyperframes can download Chrome).
 * If render fails, this page is still the composition Hyperframes seeks.
 */
import {
  FOUR_CARDS_DURATION_SECONDS,
  fourCardsStory,
  OVERVIEW_SNAPSHOT_ID,
  cameraView,
  placeElement,
  speechAt,
  stateAt,
} from '@visual-flow/story-core';

const COMPOSITION_ID = 'four-cards';
const ACCENTS: Record<string, string> = {
  'card-1': '#2563eb',
  'card-2': '#059669',
  'card-3': '#d97706',
  'card-4': '#7c3aed',
};

interface SeekTimeline {
  play: () => void;
  pause: () => void;
  paused: (value?: boolean) => boolean;
  seek: (timeSeconds?: number) => SeekTimeline;
  time: () => number;
  duration: () => number;
}

declare global {
  interface Window {
    __timelines?: Record<string, SeekTimeline>;
  }
}

const project = fourCardsStory();
const root = document.querySelector<HTMLElement>('[data-composition-id="four-cards"]');
const caption = document.querySelector<HTMLElement>('#caption');

if (root) {
  root.dataset.duration = String(FOUR_CARDS_DURATION_SECONDS);
  mountCards(root);
}

let playhead = 0;
let paused = true;

function apply(timeSeconds: number): void {
  playhead = timeSeconds;
  const frame = stateAt(project, timeSeconds);
  const world = document.getElementById('camera-world');
  if (world) {
    const view = cameraView(frame.camera, project.frame);
    world.style.transform = view.transform;
    world.style.transformOrigin = '0 0';
  }
  const resting = project.story.snapshots.find((snapshot) => snapshot.id === OVERVIEW_SNAPSHOT_ID);
  for (const box of frame.elements) {
    const node = document.getElementById(box.elementId);
    const rest = resting?.states[box.elementId];
    const element = project.story.elements.find((item) => item.id === box.elementId);
    if (!node || !rest) continue;
    const placed = placeElement(box, rest, element?.fit);
    node.style.left = `${placed.left}px`;
    node.style.top = `${placed.top}px`;
    node.style.width = `${placed.width}px`;
    node.style.height = `${placed.height}px`;
    node.style.transform = placed.transform;
    node.style.opacity = box.visible ? String(placed.opacity) : '0';
    node.style.zIndex = String(Math.round(box.width));
  }
  if (caption) caption.textContent = speechAt(project, timeSeconds)?.text ?? '';
}

const timeline: SeekTimeline = {
  play() {
    paused = false;
  },
  pause() {
    paused = true;
  },
  paused(value) {
    if (typeof value === 'boolean') paused = value;
    return paused;
  },
  seek(timeSeconds) {
    apply(typeof timeSeconds === 'number' ? timeSeconds : playhead);
    return timeline;
  },
  time() {
    return playhead;
  },
  duration() {
    return FOUR_CARDS_DURATION_SECONDS;
  },
};

window.__timelines = window.__timelines ?? {};
window.__timelines[COMPOSITION_ID] = timeline;
window.addEventListener('hf-seek', (event) => {
  const detail = (event as CustomEvent<{ time?: number }>).detail;
  if (typeof detail?.time === 'number') apply(detail.time);
});
apply(0);

function mountCards(host: HTMLElement): void {
  const world = document.createElement('div');
  world.id = 'camera-world';
  world.style.position = 'absolute';
  world.style.inset = '0';
  world.style.transformOrigin = '0 0';
  host.append(world);
  const resting = project.story.snapshots.find((snapshot) => snapshot.id === OVERVIEW_SNAPSHOT_ID);
  for (const element of project.story.elements) {
    const rest = resting?.states[element.id];
    if (!rest) continue;
    const card = document.createElement('article');
    card.id = element.id;
    card.style.position = 'absolute';
    card.style.left = `${rest.x}px`;
    card.style.top = `${rest.y}px`;
    card.style.width = `${rest.width}px`;
    card.style.height = `${rest.height}px`;
    card.style.transformOrigin = 'center center';
    card.style.zIndex = '1';
    card.style.background = '#f8fafc';
    card.style.borderRadius = '28px';
    card.style.boxShadow = '0 18px 50px rgba(0, 0, 0, 0.28)';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'center';
    card.style.justifyContent = 'center';
    card.style.gap = '28px';

    const badge = document.createElement('div');
    badge.style.width = '120px';
    badge.style.height = '120px';
    badge.style.borderRadius = '999px';
    badge.style.background = ACCENTS[element.id] ?? '#334155';
    badge.style.display = 'grid';
    badge.style.placeItems = 'center';
    const face = element.content;
    // Video export is not in the MVP; shapes are not painted here.
    if (face.kind === 'connector' || face.kind === 'path' || face.kind === 'lane' || face.kind === 'shape' || face.kind === 'group' || face.kind === 'card' || face.kind === 'list') continue;
    if (face.kind === 'stat' || face.kind === 'chip' || face.kind === 'drawing') continue;
    if (face.kind === 'map' || face.kind === 'map-region' || face.kind === 'marker' || face.kind === 'legend') continue;
    if (face.kind === 'plate' || face.kind === 'text' || face.kind === 'copy') {
      if (face.kind === 'text') {
        const label = document.createElement('div');
        label.textContent = face.text;
        card.append(label);
      }
      if (face.kind === 'copy') {
        const label = document.createElement('div');
        label.textContent = face.title;
        card.append(label);
      }
      world.append(card);
      continue;
    }
    badge.append(iconSvg(face.icon));

    card.append(badge);
    if (face.kind === 'icon-label' || face.kind === 'detail') {
      const label = document.createElement('div');
      label.textContent = face.kind === 'icon-label' ? face.label : face.title;
      label.style.fontSize = '48px';
      label.style.fontWeight = '650';
      label.style.color = '#0f172a';
      card.append(label);
    }
    if (face.kind === 'detail') {
      const body = document.createElement('div');
      body.textContent = face.body;
      body.style.fontSize = '32px';
      body.style.color = '#334155';
      card.append(body);
    }
    world.append(card);
  }
}

function iconSvg(name: string): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '72');
  svg.setAttribute('height', '72');
  svg.setAttribute('viewBox', '0 0 72 72');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'white');
  svg.setAttribute('stroke-width', '3');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  if (name === 'sun') {
    circle.setAttribute('cx', '36');
    circle.setAttribute('cy', '36');
    circle.setAttribute('r', '12');
    path.setAttribute('d', 'M36 10v8M36 54v8M10 36h8M54 36h8M17 17l6 6M49 49l6 6M17 55l6-6M49 23l6-6');
    svg.append(circle, path);
    return svg;
  }
  if (name === 'leaf') {
    path.setAttribute('d', 'M16 48c16-2 28-16 32-32-16 2-30 14-32 32z');
    svg.append(path);
    return svg;
  }
  if (name === 'bolt') {
    path.setAttribute('d', 'M40 8L18 40h16l-4 24 24-34H36l4-22z');
    svg.append(path);
    return svg;
  }
  path.setAttribute('d', 'M12 32L36 14l24 18v24H44V42H28v14H12V32z');
  svg.append(path);
  return svg;
}
