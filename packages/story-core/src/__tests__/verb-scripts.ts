/**
 * Scripts that use the verbs `boxes` and `regroup`, for their tests. The storyboard
 * spec compiles to `place` instead, but hand-written scripts still use these verbs.
 */

/** Boxes that grow, box by box, under a question, then a zoom into one. */
export const APP_BOXES_SCRIPT = {
  id: 'app-boxes',
  title: 'How our app is built',
  intent: 'Boxes that grow, box by box, under a question, then a zoom into one.',
  elements: [
    { id: 'how-is-our-app-built', content: { kind: 'text', text: 'How is our app built?' } },
    { id: 'frontend', content: { kind: 'group', titleId: 'frontend-title', layout: 'column' } },
    { id: 'frontend-title', parentId: 'frontend', content: { kind: 'text', text: 'Frontend' } },
    { id: 'web-app', content: { kind: 'icon-label', icon: 'lucide:globe', label: 'Web app' }, parentId: 'frontend' },
    { id: 'mobile-app', content: { kind: 'icon-label', icon: 'lucide:smartphone', label: 'Mobile app' }, parentId: 'frontend' },
    { id: 'backend', content: { kind: 'group', titleId: 'backend-title', layout: 'column' } },
    { id: 'backend-title', parentId: 'backend', content: { kind: 'text', text: 'Backend' } },
    { id: 'api', content: { kind: 'icon-label', icon: 'lucide:server', label: 'API' }, parentId: 'backend' },
    { id: 'database', content: { kind: 'icon-label', icon: 'lucide:database', label: 'Database' }, parentId: 'backend' },
    { id: 'jobs', content: { kind: 'icon-label', icon: 'lucide:timer', label: 'Jobs' }, parentId: 'backend' },
  ],
  start: { show: ['how-is-our-app-built'], size: { width: 900, height: 138 }, line: 'So, how is our app actually built?' },
  scenes: [
    {
      title: 'Two halves',
      steps: [
        { verb: 'boxes', boxes: ['frontend'], fill: 'frontend', lines: ['It starts with the frontend.'], header: 'how-is-our-app-built' },
        {
          verb: 'boxes',
          boxes: ['frontend'],
          fill: 'frontend',
          add: ['web-app', 'mobile-app'],
          lines: ['There is the web app.', 'And the mobile app.'],
          header: 'how-is-our-app-built',
        },
        {
          verb: 'boxes',
          boxes: ['frontend', 'backend'],
          fill: 'backend',
          add: ['api', 'database', 'jobs'],
          lines: ['Behind them, the API answers every request.', 'The database keeps the data.', 'And background jobs do the slow work.'],
          header: 'how-is-our-app-built',
        },
        { verb: 'zoom', into: 'backend', fadeFirst: true, line: 'Let\'s look closer at the backend.' },
      ],
    },
  ],
};

/** Words first, then the containers they become, then what each holds. */
export const APP_CONTAINERS_SCRIPT = {
  id: 'app-containers',
  title: 'Two halves of an app',
  intent: 'Words first, then the containers they become, then what each holds.',
  elements: [
    { id: 'every-app-has-two-halves', content: { kind: 'text', text: 'Every app has two halves' } },
    { id: 'frontend', content: { kind: 'group', titleId: 'frontend-title', layout: 'column' } },
    { id: 'frontend-title', parentId: 'frontend', content: { kind: 'text', text: 'Frontend' } },
    { id: 'backend', content: { kind: 'group', titleId: 'backend-title', layout: 'column' } },
    { id: 'backend-title', parentId: 'backend', content: { kind: 'text', text: 'Backend' } },
    { id: 'web-app', content: { kind: 'icon-label', icon: 'lucide:globe', label: 'Web app' }, parentId: 'frontend' },
    { id: 'mobile-app', content: { kind: 'icon-label', icon: 'lucide:smartphone', label: 'Mobile app' }, parentId: 'frontend' },
    { id: 'api', content: { kind: 'icon-label', icon: 'lucide:server', label: 'API' }, parentId: 'backend' },
    { id: 'database', content: { kind: 'icon-label', icon: 'lucide:database', label: 'Database' }, parentId: 'backend' },
  ],
  start: { show: ['every-app-has-two-halves'], size: { width: 1301, height: 176 }, line: 'Every app has two halves.' },
  scenes: [
    {
      title: 'The halves',
      steps: [
        { verb: 'boxes', boxes: ['frontend', 'backend'], lines: ['The frontend and the backend.'], align: 'center', scale: 1.25, header: 'every-app-has-two-halves' },
        { verb: 'boxes', boxes: ['frontend', 'backend'], room: 'all', lines: ['Each one holds its own parts.'], header: 'every-app-has-two-halves' },
        {
          verb: 'boxes',
          boxes: ['frontend', 'backend'],
          fill: 'frontend',
          add: ['web-app', 'mobile-app'],
          lines: ['The frontend is the web app.', 'And the mobile app.'],
          header: 'every-app-has-two-halves',
        },
        {
          verb: 'boxes',
          boxes: ['frontend', 'backend'],
          fill: 'backend',
          add: ['api', 'database'],
          lines: ['The backend is the API.', 'And the database behind it.'],
          header: 'every-app-has-two-halves',
        },
      ],
    },
  ],
};

/** A question, its answers, then their icons in a ring around one hub. */
export const MEDIA_QUESTION_SCRIPT = {
  id: 'media-question',
  title: 'One home for your media',
  intent: 'A question, its answers, then their icons in a ring around one hub.',
  elements: [
    { id: 'where-do-all-your-media-files-live', content: { kind: 'text', text: 'Where do all your media files live?' } },
    { id: 'upload', content: { kind: 'icon-label', icon: 'lucide:upload', label: 'Upload' } },
    { id: 'tag', content: { kind: 'icon-label', icon: 'lucide:tag', label: 'Tag' } },
    { id: 'search', content: { kind: 'icon-label', icon: 'lucide:search', label: 'Search' } },
    { id: 'share', content: { kind: 'icon-label', icon: 'lucide:share-2', label: 'Share' } },
    { id: 'archive', content: { kind: 'icon-label', icon: 'lucide:archive', label: 'Archive' } },
    { id: 'media-library', content: { kind: 'card', icon: 'lucide:library', title: 'Media library', variant: 'icon-top', surface: 'none' } },
  ],
  start: { show: ['where-do-all-your-media-files-live'], size: { width: 1458, height: 138 }, line: 'Where do all your media files actually live?', typing: true },
  scenes: [
    {
      title: 'The answer',
      steps: [
        {
          verb: 'explain',
          main: 'where-do-all-your-media-files-live',
          children: ['upload', 'tag', 'search', 'share', 'archive'],
          layout: 'columns',
          split: 3,
          mainAt: 'top',
          settleFirst: true,
          connect: false,
          lines: ['You upload them once.', 'They get tagged for you.', 'You find any of them in seconds.', 'You share them with a link.', 'And old ones are archived, not lost.'],
        },
        {
          verb: 'regroup',
          group: ['upload', 'tag', 'search', 'share', 'archive'],
          hub: 'media-library',
          fadeFirst: true,
          scale: 1.25,
          line: 'Together, that is one media library.',
        },
      ],
    },
  ],
};
