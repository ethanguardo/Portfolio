/**
 * Central content retrieval and selection.
 *
 * Every page, listing, featured section, category page, skill-evidence lookup
 * and attachment step must go through these functions so that the draft
 * policy is applied in exactly one place.
 */
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { PREVIEW_DRAFTS } from 'astro:env/server';

export type Project = CollectionEntry<'projects'>;
export type Lab = CollectionEntry<'labs'>;
export type ContentEntry = Project | Lab;
export type Skill = CollectionEntry<'skills'>['data'];
export type Profile = CollectionEntry<'profile'>['data'];
export type Certification = Profile['certifications'][number];

/* -------------------------------------------------------------------------- */
/* Draft policy                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Drafts are visible only in the local dev server with PREVIEW_DRAFTS=true
 * (`npm run dev:drafts`). Builds never include drafts; the middleware fails a
 * build that is started with PREVIEW_DRAFTS=true.
 */
export const showDrafts: boolean = import.meta.env.DEV && PREVIEW_DRAFTS;

export function isVisible(entry: ContentEntry): boolean {
  return showDrafts || !entry.data.draft;
}

/* -------------------------------------------------------------------------- */
/* Sorting and filtering (pure, never mutate input)                           */
/* -------------------------------------------------------------------------- */

/** Newest first; identical dates are ordered by ID so output is deterministic. */
export function sortByDate<T extends ContentEntry>(entries: readonly T[]): T[] {
  return [...entries].sort(
    (a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id),
  );
}

export function filterByCategory<T extends ContentEntry>(entries: readonly T[], category: T['data']['category']): T[] {
  return entries.filter((e) => e.data.category === category);
}

export function filterBySkill<T extends ContentEntry>(entries: readonly T[], skillId: string): T[] {
  return entries.filter((e) => e.data.skills.includes(skillId));
}

/* -------------------------------------------------------------------------- */
/* Projects and labs                                                          */
/* -------------------------------------------------------------------------- */

export async function getProjects(): Promise<Project[]> {
  return sortByDate(await getCollection('projects', isVisible));
}

export async function getLabs(): Promise<Lab[]> {
  return sortByDate(await getCollection('labs', isVisible));
}

export async function getProject(id: string): Promise<Project | undefined> {
  const entry = await getEntry('projects', id);
  return entry && isVisible(entry) ? entry : undefined;
}

export async function getLab(id: string): Promise<Lab | undefined> {
  const entry = await getEntry('labs', id);
  return entry && isVisible(entry) ? entry : undefined;
}

export async function getFeaturedProjects(limit = 3): Promise<Project[]> {
  return (await getProjects()).filter((e) => e.data.featured).slice(0, limit);
}

export async function getFeaturedLabs(limit = 3): Promise<Lab[]> {
  return (await getLabs()).filter((e) => e.data.featured).slice(0, limit);
}

/* -------------------------------------------------------------------------- */
/* Evidence                                                                   */
/* -------------------------------------------------------------------------- */

const TODO = /\bTODO\b/;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;

export function containsTodo(text: string | undefined): boolean {
  return TODO.test((text ?? '').replace(HTML_COMMENT, ''));
}

/**
 * Substantive evidence: visible, not planned, and no TODO left in the
 * title, summary or body (HTML comments ignored).
 */
export function isSubstantive(entry: ContentEntry): boolean {
  return (
    isVisible(entry) &&
    entry.data.status !== 'planned' &&
    !containsTodo(entry.data.title) &&
    !containsTodo(entry.data.summary) &&
    !containsTodo(entry.body)
  );
}

export interface SkillEvidence {
  skill: Skill;
  projects: Project[];
  labs: Lab[];
  /** Earned certifications only. */
  certifications: Certification[];
  hasEvidence: boolean;
}

/**
 * Reverse-maps skills to evidence. Practical evidence is derived from
 * project/lab frontmatter; certification evidence comes from skills.json.
 */
export async function getSkillEvidence(): Promise<SkillEvidence[]> {
  const [skills, projects, labs, certifications] = await Promise.all([
    getSkills(),
    getProjects(),
    getLabs(),
    getCertifications(),
  ]);
  const evidenceProjects = projects.filter(isSubstantive);
  const evidenceLabs = labs.filter(isSubstantive);
  const earned = new Map(
    certifications.filter((c) => c.status === 'earned').map((c) => [c.id, c] as const),
  );

  return skills.map((skill) => {
    const certs = [...new Set(skill.evidence)]
      .map((id) => earned.get(id))
      .filter((c): c is Certification => c !== undefined);
    const p = filterBySkill(evidenceProjects, skill.id);
    const l = filterBySkill(evidenceLabs, skill.id);
    return {
      skill,
      projects: p,
      labs: l,
      certifications: certs,
      hasEvidence: p.length + l.length + certs.length > 0,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Structured data                                                            */
/* -------------------------------------------------------------------------- */

async function singleton<C extends 'profile' | 'site' | 'homelab'>(collection: C, id: string) {
  const entry = await getEntry(collection, id);
  if (!entry) throw new Error(`Missing data file for "${collection}" (src/data/${collection}.json)`);
  return entry.data as CollectionEntry<C>['data'];
}

export const getProfile = () => singleton('profile', 'profile');
export const getSite = () => singleton('site', 'site');
export const getHomelab = () => singleton('homelab', 'homelab');

export async function getSkills(): Promise<Skill[]> {
  return (await getCollection('skills')).map((e) => e.data);
}

export async function getCertifications(): Promise<Certification[]> {
  return (await getProfile()).certifications;
}
