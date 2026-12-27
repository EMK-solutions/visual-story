/**
 * Every project font, declared once. Each package's CSS holds only `@font-face` rules (one per script, with `unicode-range`),
 * so the browser downloads a file only when the page draws that family in that script; Next serves the files itself, never Google.
 */
import '@fontsource-variable/inter';
import '@fontsource-variable/roboto';
import '@fontsource-variable/open-sans';
import '@fontsource-variable/source-sans-3';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/manrope';
import '@fontsource-variable/noto-sans';
import '@fontsource-variable/montserrat';
import '@fontsource-variable/nunito';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/lora';
import '@fontsource-variable/jetbrains-mono';
// Slanted letters, for a text the author makes italic (TE). Manrope has none: the browser slants its upright letters.
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/roboto/wght-italic.css';
import '@fontsource-variable/open-sans/wght-italic.css';
import '@fontsource-variable/source-sans-3/wght-italic.css';
import '@fontsource-variable/ibm-plex-sans/wght-italic.css';
import '@fontsource-variable/noto-sans/wght-italic.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import '@fontsource-variable/nunito/wght-italic.css';
import '@fontsource-variable/source-serif-4/wght-italic.css';
import '@fontsource-variable/lora/wght-italic.css';
import '@fontsource-variable/jetbrains-mono/wght-italic.css';
