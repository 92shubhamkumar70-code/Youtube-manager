import {
  DEMO_AGENT_BLUEPRINTS,
  DEMO_LEARNING_NOTES,
  DEMO_MILESTONES,
  DEMO_PROFILE,
  DEMO_PROJECTS,
  DEMO_RESEARCH_BRIEFS,
} from '../data/demoData';
import type {
  ChecklistItem,
  ContentProject,
  CreatorProfile,
  GrowthMilestone,
  LearningNote,
  ProductionStage,
  ResearchBrief,
  VideoFormat,
  WorkspaceState,
} from '../types/domain';

export const STORAGE_KEY = 'yt_ai_growth_partner_phase1_v1';
export const BACKUP_SCHEMA_VERSION = 1;

const VALID_FORMATS: VideoFormat[] = ['Long-form', 'Short', 'Live'];
const VALID_STAGES: ProductionStage[] = [
  'Idea',
  'Scripting',
  'Recording',
  'Editing',
  'Packaging',
  'Ready',
];
const VALID_TONES: Array<ContentProject['thumbTone']> = [
  'slate',
  'amber',
  'crimson',
  'steel',
];
const VALID_RESEARCH_CATEGORIES: Array<ResearchBrief['category']> = [
  'Tutorials',
  'Breakdowns',
  'Case Studies',
  'Shorts',
];
const VALID_DEMAND_LABELS: Array<ResearchBrief['demandLabel']> = [
  'High',
  'Medium',
  'Emerging',
];
const VALID_COMPETITION_LABELS: Array<ResearchBrief['competitionLabel']> = [
  'Low',
  'Moderate',
  'Competitive',
];
const VALID_LEARNING_CATEGORIES: Array<LearningNote['category']> = [
  'Hook Patterns',
  'Pacing',
  'Thumbnails',
  'Titles',
];

export interface LoadWorkspaceResult {
  state: WorkspaceState;
  warning: string | null;
  preserveRawStorage: boolean;
}

export interface SaveWorkspaceResult {
  ok: boolean;
  error: string | null;
}

export interface ImportSummary {
  projectsCount: number;
  researchBriefsCount: number;
  milestonesCount: number;
  learningNotesCount: number;
}

export type ImportValidationResult =
  | {
      ok: true;
      state: WorkspaceState;
      summary: ImportSummary;
      exportedAt: string | null;
    }
  | {
      ok: false;
      error: string;
    };

export interface WorkspaceBackupFile {
  schemaVersion: number;
  exportedAt: string;
  app: 'YouTube AI Growth Partner';
  workspace: WorkspaceState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && allowed.includes(value as T);
}

function isValidChecklistItem(value: unknown): value is ChecklistItem {
  return (
    isRecord(value) &&
    isString(value.id) &&
    value.id.trim().length > 0 &&
    isString(value.label) &&
    typeof value.done === 'boolean'
  );
}

function isValidProfile(value: unknown): value is CreatorProfile {
  return (
    isRecord(value) &&
    isString(value.displayName) &&
    isString(value.handle) &&
    isString(value.niche) &&
    isString(value.weeklyTarget) &&
    isString(value.audienceGoal) &&
    isString(value.avatarUrl)
  );
}

function isValidProject(value: unknown): value is ContentProject {
  return (
    isRecord(value) &&
    isString(value.id) &&
    value.id.trim().length > 0 &&
    isString(value.title) &&
    isString(value.alternateTitle) &&
    isOneOf(value.format, VALID_FORMATS) &&
    isOneOf(value.stage, VALID_STAGES) &&
    isString(value.pillar) &&
    isNullableString(value.scheduledDate) &&
    isString(value.targetDuration) &&
    (value.thumbnailUrl === undefined || isString(value.thumbnailUrl)) &&
    isOneOf(value.thumbTone, VALID_TONES) &&
    isString(value.hookDraft) &&
    isStringArray(value.outline) &&
    isString(value.thumbnailConcept) &&
    isString(value.descriptionDraft) &&
    isStringArray(value.chaptersDraft) &&
    isStringArray(value.tags) &&
    Array.isArray(value.productionChecklist) &&
    value.productionChecklist.every(isValidChecklistItem) &&
    Array.isArray(value.publishChecklist) &&
    value.publishChecklist.every(isValidChecklistItem) &&
    (value.isLocalDraft === undefined || typeof value.isLocalDraft === 'boolean')
  );
}

function isValidResearchBrief(value: unknown): value is ResearchBrief {
  return (
    isRecord(value) &&
    isString(value.id) &&
    value.id.trim().length > 0 &&
    isString(value.title) &&
    isOneOf(value.category, VALID_RESEARCH_CATEGORIES) &&
    isOneOf(value.demandLabel, VALID_DEMAND_LABELS) &&
    isOneOf(value.competitionLabel, VALID_COMPETITION_LABELS) &&
    isString(value.targetAudience) &&
    isString(value.angle) &&
    isStringArray(value.keywordHints) &&
    isString(value.notes) &&
    isString(value.savedAt) &&
    (value.isLocalDraft === undefined || typeof value.isLocalDraft === 'boolean')
  );
}

function isValidMilestone(value: unknown): value is GrowthMilestone {
  return (
    isRecord(value) &&
    isString(value.id) &&
    value.id.trim().length > 0 &&
    isString(value.phase) &&
    isString(value.title) &&
    isString(value.targetDate) &&
    isString(value.metricTarget) &&
    typeof value.done === 'boolean'
  );
}

function isValidLearningNote(value: unknown): value is LearningNote {
  return (
    isRecord(value) &&
    isString(value.id) &&
    value.id.trim().length > 0 &&
    isString(value.title) &&
    isOneOf(value.category, VALID_LEARNING_CATEGORIES) &&
    isString(value.observation) &&
    isString(value.evidenceContext) &&
    isString(value.createdAt) &&
    (value.isLocalDraft === undefined || typeof value.isLocalDraft === 'boolean')
  );
}

function isValidAgentPlans(value: unknown): value is Record<string, boolean> {
  if (!isRecord(value)) return false;
  return Object.values(value).every((entry) => typeof entry === 'boolean');
}

function sanitizeArray<T>(
  raw: unknown,
  validator: (item: unknown) => item is T,
  fallback: T[],
): { items: T[]; skipped: number; usedFallback: boolean } {
  if (!Array.isArray(raw)) {
    return { items: fallback, skipped: 0, usedFallback: true };
  }
  const items: T[] = [];
  let skipped = 0;
  for (const entry of raw) {
    if (validator(entry)) {
      items.push(entry);
    } else {
      skipped += 1;
    }
  }
  return { items, skipped, usedFallback: false };
}

/**
 * Local Phase 1 repository adapter.
 * Structured as a single boundary so Phase 2 can swap in a secure Node.js +
 * Supabase PostgreSQL API client without refactoring UI components.
 */
export function buildDefaultWorkspaceState(): WorkspaceState {
  const agentPlans: Record<string, boolean> = {};
  for (const agent of DEMO_AGENT_BLUEPRINTS) {
    agentPlans[agent.id] = agent.enabledInPlan;
  }

  return {
    profile: { ...DEMO_PROFILE },
    projects: DEMO_PROJECTS.map((p) => ({
      ...p,
      outline: [...p.outline],
      chaptersDraft: [...p.chaptersDraft],
      tags: [...p.tags],
      productionChecklist: p.productionChecklist.map((c) => ({ ...c })),
      publishChecklist: p.publishChecklist.map((c) => ({ ...c })),
    })),
    researchBriefs: DEMO_RESEARCH_BRIEFS.map((b) => ({
      ...b,
      keywordHints: [...b.keywordHints],
    })),
    milestones: DEMO_MILESTONES.map((m) => ({ ...m })),
    learningNotes: DEMO_LEARNING_NOTES.map((n) => ({ ...n })),
    agentPlans,
  };
}

export function loadWorkspaceState(): LoadWorkspaceResult {
  const defaults = buildDefaultWorkspaceState();
  let raw: string | null = null;

  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return {
      state: defaults,
      warning:
        'Browser local storage is unavailable. Changes will stay in memory for this session only.',
      preserveRawStorage: true,
    };
  }

  if (!raw) {
    return { state: defaults, warning: null, preserveRawStorage: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      state: defaults,
      warning:
        'Saved browser data could not be parsed as valid JSON. Your existing browser entry was left untouched so nothing is overwritten.',
      preserveRawStorage: true,
    };
  }

  if (!isRecord(parsed)) {
    return {
      state: defaults,
      warning:
        'Saved browser data format was unrecognized. Your existing browser entry was left untouched.',
      preserveRawStorage: true,
    };
  }

  const warnings: string[] = [];
  let preserveRawStorage = false;

  let profile = defaults.profile;
  if (isRecord(parsed.profile)) {
    profile = {
      displayName: isString(parsed.profile.displayName)
        ? parsed.profile.displayName
        : defaults.profile.displayName,
      handle: isString(parsed.profile.handle)
        ? parsed.profile.handle
        : defaults.profile.handle,
      niche: isString(parsed.profile.niche)
        ? parsed.profile.niche
        : defaults.profile.niche,
      weeklyTarget: isString(parsed.profile.weeklyTarget)
        ? parsed.profile.weeklyTarget
        : defaults.profile.weeklyTarget,
      audienceGoal: isString(parsed.profile.audienceGoal)
        ? parsed.profile.audienceGoal
        : defaults.profile.audienceGoal,
      avatarUrl: isString(parsed.profile.avatarUrl)
        ? parsed.profile.avatarUrl
        : defaults.profile.avatarUrl,
    };
    if (!isValidProfile(parsed.profile)) {
      warnings.push('Some profile fields were outdated and filled with defaults.');
      preserveRawStorage = true;
    }
  } else if (parsed.profile !== undefined) {
    warnings.push('Saved profile record was malformed; defaults shown.');
    preserveRawStorage = true;
  }

  const projectsResult = sanitizeArray(parsed.projects, isValidProject, defaults.projects);
  const briefsResult = sanitizeArray(
    parsed.researchBriefs,
    isValidResearchBrief,
    defaults.researchBriefs,
  );
  const milestonesResult = sanitizeArray(
    parsed.milestones,
    isValidMilestone,
    defaults.milestones,
  );
  const notesResult = sanitizeArray(
    parsed.learningNotes,
    isValidLearningNote,
    defaults.learningNotes,
  );

  const totalSkipped =
    projectsResult.skipped +
    briefsResult.skipped +
    milestonesResult.skipped +
    notesResult.skipped;

  if (totalSkipped > 0) {
    warnings.push(
      `${totalSkipped} invalid saved ${totalSkipped === 1 ? 'record was' : 'records were'} skipped. Valid records remain loaded, and raw browser storage was left untouched.`,
    );
    preserveRawStorage = true;
  }

  if (
    projectsResult.usedFallback ||
    briefsResult.usedFallback ||
    milestonesResult.usedFallback ||
    notesResult.usedFallback
  ) {
    warnings.push(
      'One or more saved workspace sections were missing or outdated and defaulted safely.',
    );
    preserveRawStorage = true;
  }

  let agentPlans = defaults.agentPlans;
  if (isValidAgentPlans(parsed.agentPlans)) {
    agentPlans = { ...defaults.agentPlans, ...parsed.agentPlans };
  } else if (parsed.agentPlans !== undefined) {
    warnings.push('Saved agent blueprint preferences were malformed; defaults shown.');
    preserveRawStorage = true;
  }

  return {
    state: {
      profile,
      projects: projectsResult.items,
      researchBriefs: briefsResult.items,
      milestones: milestonesResult.items,
      learningNotes: notesResult.items,
      agentPlans,
    },
    warning: warnings.length > 0 ? warnings.join(' ') : null,
    preserveRawStorage,
  };
}

export function saveWorkspaceState(state: WorkspaceState): SaveWorkspaceResult {
  try {
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true, error: null };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage quota reached. Export a JSON backup in Settings to avoid losing recent edits.'
        : 'Could not save changes to browser storage. Export a JSON backup in Settings before closing this tab.',
    };
  }
}

export function resetWorkspaceState(): {
  state: WorkspaceState;
  storageError: string | null;
} {
  let storageError: string | null = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    storageError = 'Could not clear previous browser storage entry.';
  }
  return { state: buildDefaultWorkspaceState(), storageError };
}

export function exportWorkspaceJson(state: WorkspaceState): string {
  const payload: WorkspaceBackupFile = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'YouTube AI Growth Partner',
    workspace: state,
  };
  return JSON.stringify(payload, null, 2);
}

export function validateImportedWorkspaceJson(rawText: string): ImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON. Your current workspace was not changed.',
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Backup file must contain a JSON object. Your current workspace was not changed.',
    };
  }

  let candidate: unknown = parsed;
  let exportedAt: string | null = null;

  if ('workspace' in parsed) {
    if (
      parsed.schemaVersion !== undefined &&
      parsed.schemaVersion !== BACKUP_SCHEMA_VERSION
    ) {
      return {
        ok: false,
        error: `Unsupported backup schema version (${String(parsed.schemaVersion)}). Expected version ${BACKUP_SCHEMA_VERSION}.`,
      };
    }
    if (isString(parsed.exportedAt)) {
      exportedAt = parsed.exportedAt;
    }
    candidate = parsed.workspace;
  }

  if (!isRecord(candidate)) {
    return {
      ok: false,
      error: 'Backup file is missing a valid workspace object.',
    };
  }

  if (!isValidProfile(candidate.profile)) {
    return {
      ok: false,
      error: 'Backup validation failed: creator profile is missing or invalid.',
    };
  }

  if (!Array.isArray(candidate.projects) || !candidate.projects.every(isValidProject)) {
    return {
      ok: false,
      error: 'Backup validation failed: projects list contains missing or invalid fields.',
    };
  }

  if (
    !Array.isArray(candidate.researchBriefs) ||
    !candidate.researchBriefs.every(isValidResearchBrief)
  ) {
    return {
      ok: false,
      error: 'Backup validation failed: research briefs contain missing or invalid fields.',
    };
  }

  if (
    !Array.isArray(candidate.milestones) ||
    !candidate.milestones.every(isValidMilestone)
  ) {
    return {
      ok: false,
      error: 'Backup validation failed: growth milestones contain missing or invalid fields.',
    };
  }

  if (
    !Array.isArray(candidate.learningNotes) ||
    !candidate.learningNotes.every(isValidLearningNote)
  ) {
    return {
      ok: false,
      error: 'Backup validation failed: learning notes contain missing or invalid fields.',
    };
  }

  if (!isValidAgentPlans(candidate.agentPlans)) {
    return {
      ok: false,
      error: 'Backup validation failed: agent blueprint preferences are invalid.',
    };
  }

  const defaults = buildDefaultWorkspaceState();
  const validatedState: WorkspaceState = {
    profile: candidate.profile,
    projects: candidate.projects,
    researchBriefs: candidate.researchBriefs,
    milestones: candidate.milestones,
    learningNotes: candidate.learningNotes,
    agentPlans: { ...defaults.agentPlans, ...candidate.agentPlans },
  };

  return {
    ok: true,
    state: validatedState,
    exportedAt,
    summary: {
      projectsCount: validatedState.projects.length,
      researchBriefsCount: validatedState.researchBriefs.length,
      milestonesCount: validatedState.milestones.length,
      learningNotesCount: validatedState.learningNotes.length,
    },
  };
}

export const FUTURE_BACKEND_SCHEMA = [
  {
    table: 'channels',
    purpose: 'Creator profile, niche positioning, cadence targets, and OAuth metadata ref',
    phase: 'Phase 2 · Supabase',
  },
  {
    table: 'videos',
    purpose: 'Synced YouTube catalog metadata, thumbnails, and duration',
    phase: 'Phase 2 · Supabase',
  },
  {
    table: 'daily_metrics',
    purpose: 'Time-series snapshots for views, watch hours, impressions, CTR, and subscribers',
    phase: 'Phase 2 · Supabase',
  },
  {
    table: 'research_briefs',
    purpose: 'Saved topic explorations, keyword clusters, and reference angles',
    phase: 'Phase 2 · Supabase',
  },
  {
    table: 'content_projects',
    purpose: 'End-to-end production pipeline, hooks, outlines, and publishing checklists',
    phase: 'Phase 2 · Supabase',
  },
  {
    table: 'agent_runs',
    purpose: 'Auditable outputs generated by creator workflow agents via Node.js backend',
    phase: 'Phase 3 · Node API',
  },
  {
    table: 'learning_notes',
    purpose: 'Post-publish retrospectives and reusable channel pattern library',
    phase: 'Phase 2 · Supabase',
  },
];
