'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { PHOTO, photoBox } from '@visual-flow/story-core';
import { photoAddress } from './photos';

/** The box of a country, in the units of the picture it is drawn in. */
export interface PhotoPlace {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PhotoTimeContext = createContext(0);

/** The time of the story, which every photo below it drifts by. There is no other clock: when the story stands still, so do they. */
export function PhotoTimeProvider({ seconds, children }: { seconds: number; children: ReactNode }) {
  return <PhotoTimeContext.Provider value={seconds}>{children}</PhotoTimeContext.Provider>;
}

/**
 * A photo inside an outline, over its quiet fill and under its borders. It fills the box without
 * being stretched (`slice`), so nothing has to know how large the file is.
 */
export function PhotoFill({ path, box, photo, opacity, isSide = false }: {
  path: string;
  box: PhotoPlace;
  photo: string;
  opacity: number;
  /** For the sides of a raised country: darker, and the outline is made of stripes that may lie over each other. */
  isSide?: boolean;
}) {
  const clipId = useId();
  const seconds = useContext(PhotoTimeContext);
  const place = photoBox(box, seconds);
  return (
    <g data-photo={photo} opacity={opacity}>
      <clipPath id={clipId}>
        <path d={path} clipRule={isSide ? 'nonzero' : 'evenodd'} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <image href={photoAddress(photo)} {...place} preserveAspectRatio="xMidYMid slice" />
        <rect {...place} opacity={isSide ? PHOTO.sideVeil : PHOTO.veil} />
      </g>
    </g>
  );
}
