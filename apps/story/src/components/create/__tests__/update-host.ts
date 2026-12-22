import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import {
  PARCEL_ANSWER,
  PARCEL_APPROVALS,
  PARCEL_NOTES,
  PARCEL_PROJECT,
  PARCEL_V1,
  UPDATE_ANSWER,
  UPDATE_PROJECT,
  parcelDoc,
  updateVersion,
} from './parcel-versions';

/** The fake app of the update and restore cases: the parcel storyboard with v1, and v2 as its update. */

export const GET = `GET /api/storyboards/${DOC_ID}`;
export const PUT = `PUT /api/storyboards/${DOC_ID}`;
export const AGENT = 'POST /api/storyboard-agent';
export const RESTORE = `POST /api/storyboards/${DOC_ID}/restore`;
export const LATER = '2026-12-02T12:00:00.000Z';
export const V2 = updateVersion();

export const withNotes = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => parcelDoc({ notes: PARCEL_NOTES, approvals: PARCEL_APPROVALS, ...over });
/** The doc after the update: v2 current, with the server's approvals of v2 on p1 and p2. */
export const keptDoc = (): StoryboardDoc =>
  withNotes({
    versions: [PARCEL_V1, V2],
    currentVersionId: 'v2',
    updatedAt: LATER,
    approvals: [...PARCEL_APPROVALS, { versionId: 'v2', frameId: 'p1', at: LATER }, { versionId: 'v2', frameId: 'p2', at: LATER }],
  });

/** A fake app: the doc as stored (PUT echoes into it), both versions, and the given agent and restore routes. */
export function app(doc: StoryboardDoc, routes: Record<string, (init: RequestInit | undefined) => Response | Promise<Response>> = {}) {
  let stored = doc;
  return fakeApi({
    [GET]: () => jsonResponse({ doc: stored }),
    [`${GET}/estimate`]: (_init, url) => jsonResponse(url.includes('?scenes=') ? { problem: null, segments: 0, estimate: null } : { problem: null, segments: 0, estimates: null }),
    [`${GET}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    [`${GET}/versions/v2`]: () => jsonResponse({ version: V2, answer: UPDATE_ANSWER, project: UPDATE_PROJECT }),
    [PUT]: (init) => {
      stored = { ...stored, ...(JSON.parse(String(init?.body)) as object) };
      return jsonResponse({ doc: stored });
    },
    ...routes,
  });
}
