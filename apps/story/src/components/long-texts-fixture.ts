import fixture from '../../frame-areas/fixtures/long-texts.json';

/**
 * The long-text fixture of the drift check (TM P6.8), as read from `apps/story/frame-areas/fixtures/long-texts.json`. It
 * is re-exported here, beside `frame-area-demos.ts`, so that no import reaches deeper than `../../`; `lab/drift/long-texts.ts`
 * checks its shape.
 */
export const LONG_TEXTS_FIXTURE: unknown = fixture;
