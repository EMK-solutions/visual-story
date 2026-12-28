'use client';

import { createElement, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PALETTE,
  type ElementLook,
  FIRST_LINE_MARGIN,
  STOP_TEXT_MARGIN,
  blendSnapshots,
  blendedMenuOpacity,
  choiceForTrigger,
  menuOpacity,
  nestingDepths,
  placeElement,
  restInShapeOf,
  snapshotsAt,
  iconShapeOf,
  drawnAlignOf,
  shareUnderIcon,
  textFont,
  towardsDot,
  underIcon,
  fontOf,
  fontStack,
  outputLayers,
  speakerAt,
  speakerBetween,
  stateAt,
  mapColors,
  mixColors,
  regionInk,
  regionPaint,
  seenFrame,
  splitRegionRef,
  stageBackground,
  stageLook,
  DESCENDERS,
  type Element,
  pictureHalf,
  type ElementState,
  type Project,
  type RegionInk,
  type StoryMenu,
  type TextAlign,
  type TransitionEase,
  wordsReachOut,
} from '@visual-flow/story-core';
import { DrawingFace } from './DrawingFace';
import { CustomIconsProvider } from './IconGlyph';
import { handColor, handStat, isSurfaceless, labelColorAt, onPaper } from './label-color';
import { LabelGhost } from './LabelGhost';
import { LegendFace } from './LegendFace';
import { MapFace } from './MapFace';
import { mapLayer } from './map-layer';
import { edgeFades, exactlyPlaced, flagNow, goesClose, halfMask, labelsFitNow, opensAlone, plateNow } from './map-view';
import { markerInk } from './marker-ink';
import { MarkerFace } from './MarkerFace';
import { PhotoTimeProvider } from './PhotoFill';
import { readyPhoto } from './photos';
import { MapRegionFace, type ShownFlag } from './MapRegionFace';
import { SlotFace, type Plate } from './SlotFace';
import { SpeakerPlaceholder } from './SpeakerPlaceholder';
import { colorAt, inLook, paperLookAt, type KindPaper } from './paper-look';
import { canvasWidth, isWidescreen, stageVars } from './stage-shape';
import { boxStyle, overFrame, restingBoxes, stageView, worldStatesOf } from './stage-view';
import { Strokes } from './Strokes';
import { TiltedMapFace } from './tilt/TiltedMapFace';
import { TiltedMapRegionFace } from './tilt/TiltedMapRegionFace';
import { boxColors, isLightColor, stageInk, toneColor, wordColor } from './theme';
import { outlineDetail, useMapOutlines } from './use-map-outlines';
import { VIEW_LAYER, viewLayerIds } from './view-layer';
import { INSIDE_STEP, insideDepths } from './inside-layer';

interface StageProps {
  project: Project;
  timeSeconds: number;
  /** Show typed texts whole: a still at rest (a storyboard frame, a paused stop), not the playhead. */
  wholeText?: boolean;
  menu?: StoryMenu;
  menuChoiceId?: string;
  /** When set with `menuBlend`, panel opacity eases from this choice to `menuChoiceId`. */
  menuBlendFromChoiceId?: string;
  /** 0 is the previous choice, 1 is `menuChoiceId`. */
  menuBlend?: number;
  menuEase?: TransitionEase;
  /** When set, draw this move instead of the playhead. Progress 0 is `fromSnapshotId`. */
  pose?: {
    fromSnapshotId: string;
    toSnapshotId: string;
    progress: number;
    motion?: 'direct' | 'return';
  };
  onSelect?: (elementId: string) => void;
}

/** The picture at a time. A story with a map waits for its outlines: the picture is never shown without its map. */
/**
 * Kinds whose face has an icon or words at a fixed shape: a box of a new shape lays the face out anew
 * at that shape and scales it evenly, so a card that grows from tall to square does not stretch its icon.
 */
const EVEN_SCALE_KINDS: ReadonlySet<string> = new Set(['icon', 'icon-label', 'detail', 'chapter', 'stat', 'chip', 'card']);

export function keepsItsShape(kind: string): boolean {
  return EVEN_SCALE_KINDS.has(kind);
}

export function Stage(props: StageProps) {
  const { status, retry } = useMapOutlines(props.project);
  return status === 'ready' ? <StageView {...props} /> : <WaitingStage project={props.project} hasFailed={status === 'failed'} onRetry={retry} />;
}

/** The story's shape and font; without a background in the theme, the stylesheet's dark stage shows. */
const stageStyle = ({ frame, theme }: Project) => ({ ...stageVars(frame), fontFamily: fontStack(fontOf(theme)), ...(theme?.background ? { background: theme.background } : {}) });

function WaitingStage({ project, hasFailed, onRetry }: { project: Project; hasFailed: boolean; onRetry: () => void }) {
  const ink = stageInk(project);
  return (
    <div className="stage-frame" data-testid="stage" style={stageStyle(project)}>
      <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: ink.muted, fontSize: 16 }}>
        <span>{hasFailed ? 'The map could not be loaded.' : 'Loading the map…'}</span>
        {hasFailed ? (
          <button type="button" onClick={onRetry} style={{ padding: '6px 12px', borderRadius: 6, background: ink.strong, color: stageBackground(project), fontSize: 14, cursor: 'pointer' }}>
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

function StageView({
  project,
  timeSeconds,
  menu,
  menuChoiceId,
  menuBlendFromChoiceId,
  menuBlend,
  menuEase,
  pose,
  onSelect,
  wholeText = false,
}: StageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const flat = pose
    ? blendSnapshots(project, pose.fromSnapshotId, pose.toSnapshotId, pose.progress, pose.motion)
    : stateAt(project, timeSeconds);
  // What lies on a tilted map stands at its place there. The map itself is projected from its flat box.
  const frame = seenFrame(project, flat);
  const drawn = { elements: frame.elements, stills: pose ? [pose.fromSnapshotId, pose.toSnapshotId].flatMap((id) => project.story.snapshots.filter((still) => still.id === id)) : snapshotsAt(project, timeSeconds) };
  const resting = restingBoxes(project);
  const boxes = Object.fromEntries(frame.elements.map((item) => [item.elementId, item]));
  const flatBoxes = flat === frame ? boxes : Object.fromEntries(flat.elements.map((item) => [item.elementId, item]));
  const ends = drawn.stills.map((still) => ({ snapshot: still, states: still.states, world: worldStatesOf(project, still) }));
  const isCloseStory = goesClose(project, project.story.snapshots.map((snapshot) => ({ snapshot, world: worldStatesOf(project, snapshot) })));
  const depths = nestingDepths(project.story.elements);
  const viewLayer = viewLayerIds(project.story.elements);
  const inside = insideDepths(project.story.elements, boxes);
  const { shown, view, zoomWidth } = stageView(project, flat);
  const colors = mapColors(project);
  /** The cut of a map at the middle of the view, when it stands in one half. */
  const cutOf = (map: ElementState): { cut?: string } => {
    const mask = halfMask(map, frame.camera, map.half);
    return mask ? { cut: mask.maskImage } : {};
  };
  // Words that don't lie on paper lie on the stage.
  const stageTone = stageLook(project) === 'light' ? 'dark' : 'light';

  const flagOf = (element: Element): ShownFlag | undefined => {
    const shown = flagNow(project, ends, element, { box: flatBoxes[element.id], camera: frame.camera });
    return shown && { ...shown, edge: stageInk(project).strong };
  };
  /** The plate behind the labels of a region, which a flag or a photo would make hard to read. */
  const plateOf = (region: Element): Plate | undefined => {
    const hasPhoto = region.content.kind === 'map-region' && region.content.photo !== undefined && readyPhoto(regionPaint(project, region.id)) !== undefined;
    const strength = plateNow(project, ends, region.id, flatBoxes[region.id], hasPhoto ? (boxes[region.id]?.highlight ?? 0) : (flagOf(region)?.opacity ?? 0));
    return strength > 0 ? { color: stageBackground(project), strength } : undefined;
  };

  const layers = outputLayers(project);
  // Only these stories: a 16:9 story without a speaker keeps the whole pixels it was always drawn with, and drawings that stretch with their box and end at its edge.
  const isFilled = layers.includes('speaker') || !isWidescreen(project.frame);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => {
      const width = canvasWidth(element, isFilled);
      if (width > 0) setScale(width / project.frame.designWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [project.frame.designWidth, isFilled]);

  const animation = (
        <div key="animation" className="stage-viewport" data-testid="viewport" style={boxStyle(flat.viewport)}>
        <div data-testid="camera" style={{ position: 'absolute', inset: 0, transform: view.transform, transformOrigin: '0 0' }}>
        <Strokes project={project} state={frame} frame={shown} />
        {project.story.elements.map((element, index) => {
          const box = (element.content.kind === 'map-region' ? flatBoxes : boxes)[element.id];
          const rest = resting[element.id];
          if (!box || !rest) return null;
          const kind = element.content.kind;
          if (kind === 'connector' || kind === 'path') return null;
          const onMap = kind === 'map' || kind === 'map-region' || kind === 'marker';
          const bare = onMap || kind === 'legend' || kind === 'icon' || kind === 'text' || kind === 'copy' || kind === 'drawing' || isSurfaceless(element);
          // TT P5: in the look the still picks, mixed with the look it leaves during a move.
          const color = colorAt(project, element, box, index);
          const shape = shapeLook(element, color);
          const lane = kind === 'lane';
          // A group without paper (a panel with `paper: none`) draws no box: only its children show.
          const group = kind === 'group' && !isSurfaceless(element);
          const chip = kind === 'chip';
          const parent = element.parentId ? project.story.elements.find((item) => item.id === element.parentId) : undefined;
          const isRegionLabel = parent?.content.kind === 'map-region';
          // The labels of markers are children of the map itself.
          const isMapLabel = isRegionLabel || (kind === 'text' && parent?.content.kind === 'map');
          // A card that is a row of a list sits flat on the list's paper.
          const listRow = parent?.content.kind === 'list';
          const onList = listRow && parent !== undefined && !isSurfaceless(parent);
          const radius = shape ? shape.radius : bare ? 0 : chip ? 999 : group ? 36 : onList ? 20 : 28;
          const edge = group ? { width: 3, color: boxColors(color).edge } : !bare && !shape && !lane && !chip && !onList && element.look?.surface === 'outline' ? { width: 4, color } : null;
          const kindPaper: KindPaper = {
            edge,
            corners: typeof radius === 'number' ? radius : null,
            background: shape ? shape.background : group ? boxColors(color).background : bare ? 'transparent' : onList ? LIST_ROW_PAPER : solidPaper(element.look?.surface),
          };
          // A point under a label without paper is drawn as a caption: at the left, after its bullet. One that has left its list is a text like any other.
          const hasLeft = drawn.stills.some(({ states }) => states[element.id]?.detached === true);
          const bareList = parent && isSurfaceless(parent) && !hasLeft && listMarker(project, parent, element) !== undefined ? parent : undefined;
          const content = bareList && element.content.kind === 'text' ? { ...element.content, style: 'caption' as const } : element.content;
          // A map with the stage behind it, and a region in its place there.
          const isLightMap = isCloseStory && kind === 'map' && !element.parentId;
          const onLightMap = isCloseStory && kind === 'map-region' && parent?.content.kind === 'map' && !parent.parentId && !hasLeft ? boxes[parent.id] : undefined;
          /** The half of the view in which its map stands. What is on the map ends with it at the middle. */
          const half = !onMap && !isMapLabel ? 0 : boxes[(isRegionLabel ? parent?.parentId : element.parentId) ?? '']?.half ?? 0;
          const isTiltedMap = isLightMap && (box.tilt ?? 0) > 0;
          const isOnTiltedMap = (onLightMap?.tilt ?? 0) > 0;
          const flag = flagOf(element);
          // On its way off a tilted map or back: its own tilt says how far it still lies down.
          const isLeavingTilted = kind === 'map-region' && hasLeft && (box.tilt ?? 0) > 0;
          const textStyle = content.kind === 'text' ? content.style : undefined;
          // Also as the heading of a zoom into its stop, so its words do not hop when the move starts.
          const side = towardsDot(project.story.elements, element);
          // The same for a label under an icon, and the caption under it.
          const under = underIcon(project.story.elements, element, boxes);
          const textAlign = textStyle ? drawnAlignOf(project.story.elements, element, boxes) : undefined;
          // While its icon goes from over it to beside it, its words go from the middle to the left.
          const middle = textStyle === 'title' || textStyle === 'caption' ? shareUnderIcon(project.story.elements, element, boxes) : undefined;
          const slide = middle !== undefined && middle > 0 && middle < 1 ? middle : undefined;
          const choice = menu ? choiceForTrigger(menu, element.id) : undefined;
          const rearrange = menu?.presentation === 'rearrange';
          const inRail = !rearrange || (box.width <= 280 && box.height <= 320);
          const canSelect = !!choice && box.opacity > 0.35 && inRail;
          const authored = box.visible ? box.opacity : 0;
          const opacity = pose
            ? authored
            : panelOpacity(menu, menuChoiceId, menuBlendFromChoiceId, menuBlend, menuEase, element.id, authored);
          const isLabel = kind === 'text' && textStyle !== 'body';
          // A box that gets room for its items changes shape: its frame is laid out anew, its title only scaled.
          // A drawing gets a box of another shape when the layout changes: it is laid out in it, never stretched.
          const isEven = isLabel || keepsItsShape(kind) || (isFilled && kind === 'drawing');
          const laid = placeElement({ ...box, opacity }, isEven ? restInShapeOf(box, rest) : rest, group ? 'reflow' : element.fit);
          const placed = isCloseStory && (onMap || isMapLabel) ? exactlyPlaced(laid) : laid;
          const lines = element.content.kind === 'text' ? element.content.lines : undefined;
          const lineHeight = element.content.kind === 'text' ? element.content.lineHeight : undefined;
          const onRegion = isRegionLabel && parent !== undefined && !hasLeft ? regionInk(project, parent.id, boxes[parent.id]?.highlight ?? 0, parent.parentId ? labelsFitNow(project, ends, { regionId: parent.id, mapId: parent.parentId, zoom: (boxes[parent.parentId]?.width ?? 0) / zoomWidth, tilt: boxes[parent.parentId]?.tilt ?? 0, box: flatBoxes[parent.id], labelId: element.id, label: flatBoxes[element.id] }) : undefined) : undefined;
          const onCountry = onRegion ?? (isMapLabel && !isRegionLabel && parent && !hasLeft ? markerInk(project, element, parent, ends, { zoom: (boxes[parent.id]?.width ?? 0) / zoomWidth, tilt: boxes[parent.id]?.tilt ?? 0, boxes }) : undefined);
          const plate = isRegionLabel && parent ? plateOf(parent) : undefined;
          const landInk = plate && onCountry ? mixColors(onCountry.color, DEFAULT_PALETTE.ink, plate.strength) : onCountry?.color;
          const byHand = element.look?.text;
          const statByHand = handStat(project, drawn, element);
          const ink = element.content.kind === 'text' ? (handColor(project, drawn, element) ?? (textStyle !== 'body' ? (labelColorAt(project, drawn, element, box) ?? landInk) : undefined)) : undefined;
          return (
            <article
              key={element.id}
              data-element-id={element.id}
              role={canSelect ? 'button' : undefined}
              tabIndex={canSelect ? 0 : undefined}
              aria-label={canSelect ? `Show ${choice?.label ?? 'item'}` : undefined}
              onClick={canSelect ? () => onSelect?.(element.id) : undefined}
              onKeyDown={
                canSelect
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelect?.(element.id);
                      }
                    }
                  : undefined
              }
              style={{
                position: 'absolute',
                left: placed.left,
                top: placed.top,
                width: placed.width,
                height: placed.height,
                opacity: onLightMap ? onLightMap.opacity : opacity,
                transform: placed.transform,
                transformOrigin: 'center center',
                zIndex: (mapLayer(project.story.elements, element, flatBoxes, ends, view.scale) ?? (depths[element.id] ?? 0) * NEST_LAYER + (inside.get(element.id) ?? 0) * INSIDE_STEP + stack(kind, box.width) + Math.round((box.selection ?? 0) * 80000)) + (viewLayer.has(element.id) ? VIEW_LAYER : 0),
                background: shape
                  ? shape.background
                  : lane
                    ? 'rgba(148, 163, 184, 0.16)'
                    : group
                      ? boxColors(color).background
                      : chip
                        ? color
                        : bare
                          ? 'transparent'
                          : onList
                            ? LIST_ROW_PAPER
                            : paperOf(element.look?.surface),
                border: edge ? `${edge.width}px solid ${edge.color}` : undefined,
                boxSizing: group || side || under ? 'border-box' : undefined,
                borderRadius: radius,
                boxShadow: shape
                  ? shape.shadow
                  : lane || bare || group || chip || onList
                    ? 'none'
                    : cardShadow(kind === 'plate' ? (box.selection ?? 0) : 0, element.look?.surface, color),
                // A panel without paper may still have an edge or a fill of its own.
                ...((bare && kind !== 'group' && kind !== 'plate') || lane || chip ? {} : paperLookAt(project, element, box, index, kindPaper)),
                ...(isTiltedMap || isLeavingTilted ? overFrame(shown, frame.camera) : {}),
                ...(kind === 'map' || hasLeft || isOnTiltedMap ? {} : halfMask(box, frame.camera, half)),
                overflow: under?.label || (statByHand?.number?.scale ?? statByHand?.label?.scale) !== undefined || (isFilled && element.parentId === undefined && element.content.kind === 'drawing' && wordsReachOut(element.content)) || kind === 'map-region' || isMapLabel ? 'visible' : 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems:
                  kind === 'detail' || kind === 'copy' || kind === 'chapter' || kind === 'lane' || textStyle === 'body'
                    ? 'stretch'
                    : textStyle === 'title' || textStyle === 'caption'
                      ? FLEX_ALIGN[slide !== undefined ? 'left' : (textAlign ?? 'left')]
                      : isLabel && byHand?.align
                        ? FLEX_ALIGN[byHand.align]
                        : 'center',
                justifyContent: kind === 'lane' || textStyle === 'body' || side === 'top' || under ? 'flex-start' : side === 'bottom' ? 'flex-end' : 'center',
                ...(side ? { padding: `${STOP_TEXT_MARGIN}em 0` } : {}),
                ...(under ? { paddingTop: `${under.share * (FIRST_LINE_MARGIN - (lines === 2 ? 0 : DESCENDERS))}em` } : {}),
                gap: under ? 0 : 28,
                cursor: canSelect ? 'pointer' : 'default',
                pointerEvents: canSelect ? 'auto' : 'none',
                fontSize:
                  isLabel
                    ? textFont(element.fit === 'reflow' ? box.height : rest.height, lines, lineHeight)
                    : kind === 'shape'
                      ? Math.min(rest.height * 0.36, 56)
                      : undefined,
                ...(byHand?.italic ? { fontStyle: 'italic' as const } : {}),
              }}
            >
              {under ? <LabelGhost under={under} /> : null}
              {element.content.kind === 'drawing' ? <DrawingFace elementId={element.id} content={element.content} {...(project.theme?.palette ? { palette: project.theme.palette } : {})} stage={stageBackground(project)} draw={box.draw ?? 1} /> : null}
              {element.content.kind === 'map' && isTiltedMap ? (
                <TiltedMapFace project={project} mapId={element.id} content={element.content} boxes={flatBoxes} left={leftOf(drawn.stills)} flagOf={flagOf} colors={colors} detail={outlineDetail(project, element.content.map)} camera={frame.camera} frame={shown} isOpening={opensAlone(project.story.elements, element.content.map)} />
              ) : element.content.kind === 'map' ? (
                <MapFace mapId={element.id} content={element.content} elements={project.story.elements} colors={colors} detail={outlineDetail(project, element.content.map)} dim={box.dim ?? 0} drawnWidth={box.width} cameraScale={view.scale} edges={edgeFades(box, frame.camera, opensAlone(project.story.elements, element.content.map))} {...cutOf(box)} isLight={isLightMap} />
              ) : null}
              {element.content.kind === 'map-region' && isLeavingTilted ? (
                <TiltedMapRegionFace content={element.content} box={box} paint={regionPaint(project, element.id)} colors={colors} detail={outlineDetail(project, splitRegionRef(element.content.region)?.mapId ?? '')} dim={(parent && boxes[parent.id]?.dim) ?? 0} camera={frame.camera} frame={shown} stage={stageLook(project)} half={pictureHalf(project.story.elements, boxes)} {...(flag ? { flag } : {})} />
              ) : element.content.kind === 'map-region' && !isOnTiltedMap ? (
                <MapRegionFace
                  content={element.content}
                  paint={regionPaint(project, element.id)}
                  colors={colors}
                  detail={outlineDetail(project, splitRegionRef(element.content.region)?.mapId ?? '')}
                  highlight={box.highlight ?? 0}
                  dim={(parent && boxes[parent.id]?.dim) ?? 0}
                  drawnWidth={box.width}
                  cameraScale={view.scale}
                  {...(flag ? { flag } : {})}
                  {...(isCloseStory ? { close: { restWidth: placed.width, ...(onLightMap ? { share: onLightMap.opacity > 0 ? Math.min(1, box.opacity / onLightMap.opacity) : 0 } : {}) } } : {})}
                />
              ) : null}
              {kind === 'marker' ? (
                <MarkerFace color={inLook(element, box.look).tone || (box.lookMove && inLook(element, box.lookMove.from).tone) ? color : toneColor(project, 'accent')} ring={stageLook(project) === 'light' ? stageInk(project).strong : stageBackground(project)} size={box.width * view.scale} />
              ) : kind === 'legend' ? (
                <LegendFace project={project} element={element} />
              ) : null}
              <SlotFace
                content={content}
                accent={bareList ? bulletColor(project, element, bareList) : color}
                tone={
                  shape || chip
                    ? isLightColor(color)
                      ? 'light'
                      : 'dark'
                    : kind === 'text' && element.content.kind === 'text' && (element.content.tone !== 'dark' || !onPaper(project, drawn, element))
                      ? stageTone
                      : kind === 'stat' && isSurfaceless(element) && !onLightPaper(project, drawn, element)
                        ? stageTone
                        : 'dark'
                }
                layout={rest.width > rest.height * 1.6 ? 'row' : 'stack'}
                {...(box.value != null ? { value: box.value } : {})}
                {...(box.letters != null && !wholeText ? { letters: box.letters } : {})}
                {...(box.counted != null && !wholeText ? { counted: box.counted, ...(box.countFrom != null ? { countFrom: box.countFrom } : {}) } : {})}
                height={element.fit === 'reflow' ? box.height : rest.height}
                width={element.fit === 'reflow' ? box.width : rest.width}
                {...(textAlign ? { align: textAlign } : {})}
                {...(slide !== undefined ? { slide } : {})}
                {...(ink ? { ink } : {})}
                {...(isMapLabel ? labelHalo(project, onCountry, plate?.strength) : {})}
                {...(plate ? { plate } : {})}
                {...(kind === 'icon' ? { iconShape: iconShapeOf(project.story.elements, element) } : {})}
                {...((byHand?.weight ?? element.look?.weight) ? { weight: byHand?.weight ?? element.look?.weight } : {})}
                {...(byHand ? { byHand } : {})}
                {...(statByHand ? { statByHand } : {})}
                {...(listRow && parent ? { marker: listMarker(project, parent, element) } : {})}
              />
              {under && under.share < 1 ? <span style={{ flexGrow: 1 }} /> : null}
            </article>
          );
        })}
        </div>
        </div>
  );
  const speaker = !layers.includes('speaker') ? null : pose ? speakerBetween(project, pose.fromSnapshotId, pose.toSnapshotId, pose.progress) : speakerAt(project, timeSeconds);
  const drawnLayers = layers.map((layer) => (layer === 'animation' ? animation : speaker && <SpeakerPlaceholder key={layer} speaker={speaker} project={project} />));

  return (
    <CustomIconsProvider icons={project.assets?.icons}>
    <PhotoTimeProvider seconds={timeSeconds}>
    <div ref={frameRef} className="stage-frame" data-testid="stage" data-menu-choice={menu && menuChoiceId ? menuChoiceId : undefined} style={stageStyle(project)}>
      {/* Spread, not a list: a list of one layer would change the ids (`useId`) in every story without a speaker. */}
      {createElement('div', { className: 'stage-canvas', style: { transform: `scale(${scale})` } }, ...drawnLayers)}
    </div>
    </PhotoTimeProvider>
    </CustomIconsProvider>
  );
}

/** The edge around the words of a map, which a plate behind them replaces: in the colour of the stage, or dark around white words on a photo, where it is bright. */
function labelHalo(project: Project, ink: RegionInk | undefined, plate = 0): { haloColor: string; haloStrength: number; haloAround?: 'light' } {
  if (ink?.shade !== undefined && ink.shade > ink.edge) return { haloColor: DEFAULT_PALETTE.ink, haloStrength: ink.shade * (1 - plate), haloAround: 'light' };
  return { haloColor: stageBackground(project), haloStrength: (ink?.edge ?? 1) * (1 - plate) };
}

/** The elements that stand off their parent at one end of the move. */
const leftOf = (stills: Project['story']['snapshots']): ReadonlySet<string> => new Set(stills.flatMap(({ states }) => Object.keys(states).filter((id) => states[id]?.detached === true)));

function panelOpacity(
  menu: StoryMenu | undefined,
  choiceId: string | undefined,
  fromChoiceId: string | undefined,
  blend: number | undefined,
  ease: TransitionEase | undefined,
  elementId: string,
  authored: number,
): number {
  if (!menu || !choiceId) return authored;
  if (fromChoiceId && blend !== undefined && ease && blend < 1) {
    return blendedMenuOpacity(menu, fromChoiceId, choiceId, elementId, authored, blend, ease);
  }
  return menuOpacity(menu, choiceId, elementId, authored);
}

/** The marker before a text row of a list: a bullet, its number, or none. Card rows carry their own icon. */
function listMarker(project: Project, list: Element, row: Element): string | undefined {
  if (list.content.kind !== 'list' || row.content.kind !== 'text') return undefined;
  const marker = list.content.marker ?? 'bullet';
  if (marker === 'none' || row.id === list.content.titleId) return undefined;
  if (marker === 'bullet') return '•';
  const titleId = list.content.titleId;
  const rows = project.story.elements.filter((item) => item.parentId === list.id && item.id !== titleId);
  return `${rows.indexOf(row) + 1}.`;
}

/** A bullet on the stage: the tone of its point or its list as a word, else one colour for all points. */
const bulletColor = (project: Project, point: Element, list: Element): string => wordColor(project, toneColor(project, point.tone ?? list.tone ?? 'primary'));

const FLEX_ALIGN: Record<TextAlign, 'flex-start' | 'center' | 'flex-end'> = { left: 'flex-start', center: 'center', right: 'flex-end' };

/** z-index step per nesting level, above any kind rank and the selection lift, so a child sits on its parent. */
const NEST_LAYER = 200000;

/** Card paper (`Element.look.surface`): light paper with depth by default, plain when flat. */
/** A child on the light paper of its parent (a plate or a card that is seen), where dark ink reads; not on a group's tinted box or the stage. */
function onLightPaper(project: Project, drawn: Parameters<typeof onPaper>[1], element: Element): boolean {
  const parent = element.parentId == null ? undefined : project.story.elements.find((item) => item.id === element.parentId);
  return parent !== undefined && parent.content.kind !== 'group' && !isSurfaceless(parent) && onPaper(project, drawn, element);
}

/** The flat paper of a card that is a row of a list. */
const LIST_ROW_PAPER = '#eef2f7';

function paperOf(surface: ElementLook['surface']): string {
  return surface === 'flat' || surface === 'outline' || surface === 'glow' ? '#f8fafc' : 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)';
}

/** The paper of a surface when it is one colour; null for the raised paper's gradient. */
function solidPaper(surface: ElementLook['surface']): string | null {
  const paper = paperOf(surface);
  return paper.startsWith('#') ? paper : null;
}

function cardShadow(selection: number, surface?: ElementLook['surface'], color = '#7dd3fc'): string {
  const lift =
    surface === 'flat'
      ? '0 18px 50px rgba(0, 0, 0, 0.28)'
      : surface === 'outline'
        ? 'none'
        : surface === 'glow'
          ? `0 0 0 2px color-mix(in srgb, ${color} 60%, transparent), 0 0 64px color-mix(in srgb, ${color} 55%, transparent)`
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 2px 6px rgba(0, 0, 0, 0.18), 0 24px 60px rgba(0, 0, 0, 0.32)';
  if (selection <= 0.001) return lift;
  return `0 0 0 3px rgba(125, 211, 252, ${selection}), ${lift}`;
}

function stack(kind: string, width: number): number {
  const rank =
    // A drawing is a picture behind the parts that tell: cards, numbers, words.
    kind === 'lane' || kind === 'group' || kind === 'drawing'
      ? 0
      : kind === 'shape'
        ? 1
      : kind === 'icon' || kind === 'text'
        ? 4
        : kind === 'icon-label'
          ? 3
          : kind === 'copy' || kind === 'chapter' || kind === 'detail'
            ? 2
            : 1;
  // A wide plate or shape is the backdrop. A smaller one, such as a card or a bar, sits on top of it.
  const within = kind === 'plate' || kind === 'shape' || kind === 'drawing' ? Math.round(2000 - Math.min(width, 1999)) : Math.round(width);
  return rank * 10000 + within;
}

const SHAPE_RADIUS = { rect: 10, rounded: 28, circle: '50%', pill: 9999, line: 9999 } as const;

/** Fill, corners and shadow for a `shape` element. Null for every other kind. */
function shapeLook(element: Element, color: string): { background: string; radius: number | string; shadow: string } | null {
  if (element.content.kind !== 'shape') return null;
  const { shape } = element.content;
  const shadow =
    shape === 'circle'
      ? `0 0 48px ${color}99, 0 0 12px ${color}`
      : shape === 'line' || shape === 'pill'
        ? 'none'
        : '0 18px 50px rgba(0, 0, 0, 0.28)';
  return { background: color, radius: SHAPE_RADIUS[shape], shadow };
}
