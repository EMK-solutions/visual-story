import { describe, expect, it } from 'vitest';
import { ROLE_FACTS, areaRoleOf, readingOrder } from '../areas/roles';
import { AREA_ROLES, type AreaRole } from '../areas/types';
import { KIND_REGISTRY } from '../kinds';
import { LABEL_HEIGHT } from '../verbs/card-text';

describe('areaRoleOf', () => {
  it('reads a role word as its role', () => {
    for (const role of ['header', 'main', 'aside', 'nav', 'footer'] as const) expect(areaRoleOf(role)).toBe(role);
  });

  it('reads the word before the first "-"', () => {
    expect(areaRoleOf('aside-l')).toBe('aside');
    expect(areaRoleOf('aside-r')).toBe('aside');
    expect(areaRoleOf('main-2')).toBe('main');
    expect(areaRoleOf('header-top')).toBe('header');
  });

  it('makes every other name a section', () => {
    expect(areaRoleOf('now')).toBe('section');
    expect(areaRoleOf('asides')).toBe('section');
    expect(areaRoleOf('section')).toBe('section');
    expect(areaRoleOf('section-main')).toBe('section');
  });

  it('lets roles set by hand win', () => {
    expect(areaRoleOf('agenda', { agenda: 'nav' })).toBe('nav');
    expect(areaRoleOf('header', { header: 'section' })).toBe('section');
    expect(areaRoleOf('header', { other: 'main' })).toBe('header');
  });
});

describe('ROLE_FACTS', () => {
  const rolesWhere = (test: (role: AreaRole) => boolean) => AREA_ROLES.filter(test);

  it('keeps header, nav, aside and footer', () => {
    expect(rolesWhere((role) => ROLE_FACTS[role].keeps).sort()).toEqual(['aside', 'footer', 'header', 'nav']);
  });

  it('lets only the footer use small text', () => {
    expect(rolesWhere((role) => ROLE_FACTS[role].smallText)).toEqual(['footer']);
  });

  it('reads header, nav, main, section, aside, footer', () => {
    expect([...AREA_ROLES].sort((a, b) => ROLE_FACTS[a].readingRank - ROLE_FACTS[b].readingRank)).toEqual(['header', 'nav', 'main', 'section', 'aside', 'footer']);
  });

  it('takes its text heights from the text kind and the card label', () => {
    expect(ROLE_FACTS.header.autoTextHeight).toBe(KIND_REGISTRY.text.baseSize.height);
    expect(ROLE_FACTS.footer.autoTextHeight).toBe(LABEL_HEIGHT);
  });

  it('gives default tracks to the edge roles', () => {
    expect(rolesWhere((role) => ROLE_FACTS[role].defaultRow === 'auto')).toEqual(['header', 'nav', 'footer']);
    expect(ROLE_FACTS.aside.defaultColumn).toBe('25%');
    expect(ROLE_FACTS.nav.defaultColumn).toBe('22%');
    expect(ROLE_FACTS.footer.presetTarget).toBe('pin');
    expect(ROLE_FACTS.aside.presetTarget).toBe('walkthrough');
  });
});

describe('readingOrder', () => {
  it('reads the README nested tree with story as main', () => {
    const area = (name: string, role: AreaRole, parent?: string) => ({ name, role, ...(parent === undefined ? {} : { parent }) });
    const tree = [
      area('plan', 'section'),
      area('header', 'header', 'plan'),
      area('now', 'section', 'plan'),
      area('next', 'section', 'plan'),
      area('later', 'section', 'plan'),
      area('a', 'section', 'later'),
      area('b', 'section', 'later'),
      area('c', 'section', 'later'),
      area('d', 'section', 'later'),
      area('story', 'main'),
    ];
    expect(readingOrder(tree).map((each) => each.name)).toEqual(['story', 'plan', 'header', 'now', 'next', 'later', 'a', 'b', 'c', 'd']);
    expect(tree[0]?.name).toBe('plan');
  });

  it('keeps template order among siblings of equal rank', () => {
    const tree = [
      { name: 'footer', role: 'footer' as const },
      { name: 'aside-l', role: 'aside' as const },
      { name: 'main', role: 'main' as const },
      { name: 'aside-r', role: 'aside' as const },
      { name: 'header', role: 'header' as const },
    ];
    expect(readingOrder(tree).map((each) => each.name)).toEqual(['header', 'main', 'aside-l', 'aside-r', 'footer']);
  });
});
