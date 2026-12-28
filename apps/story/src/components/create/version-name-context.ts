'use client';

import { createContext, useContext } from 'react';
import type { VersionName } from '@/lib/version-names';

/** How the versions of the open variant are called, for the parts of the page that only have an id. Without a workspace around: the id. */
export const VersionNameContext = createContext<VersionName>((versionId) => versionId);
export const useVersionName = (): VersionName => useContext(VersionNameContext);
