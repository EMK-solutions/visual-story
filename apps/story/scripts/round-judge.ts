/**
 * The judge of one storyboard version for the Storyboard studio test round (SB P6.4), as `judge-run.ts` does it for a
 * gallery version: draw the version's stills with the installed Chrome, then ask the dev server's `/api/judge`.
 * The dev server holds the keys; this file reads none. Plan: docs/product-modules/story/plans/storyboard-studio/P6-test-round.md.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import type { Project } from '@visual-flow/story-core';
import { judgeStills, type JudgeStill } from '../src/lib/judge-stills';
import { postJson, slugOf } from './run-http';
import { stillSize } from './still-size';

const DEFAULT_CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const READY_TIMEOUT_MS = 90_000;
/** The judge route takes at most this many images. */
const MAX_STILLS = 40;
/** Next's dev badge sits in a corner of every page of the dev server. */
const HIDE_DEV_BADGE = 'nextjs-portal { display: none !important; }';

export interface JudgeVersionArgs {
  browser: Browser;
  host: URL;
  storyboardId: string;
  versionId: string;
  provider: string;
  model: string;
  /** Where the stills are kept (must exist). */
  dir: string;
}

export interface JudgedVersion {
  /** The judge route's status; 0 when no request was made. */
  status: number;
  data: unknown;
  /** The labels of the stills sent, in order. */
  stills: string[];
}

/** Opens Chrome once (`CHROME_PATH`, else the Windows default of judge-run); closed by the caller. */
export async function openBrowser(): Promise<Browser> {
  return puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? DEFAULT_CHROME, headless: true });
}

const isProject = (value: unknown): value is Project => typeof value === 'object' && value !== null && 'story' in value;

/** The version's project, or the error sentence. */
async function projectOf(host: URL, storyboardId: string, versionId: string): Promise<Project | string> {
  const response = await fetch(new URL(`/api/storyboards/${storyboardId}/versions/${versionId}`, host), { cache: 'no-store' });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = typeof data === 'object' && data !== null && 'error' in data ? String(data.error) : `The version answered ${response.status}.`;
    return error;
  }
  const project = typeof data === 'object' && data !== null && 'project' in data ? data.project : null;
  return isProject(project) ? project : 'This version has no project.';
}

/** Draws each still on the still page, at the size of its story, and keeps it as `<nn>-<label slug>.png`; the images for the judge. */
async function drawStills(page: Page, args: JudgeVersionArgs, project: Project, stills: readonly JudgeStill[]): Promise<Array<{ label: string; pngBase64: string }>> {
  const size = stillSize(project);
  await page.setViewport({ ...size, deviceScaleFactor: 1 });
  const images: Array<{ label: string; pngBase64: string }> = [];
  for (const [index, still] of stills.entries()) {
    const query = new URLSearchParams({ storyboard: args.storyboardId, version: args.versionId, t: String(still.time) });
    await page.goto(new URL(`/lab/gallery/still?${query.toString()}`, args.host).toString(), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-ready="true"]', { timeout: READY_TIMEOUT_MS });
    await page.addStyleTag({ content: HIDE_DEV_BADGE });
    const png = Buffer.from(await page.screenshot({ type: 'png', clip: { x: 0, y: 0, ...size } }));
    await writeFile(join(args.dir, `${String(index + 1).padStart(2, '0')}-${slugOf(still.label)}.png`), png);
    images.push({ label: still.label, pngBase64: png.toString('base64') });
  }
  return images;
}

/**
 * GET the version (`/api/storyboards/<id>/versions/<v>`), `judgeStills(project)`, each still drawn at
 * `/lab/gallery/still?storyboard=<id>&version=<v>&t=<time>` (wait for `[data-ready="true"]`, 90 s; hide the dev badge),
 * saved as `<nn>-<label slug>.png` in `dir`; then POST `/api/judge` `{ storyboardId, versionId, provider, model, images }`.
 * More than 40 stills, or a version without a project: no request, status 0 and `{ error }`.
 */
export async function judgeVersion(args: JudgeVersionArgs): Promise<JudgedVersion> {
  const project = await projectOf(args.host, args.storyboardId, args.versionId);
  if (typeof project === 'string') return { status: 0, data: { error: project }, stills: [] };
  const stills = judgeStills(project);
  const labels = stills.map((still) => still.label);
  if (stills.length > MAX_STILLS) return { status: 0, data: { error: 'More than 40 stills: the judge takes at most 40.' }, stills: labels };
  const page = await args.browser.newPage();
  let images: Array<{ label: string; pngBase64: string }>;
  try {
    images = await drawStills(page, args, project, stills);
  } finally {
    await page.close();
  }
  const { storyboardId, versionId, provider, model } = args;
  const { status, data } = await postJson<{ error?: string }>(args.host, '/api/judge', { storyboardId, versionId, provider, model, images });
  return { status, data, stills: labels };
}
