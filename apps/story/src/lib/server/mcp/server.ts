import { createMcpHandler } from 'mcp-handler';
import { BRIEF_TOOLS } from './brief-tools';
import { GENERATION_TOOLS } from './generation-tools';
import { OPTION_TOOLS } from './option-tools';
import { OWN_MODEL_TOOLS } from './own-model-tools';
import { SCENE_TOOLS } from './scene-tools';
import { STORYBOARD_TOOLS } from './storyboard-tools';
import { registerStudioTool, type StudioTool } from './tool';
import { VERSION_TOOLS } from './version-tools';

export const STUDIO_TOOLS: readonly StudioTool[] = [
  ...OPTION_TOOLS,
  ...STORYBOARD_TOOLS,
  ...VERSION_TOOLS,
  ...BRIEF_TOOLS,
  ...SCENE_TOOLS,
  // Before the runs of our server's model, because it is the default.
  ...OWN_MODEL_TOOLS,
  ...GENERATION_TOOLS,
];

/** What a client gives its model. The first paragraph is complete in itself: some clients cut the rest. */
export const INSTRUCTIONS = [
  'Make storyboards for Animastory, the same ones its studio shows. Order: 1. list_options once: styles, paces, colours, fonts, layouts. 2. create_storyboard with a name, the brief and the scenes, or list_storyboards and get_storyboard for one that exists. 3. set_brief changes the brief; add_scenes, update_scene and delete_scenes change the script. Then give the person the link of the answer. A scene has a title, "shows" (what is seen, never spoken) and "speech" (the exact spoken words).',
  'A field that you leave out keeps its value. Keep the words the person gave you, and ask before you rewrite them. When they gave only a topic, write the script yourself and tell them so. Start no line of "speech" with # or >.',
  'A storyboard can have several variants of the same script. A tool that needs to know which one says so and names them; give editionId then.',
  'Key frames and animated drafts are made on the studio page for now: the step Create behind the link. If the person has the studio page open, ask them to reload it after your changes, because an open page saves its own copy.',
].join('\n\n');

/** Makes a new server for each request, so nothing is kept between requests. */
export const mcpHandler: (request: Request) => Promise<Response> = createMcpHandler(
  (server) => STUDIO_TOOLS.forEach((tool) => registerStudioTool(server, tool)),
  { serverInfo: { name: 'animastory', version: '0.1.0' }, instructions: INSTRUCTIONS, telemetry: false },
);
