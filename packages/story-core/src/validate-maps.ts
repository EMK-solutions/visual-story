import type { ContentOf } from './kinds';
import { getMap, getRegion, splitRegionRef } from './maps';
import { PHOTO_WITH_VALUE_ISSUE } from './maps/photo';
import { isOnMap } from './maps/projection';
import { RAISE, legendIssue, raiseMeaning, raisedWithoutFigure } from './maps/raise';
import { decimalsIssue } from './maps/scale';
import { TILT } from './maps/tilt';
import type { ColorScale, Element, Project } from './types';

const VISIBLE = 0.01;

/** Reference checks of maps, their regions and their legends. Part of `validateProject`. */
export function mapIssues({ story }: Project): string[] {
  const byId = new Map(story.elements.map((element) => [element.id, element]));
  const issues = story.elements.flatMap((element) => {
    const { content } = element;
    const found =
      content.kind === 'map'
        ? [...(getMap(content.map) ? [] : [`unknown map "${content.map}"`]), ...(content.scale ? scaleIssues(content.scale) : [])]
        : content.kind === 'region'
          ? regionIssues(element, content, byId)
          : content.kind === 'marker'
          ? markerIssues(element, content, byId)
          : content.kind === 'legend'
            ? legendIssues(content, byId)
            : [];
    return found.map((issue) => `element "${element.id}": ${issue}`);
  });
  return [...issues, ...strangeChildren(story.elements, byId), ...repeatedRegions(story.elements), ...lookIssues(story.snapshots, byId)];
}

type ById = ReadonlyMap<string, Element>;

/** Every step holds a value that can occur: the first starts at `min`, and `max` may be the start of the last. */
function scaleIssues({ min, max, breaks }: ColorScale): string[] {
  if (breaks.some((limit, index) => index > 0 && limit <= (breaks[index - 1] as number))) return ['the "breaks" of its scale must go up'];
  return breaks.some((limit) => limit <= min || limit > max) ? [`the "breaks" of its scale must be above ${min} and at most ${max}`] : [];
}

function regionIssues(element: Element, content: ContentOf<'region'>, byId: ById): string[] {
  const issues: string[] = [];
  if (!getRegion(content.region)) issues.push(`unknown region "${content.region}"`);
  const parent = element.parentId == null ? undefined : byId.get(element.parentId)?.content;
  const mapId = splitRegionRef(content.region)?.mapId;
  if (parent?.kind !== 'map') issues.push('a region must be the child of a map');
  else if (parent.map !== mapId) issues.push(`region "${content.region}" is not on the map "${parent.map}" it is a child of`);
  if (parent?.kind === 'map') issues.push(...valueIssues(element, content, parent.scale));
  for (const [role, id] of [['name', content.nameId], ['figure', content.figureId]] as const) {
    const label = id === undefined ? undefined : byId.get(id);
    if (id !== undefined && (label?.parentId !== element.id || label.content.kind !== 'text')) issues.push(`${role} "${id}" is not a text child of this region`);
  }
  return issues;
}

function markerIssues({ parentId }: Element, { lon, lat, nameId, figureId }: ContentOf<'marker'>, byId: ById): string[] {
  const parent = parentId == null ? undefined : byId.get(parentId)?.content;
  if (parent?.kind !== 'map') return ['a marker must be the child of a map'];
  const index = getMap(parent.map);
  const isOff = index !== undefined && !isOnMap(index, lon, lat);
  const strange = ([['name', nameId], ['figure', figureId]] as const).flatMap(([role, id]) => {
    const label = id === undefined ? undefined : byId.get(id);
    return id !== undefined && (label?.parentId !== parentId || label?.content.kind !== 'text') ? [`${role} "${id}" is not a text child of the map of this marker`] : [];
  });
  return [...(isOff ? [`its place (${lon} degrees east, ${lat} degrees north) is not on the map "${parent.map}"`] : []), ...strange];
}

/** A value and a scale go together, or the region would have a colour that says something else. */
function valueIssues({ tone }: Element, { value, photo }: ContentOf<'region'>, scale: ColorScale | undefined): string[] {
  if (photo !== undefined && value !== undefined) return [PHOTO_WITH_VALUE_ISSUE];
  if (!scale) return value === undefined ? [] : ['it has a "value", but its map has no colour scale; give the map a "scale", or leave the value out'];
  if (value === undefined && photo !== undefined) return tone ? [] : ['it has a "photo" and no "tone" on a map that is coloured by value, so without its photo it would look like the highest step; give it a "tone" of its own'];
  if (value === undefined) return tone ? [] : ['it has no "value" on a map that is coloured by value, so it would look like the highest step; give it a value, "value": null for no data, or a "tone" of its own'];
  return value !== null && (value < scale.min || value > scale.max) ? [`its "value" ${value} is outside the colour scale of its map, which goes from ${scale.min} to ${scale.max}`] : [];
}

/** A map gives a place to its regions, its markers and the labels of these only, and a region to its name and figure only: any other child would wait without a box until a step places it. */
function strangeChildren(elements: readonly Element[], byId: ById): string[] {
  const markerLabels = new Set(elements.flatMap(({ parentId, content }) => (content.kind === 'marker' ? [content.nameId, content.figureId].flatMap((id) => (id === undefined ? [] : [`${parentId ?? ''}|${id}`])) : [])));
  return elements.flatMap(({ id, parentId, content }) => {
    const parent = parentId == null ? undefined : byId.get(parentId)?.content;
    const isMapPart = content.kind === 'region' || content.kind === 'marker' || markerLabels.has(`${parentId ?? ''}|${id}`);
    if (parent?.kind === 'map' && !isMapPart) return [`element "${id}": a map holds only regions and markers with their labels, and this is a ${content.kind}; leave out "parentId" to place it over the map`];
    if (parent?.kind === 'region' && id !== parent.nameId && id !== parent.figureId) return [`element "${id}": a region holds only its name ("nameId") and its figure ("figureId"); leave out "parentId" to place it over the map`];
    return [];
  });
}

function legendIssues({ mapId, decimals }: ContentOf<'legend'>, byId: ById): string[] {
  const map = byId.get(mapId)?.content;
  if (map?.kind !== 'map') return [`"mapId" names "${mapId}", which is not a map`];
  if (!map.scale) return [`the map "${mapId}" has no colour scale to explain`];
  const issue = decimalsIssue(map.scale, decimals);
  return issue ? [issue] : [];
}

function repeatedRegions(elements: readonly Element[]): string[] {
  const seen = new Set<string>();
  return elements.flatMap(({ id, parentId, content }) => {
    if (content.kind !== 'region') return [];
    const key = `${parentId ?? ''}|${content.region}`;
    if (seen.has(key)) return [`element "${id}": region "${content.region}" is on this map already`];
    seen.add(key);
    return [];
  });
}

function lookIssues(snapshots: Project['story']['snapshots'], byId: ById): string[] {
  return snapshots.flatMap((still) => [
    ...tiltIssues(still, byId),
    ...raiseIssues(still, byId),
    ...heightIssues(still, byId),
    ...Object.entries(still.states).flatMap(([id, state]) => {
      const kind = byId.get(id)?.content.kind;
      return [
        ...(state.highlight !== undefined && kind !== 'region' && kind !== 'marker' ? [`snapshot "${still.id}": "${id}" has a "highlight" but is not a region or a marker`] : []),
        ...(state.dim !== undefined && kind !== 'map' ? [`snapshot "${still.id}": "${id}" has a "dim" but is not a map`] : []),
        ...(state.closeUp !== undefined && kind !== 'region' ? [`snapshot "${still.id}": "${id}" has a "closeUp" but is not a region`] : []),
      ];
    }),
  ]);
}

/** Maps of one picture lie on each other or side by side on one plane, so they have one tilt. */
function tiltIssues({ id: stillId, states }: Project['story']['snapshots'][number], byId: ById): string[] {
  const onOwnMap = (id: string): boolean => byId.get(id)?.content.kind === 'map' && byId.get(id)?.parentId == null;
  const strange = Object.entries(states).flatMap(([id, { tilt }]) => (tilt !== undefined && !onOwnMap(id) ? [`snapshot "${stillId}": "${id}" has a "tilt" but is not a map on its own`] : []));
  const shown = Object.entries(states).filter(([id, { opacity }]) => onOwnMap(id) && opacity > VISIBLE);
  const isOne = new Set(shown.map(([, { tilt }]) => tilt ?? 0)).size <= 1;
  return isOne ? strange : [...strange, `snapshot "${stillId}": the maps ${shown.map(([id]) => `"${id}"`).join(' and ')} have different tilts; maps of one picture share one`];
}

/** Only a lit country in its place on a map that is tipped back far enough can stand raised, and only a few at once. */
function raiseIssues({ id: stillId, states }: Project['story']['snapshots'][number], byId: ById): string[] {
  const raised = Object.entries(states).filter(([, { raise }]) => raise !== undefined && raise > 0);
  const strange = raised.flatMap(([id, { highlight = 0, detached }]) => {
    const element = byId.get(id);
    const tilt = states[element?.parentId ?? '']?.tilt ?? 0;
    const issue =
      element?.content.kind !== 'region' || detached === true
        ? 'is not a region in its place on a map'
        : highlight <= 0
          ? 'is not highlighted'
          : tilt < TILT.leastToRaise
            ? `its map is tipped back by ${tilt} degrees, less than ${TILT.leastToRaise}`
            : undefined;
    return issue === undefined ? [] : [`snapshot "${stillId}": "${id}" has a "raise", but ${issue}`];
  });
  return raised.length <= RAISE.countries ? strange : [...strange, `snapshot "${stillId}": ${raised.length} countries are raised; at most ${RAISE.countries} can be`];
}

/** Heights look like numbers, so every picture with them says what they mean, whichever verb made it. */
function heightIssues({ id: stillId, states }: Project['story']['snapshots'][number], byId: ById): string[] {
  const isShown = (id: string): boolean => (states[id]?.opacity ?? 0) > VISIBLE;
  const elements = [...byId.values()];
  return elements.flatMap(({ id: mapId, content }) => {
    if (content.kind !== 'map' || !states[mapId]) return [];
    const hidden = raisedWithoutFigure(elements, states, mapId, isShown);
    const found = [
      ...(raiseMeaning(elements, states, mapId) === 'mixed' ? [`the heights on "${mapId}" don't mean the same: either all raised countries are ${RAISE.even} px high, or each is as high as its value says`] : []),
      ...(hidden === undefined ? [] : [`"${hidden}" stands as high as its value, and its number does not show`]),
      legendIssue(elements, states, mapId, isShown) ?? [],
    ].flat();
    return found.map((issue) => `snapshot "${stillId}": ${issue}`);
  });
}
