/** Vite's `?raw` import: a file's text, used by tests that check docs against the engine. */
declare module '*.md?raw' {
  const content: string;
  export default content;
}

/** Vite's `import.meta.glob`: every matching file, used by tests that compile the committed scripts. */
interface ImportMeta {
  glob: (pattern: string, options: { eager: true; import: 'default' }) => Record<string, unknown>;
}
