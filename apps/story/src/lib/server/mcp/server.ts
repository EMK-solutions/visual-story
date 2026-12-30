import { createMcpHandler } from 'mcp-handler';
import { BRIEF_TOOLS } from './brief-tools';
import { GENERATION_TOOLS } from './generation-tools';
import { OPTION_TOOLS } from './option-tools';
import { OWN_MODEL_TOOLS } from './own-model-tools';
import { REVIEW_TOOLS } from './review-tools';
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
  ...REVIEW_TOOLS,
];

/** What a client gives its model. The first paragraph is complete in itself: some clients cut the rest. */
export const INSTRUCTIONS = [
  "Make storyboards for Animastory, the same ones its studio shows. Order: 1. list_options once. 2. create_storyboard with name, brief and scenes, or find one with list_storyboards. 3. Change it with set_brief, add_scenes, update_scene, delete_scenes. 4. Pictures: you write them. Read every part of get_own_model_request, then send your JSON with submit_own_model_answer. Use start_generation only when the person asks for Animastory's own model: it costs credits. 5. Give the person the link of the answer.",
  'A scene has a title, "shows" (what is seen, never spoken) and "speech" (the exact spoken words). A field that you leave out keeps its value. Keep the words the person gave you, and ask before you rewrite them. When they gave only a topic, write the script yourself and tell them so. Start no line of "speech" with # or >.',
  'Key frames come first: still pictures of each scene, quick to look at. An animated draft has all moves, takes longer and is drawn anew from the script, not from the key frames. Make key frames unless the person asks for the animation. get_version tells you in words what a version holds. To draw some scenes anew, give their sceneIds: the others stay as they are.',
  'To change pictures that are there, as in "draw scene 2 larger", write what should change with add_notes, then use mode update of get_own_model_request, not sceneIds. Use approve_frames only when the person says that a key frame is approved or finished; an update then never changes it. Afterwards tell the person which notes were not carried out, and why, and look at the notes to check with them. restore_version goes back to an earlier version.',
  'A storyboard can have several variants of the same script. A tool that needs to know which one says so and names them; give editionId then.',
  'The person may have the studio page open. It takes over your changes within seconds. Before you change a scene again, read it with get_storyboard, because the person may have changed it.',
].join('\n\n');

/** Makes a new server for each request, so nothing is kept between requests. */
export const mcpHandler: (request: Request) => Promise<Response> = createMcpHandler(
  (server) => STUDIO_TOOLS.forEach((tool) => registerStudioTool(server, tool)),
  { serverInfo: { name: 'animastory', version: '0.1.0' }, instructions: INSTRUCTIONS, telemetry: false },
);
