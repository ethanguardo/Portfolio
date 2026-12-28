import { defineConfig, envField } from 'astro/config';

// `site` is intentionally omitted until a deployment URL is chosen.
// BASE_PATH allows hosting under a sub-path (e.g. GitHub Pages project sites).
export default defineConfig({
  output: 'static',
  base: process.env.BASE_PATH ?? '/',
  env: {
    schema: {
      // Only the exact strings "true" / "false" are accepted; anything else fails.
      // Drafts are shown only under `astro dev` (see src/lib/content.ts).
      PREVIEW_DRAFTS: envField.boolean({ context: 'server', access: 'public', default: false }),
    },
  },
});
