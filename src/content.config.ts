import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

/* -------------------------------------------------------------------------- */
/* Shared primitives                                                          */
/* -------------------------------------------------------------------------- */

/** Lowercase, URL-safe identifier: `ospf-multi-area`, `ccna`, `tc-netem`. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slug = z.string().regex(SLUG, 'Must be lowercase letters, digits and single hyphens');
const nonEmpty = z.string().trim().min(1);
const httpUrl = z.url({ protocol: /^https?$/ });
const status = z.enum(['planned', 'in-progress', 'complete']);

/**
 * Attachment paths must stay inside the entry directory.
 * Existence is checked when attachments are published (Stage 4).
 */
const safeRelativePath = z
  .string()
  .trim()
  .min(1)
  .refine((p) => !p.startsWith('/') && !p.startsWith('~'), 'Must be a relative path')
  .refine((p) => !p.includes('\\'), 'Use forward slashes')
  .refine((p) => !/^[a-z][a-z0-9+.-]*:/i.test(p), 'Must be a local file, not a URL')
  .refine((p) => !p.split('/').includes('..'), 'Must not contain ".." segments');

const attachment = z.strictObject({
  name: nonEmpty,
  file: safeRelativePath,
});

/**
 * Loads `<collection>/<id>/index.md`. The ID is the directory name.
 * `_template.md` (and any `_`-prefixed file or folder) is never loaded.
 */
function entryLoader(base: string) {
  return glob({
    base,
    pattern: ['*/index.md', '!_*'],
    generateId: ({ entry }) => {
      const id = entry.split('/')[0];
      if (!SLUG.test(id)) {
        throw new Error(
          `Invalid entry directory "${id}" in ${base}: must be lowercase letters, digits and single hyphens.`,
        );
      }
      return id;
    },
  });
}

/** Parses a JSON array and fails the build on missing or duplicate `id`s. */
function uniqueIdArray(text: string) {
  const items: unknown = JSON.parse(text);
  if (!Array.isArray(items)) throw new Error('Expected a JSON array');
  const seen = new Set<string>();
  for (const item of items) {
    const id = (item as { id?: unknown })?.id;
    if (typeof id !== 'string' || id === '') throw new Error('Every item needs a string "id"');
    if (seen.has(id)) throw new Error(`Duplicate id "${id}"`);
    seen.add(id);
  }
  return items;
}

/** Loads a single JSON object as one entry with a fixed ID. */
function singleton(path: string, id: string) {
  return file(path, { parser: (text) => ({ [id]: JSON.parse(text) }) });
}

/* -------------------------------------------------------------------------- */
/* Markdown collections                                                       */
/* -------------------------------------------------------------------------- */

const projects = defineCollection({
  loader: entryLoader('./src/content/projects'),
  schema: z.strictObject({
    title: nonEmpty,
    summary: nonEmpty,
    category: z.enum(['network', 'linux', 'homelab', 'uni']),
    status,
    skills: z.array(slug),
    featured: z.boolean().default(false),
    draft: z.boolean().default(true),
    date: z.coerce.date(),
    repo: httpUrl.optional(),
    tags: z.array(nonEmpty).optional(),
    attachments: z.array(attachment).optional(),
  }),
});

const labs = defineCollection({
  loader: entryLoader('./src/content/labs'),
  schema: ({ image }) =>
    z.strictObject({
      title: nonEmpty,
      summary: nonEmpty,
      category: z.enum(['network', 'linux', 'automation', 'cloud', 'security', 'homelab', 'uni']),
      status,
      platform: z.enum([
        'packet-tracer',
        'cml',
        'gns3',
        'containerlab',
        'linux',
        'windows',
        'cloud',
        'other',
      ]),
      skills: z.array(slug),
      featured: z.boolean().default(false),
      draft: z.boolean().default(true),
      date: z.coerce.date(),
      tags: z.array(nonEmpty).optional(),
      topology: image().optional(),
      attachments: z.array(attachment).optional(),
      repo: httpUrl.optional(),
    }),
});

/* -------------------------------------------------------------------------- */
/* Structured data (src/data)                                                 */
/* -------------------------------------------------------------------------- */

const skills = defineCollection({
  loader: file('./src/data/skills.json', { parser: uniqueIdArray }),
  schema: z.strictObject({
    id: slug,
    name: nonEmpty,
    group: z.enum(['networking', 'linux', 'automation', 'cloud', 'tools']),
    /** Certification IDs from profile.json. Practical evidence comes from project/lab frontmatter. */
    evidence: z.array(slug),
  }),
});

const profile = defineCollection({
  loader: singleton('./src/data/profile.json', 'profile'),
  schema: z.strictObject({
    name: nonEmpty,
    location: nonEmpty,
    headline: nonEmpty,
    summary: nonEmpty,
    focus: z.array(nonEmpty),
    contact: z.strictObject({
      email: nonEmpty,
      github: nonEmpty,
      linkedin: nonEmpty,
    }),
    experience: z.array(
      z.strictObject({
        role: nonEmpty,
        organisation: nonEmpty,
        area: nonEmpty.optional(),
        start: nonEmpty,
        end: nonEmpty,
        current: z.boolean(),
      }),
    ),
    education: z.array(
      z.strictObject({
        institution: nonEmpty,
        program: nonEmpty,
        field: nonEmpty,
        expectedCompletion: nonEmpty,
        status: z.enum(['in-progress', 'complete']),
      }),
    ),
    certifications: z.array(
      z.strictObject({
        id: slug,
        name: nonEmpty,
        issuer: nonEmpty,
        status: z.enum(['earned', 'in-progress']),
        date: nonEmpty.optional(),
        credentialUrl: httpUrl.optional(),
      }),
    ),
  }),
});

const site = defineCollection({
  loader: singleton('./src/data/site.json', 'site'),
  schema: z.strictObject({
    title: nonEmpty,
    description: nonEmpty,
    nav: z.array(
      z.strictObject({
        label: nonEmpty,
        path: z.string().regex(/^\/[a-z0-9/-]*$/, 'Must be a root-relative path, e.g. /labs'),
      }),
    ),
  }),
});

const homelab = defineCollection({
  loader: singleton('./src/data/homelab.json', 'homelab'),
  schema: z.strictObject({
    overview: nonEmpty,
    topology: nonEmpty,
    hardware: z.array(
      z.strictObject({
        name: nonEmpty,
        role: nonEmpty,
        notes: nonEmpty.optional(),
      }),
    ),
    services: z.array(
      z.strictObject({
        name: nonEmpty,
        purpose: nonEmpty,
        notes: nonEmpty.optional(),
      }),
    ),
  }),
});

export const collections = { projects, labs, skills, profile, site, homelab };
