import fixture from '../../frame-areas/fixtures/panel-sizes.json';

/**
 * The panel-size fixture of the drift check (TM P8.12), as read from `apps/story/frame-areas/fixtures/panel-sizes.json`.
 * It is re-exported here, beside `long-texts-fixture.ts`, so that no import reaches deeper than `../../`;
 * `lab/drift/long-texts.ts` checks its shape.
 */
export const PANEL_SIZES_FIXTURE: unknown = fixture;
