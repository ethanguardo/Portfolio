import { defineConfig } from 'astro/config';

// `site` is intentionally omitted until a deployment URL is chosen.
// BASE_PATH allows hosting under a sub-path (e.g. GitHub Pages project sites).
export default defineConfig({
  output: 'static',
  base: process.env.BASE_PATH ?? '/',
});
