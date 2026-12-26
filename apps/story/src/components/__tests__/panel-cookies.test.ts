import { readSidebarPreferences } from '@emk/app-nav';
import { expect, it } from 'vitest';
import { PANEL_COOKIES, PANEL_DEFAULTS } from '../panel-cookies';

const read = (cookies: string) => readSidebarPreferences(cookies, PANEL_COOKIES, PANEL_DEFAULTS);

it('starts closed and floating over the page', () => {
  expect(read('')).toMatchObject({ visible: false, floatOverPage: true, layout: 'expanded' });
});

it('keeps what a person chose', () => {
  expect(read('story_sidebar_float=false; story_sidebar_layout=icon; story_sidebar_visible=true')).toMatchObject({
    visible: true,
    floatOverPage: false,
    layout: 'icon',
  });
});
