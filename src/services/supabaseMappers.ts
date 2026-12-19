import type {
  ChecklistItem,
  ContentProject,
  CreatorProfile,
  GrowthMilestone,
  LearningNote,
  ProductionStage,
  ResearchBrief,
  VideoFormat,
} from '../types/domain';

// ============================================================================
// Database row & write-DTO types (aligned strictly to 0001_phase2_initial_schema.sql)
// NOTE: Write DTOs intentionally omit `id` and `owner_id`.
// - PostgreSQL generates UUID `id` via `gen_random_uuid()`.
// - PostgreSQL assigns `owner_id` via `default auth.uid()`.
// - Frontend string IDs are preserved strictly in `legacy_local_id`.
// ============================================================================

export type DbVideoFormat = 'long_form' | 'short' | 'live';
export type DbContentStage =
  | 'idea'
  | 'scripting'
  | 'recording'
  | 'editing'
  | 'packaging'
  | 'ready'
  | 'archived';
export type DbThumbTone = 'slate' | 'amber' | 'crimson' | 'steel';
export type DbResearchCategory = 'tutorials' | 'breakdowns' | 'case_studies' | 'shorts';
export type DbDemandLabel = 'high' | 'medium' | 'emerging';
export type DbCompetitionLabel = 'low' | 'moderate' | 'competitive';
export type DbLearningCategory = 'hook_patterns' | 'pacing' | 'thumbnails' | 'titles';

export interface DbCreatorProfileRow {
  id: string;
  owner_id: string;
  display_name: string;
  handle: string;
  niche: string;
  weekly_target: string;
  audience_goal: string;
  avatar_url: string | null;
  roadmap_milestones: unknown;
  agent_plans: unknown;
  created_at: string;
  updated_at: string;
}

export interface DbCreatorProfileInsert {
  display_name: string;
  handle: string;
  niche: string;
  weekly_target: string;
  audience_goal: string;
  avatar_url: string | null;
  roadmap_milestones?: GrowthMilestone[];
  agent_plans?: Record<string, boolean>;
}

export interface DbCreatorProfileUpdate {
  display_name: string;
  handle: string;
  niche: string;
  weekly_target: string;
  audience_goal: string;
  avatar_url: string | null;
}

export interface DbContentIdeaRow {
  id: string;
  owner_id: string;
  research_brief_id: string | null;
  title: string;
  alternate_title: string;
  format: string;
  stage: string;
  pillar: string;
  scheduled_date: string | null;
  target_duration: string;
  thumbnail_url: string | null;
  thumb_tone: string;
  hook_draft: string;
  outline: unknown;
  thumbnail_concept: string;
  description_draft: string;
  chapters_draft: unknown;
  tags: unknown;
  production_checklist: unknown;
  publish_checklist: unknown;
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbContentIdeaInsert {
  title: string;
  alternate_title: string;
  format: DbVideoFormat;
  stage: Exclude<DbContentStage, 'archived'>;
  pillar: string;
  scheduled_date: string | null;
  target_duration: string;
  thumbnail_url: string | null;
  thumb_tone: DbThumbTone;
  hook_draft: string;
  outline: string[];
  thumbnail_concept: string;
  description_draft: string;
  chapters_draft: string[];
  tags: string[];
  production_checklist: ChecklistItem[];
  publish_checklist: ChecklistItem[];
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
}

export type DbContentIdeaUpdate = Omit<DbContentIdeaInsert, 'legacy_local_id' | 'is_demo'>;

export interface DbResearchBriefRow {
  id: string;
  owner_id: string;
  title: string;
  category: string;
  demand_label: string;
  competition_label: string;
  target_audience: string;
  angle: string;
  keyword_hints: unknown;
  notes: string;
  saved_at: string;
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbResearchBriefInsert {
  title: string;
  category: DbResearchCategory;
  demand_label: DbDemandLabel;
  competition_label: DbCompetitionLabel;
  target_audience: string;
  angle: string;
  keyword_hints: string[];
  notes: string;
  saved_at: string;
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
}

export interface DbLearningNoteRow {
  id: string;
  owner_id: string;
  video_id: string | null;
  title: string;
  category: string;
  observation: string;
  evidence_context: string;
  note_date: string;
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbLearningNoteInsert {
  title: string;
  category: DbLearningCategory;
  observation: string;
  evidence_context: string;
  note_date: string;
  is_local_draft: boolean;
  is_demo: boolean;
  legacy_local_id: string | null;
}

export interface MappedRecord<T> {
  dbId: string;
  legacyLocalId: string | null;
  isDemo: boolean;
  data: T;
}

// ============================================================================
// Error & Primitive Validation Helpers
// ============================================================================

export class MapperValidationError extends Error {
  readonly code = 'VALIDATION_ERROR';
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = 'MapperValidationError';
    this.field = field;
  }
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Validates strict YYYY-MM-DD format AND confirms the calendar date exists
 * (e.g., rejects '2026-02-30' and '2026-13-01').
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function assertIsoDate(value: unknown, field: string): string {
  if (typeof value !== 'string' || !isValidIsoDate(value)) {
    throw new MapperValidationError(
      field,
      `Field "${field}" must be a valid calendar date in YYYY-MM-DD format.`,
    );
  }
  return value;
}

export function assertNullableIsoDate(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return assertIsoDate(value, field);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertRequiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new MapperValidationError(
      field,
      `Required field "${field}" must be a non-empty string.`,
    );
  }
  return value.trim();
}

function assertText(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new MapperValidationError(field, `Field "${field}" must be a string.`);
  }
  return value;
}

function assertOptionalNullableText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new MapperValidationError(
      field,
      `Field "${field}" must be a string or null.`,
    );
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assertStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
    throw new MapperValidationError(
      field,
      `Field "${field}" must be an array of strings.`,
    );
  }
  return [...value];
}

function assertLegacyLocalId(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new MapperValidationError(
      field,
      `Field "${field}" must be a non-empty string identifier to preserve legacy_local_id.`,
    );
  }
  return value.trim();
}

function assertRowUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !isUuid(value)) {
    throw new MapperValidationError(
      field,
      `Database field "${field}" must be a valid UUID string.`,
    );
  }
  return value;
}

// ============================================================================
// Bidirectional Enum Maps (Zero Silent Fallbacks)
// ============================================================================

const FORMAT_TO_DB: Record<VideoFormat, DbVideoFormat> = {
  'Long-form': 'long_form',
  Short: 'short',
  Live: 'live',
};

const DB_TO_FORMAT: Record<DbVideoFormat, VideoFormat> = {
  long_form: 'Long-form',
  short: 'Short',
  live: 'Live',
};

const STAGE_TO_DB: Record<ProductionStage, Exclude<DbContentStage, 'archived'>> = {
  Idea: 'idea',
  Scripting: 'scripting',
  Recording: 'recording',
  Editing: 'editing',
  Packaging: 'packaging',
  Ready: 'ready',
};

const DB_TO_STAGE: Record<Exclude<DbContentStage, 'archived'>, ProductionStage> = {
  idea: 'Idea',
  scripting: 'Scripting',
  recording: 'Recording',
  editing: 'Editing',
  packaging: 'Packaging',
  ready: 'Ready',
};

const THUMB_TONES: readonly DbThumbTone[] = ['slate', 'amber', 'crimson', 'steel'];

const RESEARCH_CATEGORY_TO_DB: Record<ResearchBrief['category'], DbResearchCategory> = {
  Tutorials: 'tutorials',
  Breakdowns: 'breakdowns',
  'Case Studies': 'case_studies',
  Shorts: 'shorts',
};

const DB_TO_RESEARCH_CATEGORY: Record<DbResearchCategory, ResearchBrief['category']> = {
  tutorials: 'Tutorials',
  breakdowns: 'Breakdowns',
  case_studies: 'Case Studies',
  shorts: 'Shorts',
};

const DEMAND_TO_DB: Record<ResearchBrief['demandLabel'], DbDemandLabel> = {
  High: 'high',
  Medium: 'medium',
  Emerging: 'emerging',
};

const DB_TO_DEMAND: Record<DbDemandLabel, ResearchBrief['demandLabel']> = {
  high: 'High',
  medium: 'Medium',
  emerging: 'Emerging',
};

const COMPETITION_TO_DB: Record<ResearchBrief['competitionLabel'], DbCompetitionLabel> = {
  Low: 'low',
  Moderate: 'moderate',
  Competitive: 'competitive',
};

const DB_TO_COMPETITION: Record<DbCompetitionLabel, ResearchBrief['competitionLabel']> = {
  low: 'Low',
  moderate: 'Moderate',
  competitive: 'Competitive',
};

const LEARNING_CATEGORY_TO_DB: Record<LearningNote['category'], DbLearningCategory> = {
  'Hook Patterns': 'hook_patterns',
  Pacing: 'pacing',
  Thumbnails: 'thumbnails',
  Titles: 'titles',
};

const DB_TO_LEARNING_CATEGORY: Record<DbLearningCategory, LearningNote['category']> = {
  hook_patterns: 'Hook Patterns',
  pacing: 'Pacing',
  thumbnails: 'Thumbnails',
  titles: 'Titles',
};

function mapEnum<K extends string, V extends string>(
  value: unknown,
  lookup: Record<K, V>,
  field: string,
): V {
  if (typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(lookup, value)) {
    const allowed = Object.keys(lookup).join(', ');
    throw new MapperValidationError(
      field,
      `Invalid value "${String(value)}" for "${field}". Allowed values: ${allowed}.`,
    );
  }
  return lookup[value as K];
}

export function mapVideoFormatToDb(value: VideoFormat): DbVideoFormat {
  return mapEnum(value, FORMAT_TO_DB, 'format');
}

export function mapDbVideoFormatToDomain(value: string): VideoFormat {
  return mapEnum(value, DB_TO_FORMAT, 'format');
}

export function mapProductionStageToDb(
  value: ProductionStage,
): Exclude<DbContentStage, 'archived'> {
  return mapEnum(value, STAGE_TO_DB, 'stage');
}

export function mapDbContentStageToDomain(value: string): ProductionStage {
  if (value === 'archived') {
    throw new MapperValidationError(
      'stage',
      'Database stage "archived" is not supported by frontend ProductionStage yet.',
    );
  }
  return mapEnum(value, DB_TO_STAGE, 'stage');
}

export function mapThumbTone(value: unknown): DbThumbTone {
  if (typeof value !== 'string' || !THUMB_TONES.includes(value as DbThumbTone)) {
    throw new MapperValidationError(
      'thumb_tone',
      `Invalid value "${String(value)}" for "thumb_tone". Allowed values: ${THUMB_TONES.join(', ')}.`,
    );
  }
  return value as DbThumbTone;
}

export function mapResearchCategoryToDb(
  value: ResearchBrief['category'],
): DbResearchCategory {
  return mapEnum(value, RESEARCH_CATEGORY_TO_DB, 'category');
}

export function mapDbResearchCategoryToDomain(
  value: string,
): ResearchBrief['category'] {
  return mapEnum(value, DB_TO_RESEARCH_CATEGORY, 'category');
}

export function mapDemandLabelToDb(
  value: ResearchBrief['demandLabel'],
): DbDemandLabel {
  return mapEnum(value, DEMAND_TO_DB, 'demand_label');
}

export function mapDbDemandLabelToDomain(value: string): ResearchBrief['demandLabel'] {
  return mapEnum(value, DB_TO_DEMAND, 'demand_label');
}

export function mapCompetitionLabelToDb(
  value: ResearchBrief['competitionLabel'],
): DbCompetitionLabel {
  return mapEnum(value, COMPETITION_TO_DB, 'competition_label');
}

export function mapDbCompetitionLabelToDomain(
  value: string,
): ResearchBrief['competitionLabel'] {
  return mapEnum(value, DB_TO_COMPETITION, 'competition_label');
}

export function mapLearningCategoryToDb(
  value: LearningNote['category'],
): DbLearningCategory {
  return mapEnum(value, LEARNING_CATEGORY_TO_DB, 'category');
}

export function mapDbLearningCategoryToDomain(
  value: string,
): LearningNote['category'] {
  return mapEnum(value, DB_TO_LEARNING_CATEGORY, 'category');
}

// ============================================================================
// JSONB Validators (Strict Array & Object Shapes)
// ============================================================================

export function validateChecklistArray(value: unknown, field: string): ChecklistItem[] {
  if (!Array.isArray(value)) {
    throw new MapperValidationError(
      field,
      `JSONB field "${field}" must be an array of checklist items.`,
    );
  }

  return value.map((item, index) => {
    if (!isPlainObject(item)) {
      throw new MapperValidationError(
        `${field}[${index}]`,
        `Checklist item at index ${index} in "${field}" must be an object.`,
      );
    }
    const id = assertRequiredText(item.id, `${field}[${index}].id`);
    const label = assertText(item.label, `${field}[${index}].label`);
    if (typeof item.done !== 'boolean') {
      throw new MapperValidationError(
        `${field}[${index}].done`,
        `Checklist item "${id}" in "${field}" must have a boolean "done" flag.`,
      );
    }
    return { id, label, done: item.done };
  });
}

export function validateMilestonesJsonb(
  value: unknown,
  field = 'roadmap_milestones',
): GrowthMilestone[] {
  if (!Array.isArray(value)) {
    throw new MapperValidationError(
      field,
      `JSONB field "${field}" must be an array of growth milestones.`,
    );
  }

  return value.map((item, index) => {
    if (!isPlainObject(item)) {
      throw new MapperValidationError(
        `${field}[${index}]`,
        `Milestone at index ${index} in "${field}" must be an object.`,
      );
    }
    const id = assertRequiredText(item.id, `${field}[${index}].id`);
    const phase = assertRequiredText(item.phase, `${field}[${index}].phase`);
    const title = assertRequiredText(item.title, `${field}[${index}].title`);
    const targetDate = assertIsoDate(
      item.targetDate,
      `${field}[${index}].targetDate`,
    );
    const metricTarget = assertText(
      item.metricTarget,
      `${field}[${index}].metricTarget`,
    );
    if (typeof item.done !== 'boolean') {
      throw new MapperValidationError(
        `${field}[${index}].done`,
        `Milestone "${id}" must have a boolean "done" flag.`,
      );
    }
    return { id, phase, title, targetDate, metricTarget, done: item.done };
  });
}

export function validateAgentPlansJsonb(
  value: unknown,
  field = 'agent_plans',
): Record<string, boolean> {
  if (!isPlainObject(value)) {
    throw new MapperValidationError(
      field,
      `JSONB field "${field}" must be a plain object mapping agent IDs to booleans.`,
    );
  }

  const result: Record<string, boolean> = {};
  for (const [key, enabled] of Object.entries(value)) {
    if (key.trim().length === 0) {
      throw new MapperValidationError(
        field,
        `JSONB field "${field}" contains an empty agent ID key.`,
      );
    }
    if (typeof enabled !== 'boolean') {
      throw new MapperValidationError(
        `${field}.${key}`,
        `Agent plan value for "${key}" in "${field}" must be a boolean.`,
      );
    }
    result[key] = enabled;
  }
  return result;
}

// ============================================================================
// CreatorProfile + roadmap_milestones + agent_plans ↔ public.creator_profiles
// ============================================================================

export function toCreatorProfileUpdate(profile: CreatorProfile): DbCreatorProfileUpdate {
  if (!isPlainObject(profile)) {
    throw new MapperValidationError('profile', 'Creator profile must be an object.');
  }

  return {
    display_name: assertRequiredText(profile.displayName, 'profile.displayName'),
    handle: assertText(profile.handle, 'profile.handle'),
    niche: assertText(profile.niche, 'profile.niche'),
    weekly_target: assertText(profile.weeklyTarget, 'profile.weeklyTarget'),
    audience_goal: assertText(profile.audienceGoal, 'profile.audienceGoal'),
    avatar_url: assertOptionalNullableText(profile.avatarUrl, 'profile.avatarUrl'),
  };
}

export function toCreatorProfileInsert(
  profile: CreatorProfile,
  options?: {
    milestones?: GrowthMilestone[];
    agentPlans?: Record<string, boolean>;
  },
): DbCreatorProfileInsert {
  const base = toCreatorProfileUpdate(profile);
  const payload: DbCreatorProfileInsert = { ...base };

  if (options?.milestones !== undefined) {
    payload.roadmap_milestones = validateMilestonesJsonb(options.milestones);
  }
  if (options?.agentPlans !== undefined) {
    payload.agent_plans = validateAgentPlansJsonb(options.agentPlans);
  }

  return payload;
}

export interface MappedCreatorProfileBundle {
  dbId: string;
  profile: CreatorProfile;
  milestones: GrowthMilestone[];
  agentPlans: Record<string, boolean>;
}

export function fromDbCreatorProfileRow(
  row: DbCreatorProfileRow,
): MappedCreatorProfileBundle {
  if (!isPlainObject(row)) {
    throw new MapperValidationError(
      'creator_profiles',
      'Database creator profile row must be an object.',
    );
  }

  return {
    dbId: assertRowUuid(row.id, 'creator_profiles.id'),
    profile: {
      displayName: assertRequiredText(row.display_name, 'creator_profiles.display_name'),
      handle: assertText(row.handle, 'creator_profiles.handle'),
      niche: assertText(row.niche, 'creator_profiles.niche'),
      weeklyTarget: assertText(row.weekly_target, 'creator_profiles.weekly_target'),
      audienceGoal: assertText(row.audience_goal, 'creator_profiles.audience_goal'),
      avatarUrl:
        row.avatar_url === null
          ? ''
          : assertText(row.avatar_url, 'creator_profiles.avatar_url'),
    },
    milestones: validateMilestonesJsonb(
      row.roadmap_milestones,
      'creator_profiles.roadmap_milestones',
    ),
    agentPlans: validateAgentPlansJsonb(
      row.agent_plans,
      'creator_profiles.agent_plans',
    ),
  };
}

// ============================================================================
// ContentProject ↔ public.content_ideas
// ============================================================================

export function toContentIdeaInsert(
  project: ContentProject,
  options?: { preserveLegacyLocalId?: boolean },
): DbContentIdeaInsert {
  if (!isPlainObject(project)) {
    throw new MapperValidationError('project', 'Content project must be an object.');
  }

  const preserveLegacyId = options?.preserveLegacyLocalId ?? true;
  const legacyLocalId = preserveLegacyId
    ? assertLegacyLocalId(project.id, 'project.id')
    : null;

  if (project.isLocalDraft !== undefined && typeof project.isLocalDraft !== 'boolean') {
    throw new MapperValidationError(
      'project.isLocalDraft',
      'Field "project.isLocalDraft" must be a boolean when provided.',
    );
  }

  return {
    title: assertRequiredText(project.title, 'project.title'),
    alternate_title: assertText(project.alternateTitle, 'project.alternateTitle'),
    format: mapVideoFormatToDb(project.format),
    stage: mapProductionStageToDb(project.stage),
    pillar: assertText(project.pillar, 'project.pillar'),
    scheduled_date: assertNullableIsoDate(
      project.scheduledDate,
      'project.scheduledDate',
    ),
    target_duration: assertText(project.targetDuration, 'project.targetDuration'),
    thumbnail_url: assertOptionalNullableText(
      project.thumbnailUrl,
      'project.thumbnailUrl',
    ),
    thumb_tone: mapThumbTone(project.thumbTone),
    hook_draft: assertText(project.hookDraft, 'project.hookDraft'),
    outline: assertStringArray(project.outline, 'project.outline'),
    thumbnail_concept: assertText(
      project.thumbnailConcept,
      'project.thumbnailConcept',
    ),
    description_draft: assertText(
      project.descriptionDraft,
      'project.descriptionDraft',
    ),
    chapters_draft: assertStringArray(project.chaptersDraft, 'project.chaptersDraft'),
    tags: assertStringArray(project.tags, 'project.tags'),
    production_checklist: validateChecklistArray(
      project.productionChecklist,
      'project.productionChecklist',
    ),
    publish_checklist: validateChecklistArray(
      project.publishChecklist,
      'project.publishChecklist',
    ),
    is_local_draft: Boolean(project.isLocalDraft),
    is_demo: false,
    legacy_local_id: legacyLocalId,
  };
}

export function toContentIdeaUpdate(project: ContentProject): DbContentIdeaUpdate {
  const { legacy_local_id: _legacy, is_demo: _demo, ...updatable } =
    toContentIdeaInsert(project, { preserveLegacyLocalId: false });
  return updatable;
}

export function fromDbContentIdeaRow(
  row: DbContentIdeaRow,
): MappedRecord<ContentProject> {
  if (!isPlainObject(row)) {
    throw new MapperValidationError(
      'content_ideas',
      'Database content idea row must be an object.',
    );
  }

  const dbId = assertRowUuid(row.id, 'content_ideas.id');
  const legacyLocalId = assertOptionalNullableText(
    row.legacy_local_id,
    'content_ideas.legacy_local_id',
  );
  const thumbnailUrl = assertOptionalNullableText(
    row.thumbnail_url,
    'content_ideas.thumbnail_url',
  );

  const data: ContentProject = {
    id: dbId,
    title: assertRequiredText(row.title, 'content_ideas.title'),
    alternateTitle: assertText(row.alternate_title, 'content_ideas.alternate_title'),
    format: mapDbVideoFormatToDomain(row.format),
    stage: mapDbContentStageToDomain(row.stage),
    pillar: assertText(row.pillar, 'content_ideas.pillar'),
    scheduledDate: assertNullableIsoDate(
      row.scheduled_date,
      'content_ideas.scheduled_date',
    ),
    targetDuration: assertText(row.target_duration, 'content_ideas.target_duration'),
    thumbTone: mapThumbTone(row.thumb_tone),
    hookDraft: assertText(row.hook_draft, 'content_ideas.hook_draft'),
    outline: assertStringArray(row.outline, 'content_ideas.outline'),
    thumbnailConcept: assertText(
      row.thumbnail_concept,
      'content_ideas.thumbnail_concept',
    ),
    descriptionDraft: assertText(
      row.description_draft,
      'content_ideas.description_draft',
    ),
    chaptersDraft: assertStringArray(row.chapters_draft, 'content_ideas.chapters_draft'),
    tags: assertStringArray(row.tags, 'content_ideas.tags'),
    productionChecklist: validateChecklistArray(
      row.production_checklist,
      'content_ideas.production_checklist',
    ),
    publishChecklist: validateChecklistArray(
      row.publish_checklist,
      'content_ideas.publish_checklist',
    ),
    isLocalDraft: Boolean(row.is_local_draft),
    ...(thumbnailUrl !== null ? { thumbnailUrl } : {}),
  };

  return {
    dbId,
    legacyLocalId,
    isDemo: Boolean(row.is_demo),
    data,
  };
}

// ============================================================================
// ResearchBrief ↔ public.research_briefs
// ============================================================================

export function toResearchBriefInsert(
  brief: ResearchBrief,
  options?: { preserveLegacyLocalId?: boolean },
): DbResearchBriefInsert {
  if (!isPlainObject(brief)) {
    throw new MapperValidationError('brief', 'Research brief must be an object.');
  }

  const preserveLegacyId = options?.preserveLegacyLocalId ?? true;
  const legacyLocalId = preserveLegacyId
    ? assertLegacyLocalId(brief.id, 'brief.id')
    : null;

  if (brief.isLocalDraft !== undefined && typeof brief.isLocalDraft !== 'boolean') {
    throw new MapperValidationError(
      'brief.isLocalDraft',
      'Field "brief.isLocalDraft" must be a boolean when provided.',
    );
  }

  return {
    title: assertRequiredText(brief.title, 'brief.title'),
    category: mapResearchCategoryToDb(brief.category),
    demand_label: mapDemandLabelToDb(brief.demandLabel),
    competition_label: mapCompetitionLabelToDb(brief.competitionLabel),
    target_audience: assertText(brief.targetAudience, 'brief.targetAudience'),
    angle: assertText(brief.angle, 'brief.angle'),
    keyword_hints: assertStringArray(brief.keywordHints, 'brief.keywordHints'),
    notes: assertText(brief.notes, 'brief.notes'),
    saved_at: assertIsoDate(brief.savedAt, 'brief.savedAt'),
    is_local_draft: Boolean(brief.isLocalDraft),
    is_demo: false,
    legacy_local_id: legacyLocalId,
  };
}

export function fromDbResearchBriefRow(
  row: DbResearchBriefRow,
): MappedRecord<ResearchBrief> {
  if (!isPlainObject(row)) {
    throw new MapperValidationError(
      'research_briefs',
      'Database research brief row must be an object.',
    );
  }

  const dbId = assertRowUuid(row.id, 'research_briefs.id');
  const legacyLocalId = assertOptionalNullableText(
    row.legacy_local_id,
    'research_briefs.legacy_local_id',
  );

  const data: ResearchBrief = {
    id: dbId,
    title: assertRequiredText(row.title, 'research_briefs.title'),
    category: mapDbResearchCategoryToDomain(row.category),
    demandLabel: mapDbDemandLabelToDomain(row.demand_label),
    competitionLabel: mapDbCompetitionLabelToDomain(row.competition_label),
    targetAudience: assertText(row.target_audience, 'research_briefs.target_audience'),
    angle: assertText(row.angle, 'research_briefs.angle'),
    keywordHints: assertStringArray(row.keyword_hints, 'research_briefs.keyword_hints'),
    notes: assertText(row.notes, 'research_briefs.notes'),
    savedAt: assertIsoDate(row.saved_at, 'research_briefs.saved_at'),
    isLocalDraft: Boolean(row.is_local_draft),
  };

  return {
    dbId,
    legacyLocalId,
    isDemo: Boolean(row.is_demo),
    data,
  };
}

// ============================================================================
// LearningNote ↔ public.learning_notes (createdAt ↔ note_date)
// ============================================================================

export function toLearningNoteInsert(
  note: LearningNote,
  options?: { preserveLegacyLocalId?: boolean },
): DbLearningNoteInsert {
  if (!isPlainObject(note)) {
    throw new MapperValidationError('note', 'Learning note must be an object.');
  }

  const preserveLegacyId = options?.preserveLegacyLocalId ?? true;
  const legacyLocalId = preserveLegacyId
    ? assertLegacyLocalId(note.id, 'note.id')
    : null;

  if (note.isLocalDraft !== undefined && typeof note.isLocalDraft !== 'boolean') {
    throw new MapperValidationError(
      'note.isLocalDraft',
      'Field "note.isLocalDraft" must be a boolean when provided.',
    );
  }

  return {
    title: assertRequiredText(note.title, 'note.title'),
    category: mapLearningCategoryToDb(note.category),
    observation: assertText(note.observation, 'note.observation'),
    evidence_context: assertText(note.evidenceContext, 'note.evidenceContext'),
    note_date: assertIsoDate(note.createdAt, 'note.createdAt'),
    is_local_draft: Boolean(note.isLocalDraft),
    is_demo: false,
    legacy_local_id: legacyLocalId,
  };
}

export function fromDbLearningNoteRow(
  row: DbLearningNoteRow,
): MappedRecord<LearningNote> {
  if (!isPlainObject(row)) {
    throw new MapperValidationError(
      'learning_notes',
      'Database learning note row must be an object.',
    );
  }

  const dbId = assertRowUuid(row.id, 'learning_notes.id');
  const legacyLocalId = assertOptionalNullableText(
    row.legacy_local_id,
    'learning_notes.legacy_local_id',
  );

  const data: LearningNote = {
    id: dbId,
    title: assertRequiredText(row.title, 'learning_notes.title'),
    category: mapDbLearningCategoryToDomain(row.category),
    observation: assertText(row.observation, 'learning_notes.observation'),
    evidenceContext: assertText(
      row.evidence_context,
      'learning_notes.evidence_context',
    ),
    createdAt: assertIsoDate(row.note_date, 'learning_notes.note_date'),
    isLocalDraft: Boolean(row.is_local_draft),
  };

  return {
    dbId,
    legacyLocalId,
    isDemo: Boolean(row.is_demo),
    data,
  };
}
