/** Vite's `?raw` import: a file's text, used by tests that check docs against the engine. */
declare module '*.md?raw' {
  const content: string;
  export default content;
}
