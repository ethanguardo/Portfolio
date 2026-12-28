/**
 * Cross-reference validation. Per-file validation (types, enums, IDs, paths)
 * is handled by the schemas in src/content.config.ts; this module checks
 * relationships between files. It validates ALL entries, including drafts.
 */
import { getCollection } from 'astro:content';
import { containsTodo, getProfile, type Certification, type ContentEntry, type Skill } from './content';

export interface ValidationInput {
  projects: readonly ContentEntry[];
  labs: readonly ContentEntry[];
  skills: readonly Skill[];
  certifications: readonly Certification[];
}

export interface ValidationError {
  file: string;
  id: string;
  message: string;
}

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of values) (seen.has(v) ? dupes : seen).add(v);
  return [...dupes];
}

export function validateContent(input: ValidationInput): ValidationError[] {
  const errors: ValidationError[] = [];
  const skillIds = new Set(input.skills.map((s) => s.id));
  const certById = new Map(input.certifications.map((c) => [c.id, c] as const));
  const profileFile = 'src/data/profile.json';
  const skillsFile = 'src/data/skills.json';

  // Certifications
  for (const id of duplicates(input.certifications.map((c) => c.id))) {
    errors.push({ file: profileFile, id, message: `Duplicate certification id "${id}"` });
  }

  // Skill certification evidence
  for (const skill of input.skills) {
    for (const ref of duplicates(skill.evidence)) {
      errors.push({ file: skillsFile, id: skill.id, message: `Certification "${ref}" listed more than once in evidence` });
    }
    for (const ref of new Set(skill.evidence)) {
      const cert = certById.get(ref);
      if (!cert) {
        errors.push({ file: skillsFile, id: skill.id, message: `Unknown certification "${ref}" in evidence (not in ${profileFile})` });
      } else if (cert.status !== 'earned') {
        errors.push({ file: skillsFile, id: skill.id, message: `Certification "${ref}" is ${cert.status}, only earned certifications can be evidence` });
      }
    }
  }

  // Projects and labs
  for (const entry of [...input.projects, ...input.labs]) {
    const file = entry.filePath ?? `${entry.collection}/${entry.id}`;
    const id = `${entry.collection}/${entry.id}`;
    for (const ref of duplicates(entry.data.skills)) {
      errors.push({ file, id, message: `Skill "${ref}" listed more than once` });
    }
    for (const ref of new Set(entry.data.skills)) {
      if (!skillIds.has(ref)) {
        errors.push({ file, id, message: `Unknown skill "${ref}" (add it to ${skillsFile} or fix the ID)` });
      }
    }
    if (!entry.data.draft) {
      if (containsTodo(entry.data.title)) errors.push({ file, id, message: 'Published entry has TODO in its title' });
      if (containsTodo(entry.data.summary)) errors.push({ file, id, message: 'Published entry has TODO in its summary' });
    }
  }

  return errors;
}

export function formatErrors(errors: readonly ValidationError[]): string {
  return [
    `Content validation failed with ${errors.length} error(s):`,
    ...errors.map((e) => `  - ${e.file} · ${e.id} · ${e.message}`),
  ].join('\n');
}

/** Loads all content (including drafts) and throws if any relationship is invalid. */
export async function assertValidContent(): Promise<void> {
  const [projects, labs, skills, profile] = await Promise.all([
    getCollection('projects'),
    getCollection('labs'),
    getCollection('skills'),
    getProfile(),
  ]);
  const errors = validateContent({
    projects,
    labs,
    skills: skills.map((s) => s.data),
    certifications: profile.certifications,
  });
  if (errors.length > 0) throw new Error(formatErrors(errors));
}
