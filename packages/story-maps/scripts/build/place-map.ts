/** Where a map lies on the map of one of its regions' parents. */
import type { MapIndex, MapPlace } from '@visual-flow/story-core';
import type { LonLat } from './config';
import { d3Projection } from './geometry';

/** Units of the outer map. Both maps have the same projection when no corner is further from its place. */
const EXACT_WITHIN = 0.05;

type PlaceOn = (place: LonLat) => { x: number; y: number };

const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * The box in which the whole inner map lies best on the outer one: one scale and one shift,
 * with the least sum of squares over the corners of its regions (`coast`).
 */
export function placeOnMap(inner: Omit<MapIndex, 'place'>, outer: MapIndex, coast: readonly LonLat[]): Pick<MapPlace, 'box' | 'isExact'> {
  const [onInner, onOuter] = [inner, outer].map(({ projection }) => {
    const project = d3Projection(projection);
    return (place: LonLat) => {
      const [x, y] = project(place)!;
      return { x, y };
    };
  }) as [PlaceOn, PlaceOn];
  const pairs = coast.map((place) => ({ from: onInner(place), to: onOuter(place) }));
  if (pairs.length < 2) throw new Error(`${inner.id}: no corners to place it on ${outer.id}`);
  const from = { x: mean(pairs.map((pair) => pair.from.x)), y: mean(pairs.map((pair) => pair.from.y)) };
  const to = { x: mean(pairs.map((pair) => pair.to.x)), y: mean(pairs.map((pair) => pair.to.y)) };
  const sum = (of: (pair: (typeof pairs)[number], x: number, y: number) => number): number => pairs.reduce((total, pair) => total + of(pair, pair.from.x - from.x, pair.from.y - from.y), 0);
  const scale = sum((pair, x, y) => x * (pair.to.x - to.x) + y * (pair.to.y - to.y)) / sum((_, x, y) => x * x + y * y);
  const left = to.x - scale * from.x;
  const top = to.y - scale * from.y;
  const isExact = pairs.every((pair) => Math.hypot(left + scale * pair.from.x - pair.to.x, top + scale * pair.from.y - pair.to.y) <= EXACT_WITHIN);
  return { box: { x: round3(left), y: round3(top), width: round3(scale * inner.width), height: round3(scale * inner.height) }, isExact };
}
