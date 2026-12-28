/**
 * Runs content validation for every build, independent of which pages exist.
 * Middleware executes while each page is prerendered, so a thrown error
 * fails `astro build`. No code from this file is shipped to the browser.
 */
import { defineMiddleware } from 'astro:middleware';
import { PREVIEW_DRAFTS } from 'astro:env/server';
import { assertValidContent } from './lib/validation';

let validated: Promise<void> | undefined;

function validate(): Promise<void> {
  if (import.meta.env.PROD && PREVIEW_DRAFTS) {
    return Promise.reject(
      new Error('PREVIEW_DRAFTS=true is not allowed in builds. Use `npm run dev:drafts` for local draft preview.'),
    );
  }
  // Re-validate on every request in dev so edits are picked up; once per build otherwise.
  if (import.meta.env.DEV) return assertValidContent();
  return (validated ??= assertValidContent());
}

export const onRequest = defineMiddleware(async (_context, next) => {
  await validate();
  return next();
});
