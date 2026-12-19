import type { SupabaseClient } from '@supabase/supabase-js';
import { initSupabaseClient } from '../lib/supabase';
import type {
  ContentProject,
  CreatorProfile,
  GrowthMilestone,
  LearningNote,
  ResearchBrief,
  WorkspaceState,
} from '../types/domain';
import {
  fromDbContentIdeaRow,
  fromDbCreatorProfileRow,
  fromDbLearningNoteRow,
  fromDbResearchBriefRow,
  isUuid,
  MapperValidationError,
  toContentIdeaInsert,
  toContentIdeaUpdate,
  toCreatorProfileInsert,
  toCreatorProfileUpdate,
  toLearningNoteInsert,
  toResearchBriefInsert,
  validateAgentPlansJsonb,
  validateMilestonesJsonb,
  type DbContentIdeaRow,
  type DbCreatorProfileRow,
  type DbLearningNoteRow,
  type DbResearchBriefRow,
  type MappedRecord,
} from './supabaseMappers';

export type RepositoryErrorCategory =
  | 'auth'
  | 'rls'
  | 'validation'
  | 'conflict'
  | 'network'
  | 'unknown';

export interface RepositoryError {
  category: RepositoryErrorCategory;
  message: string;
  code?: string;
  entity?: string;
  field?: string;
  recordId?: string;
}

export type RepositoryResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: RepositoryError };

export interface EntityImportCounts {
  imported: number;
  skipped: number;
  failed: number;
}

export interface ImportWorkspaceReport {
  ok: boolean;
  totals: EntityImportCounts;
  profile: EntityImportCounts;
  researchBriefs: EntityImportCounts;
  projects: EntityImportCounts;
  learningNotes: EntityImportCounts;
  errors: RepositoryError[];
}

export interface RemoteWorkspaceData {
  hasRemoteProfile: boolean;
  hasAnyRemoteData: boolean;
  profile: CreatorProfile | null;
  milestones: GrowthMilestone[];
  agentPlans: Record<string, boolean>;
  projects: ContentProject[];
  researchBriefs: ResearchBrief[];
  learningNotes: LearningNote[];
  idMaps: {
    projects: Record<string, string>;
    researchBriefs: Record<string, string>;
    learningNotes: Record<string, string>;
  };
  warnings: RepositoryError[];
}

export type SupabaseClientProvider = () => Promise<SupabaseClient>;

interface ErrorLike {
  code?: unknown;
  status?: unknown;
  message?: unknown;
  name?: unknown;
}

function sanitizeMessage(raw: string): string {
  // Never leak bearer tokens, JWTs, or secret keys in surfaced errors.
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '[redacted-jwt]')
    .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, '[redacted-key]')
    .slice(0, 320);
}

function extractErrorMeta(err: unknown): {
  code?: string;
  status?: number;
  message: string;
  name?: string;
} {
  if (typeof err === 'object' && err !== null) {
    const e = err as ErrorLike;
    return {
      code: typeof e.code === 'string' ? e.code : undefined,
      status: typeof e.status === 'number' ? e.status : undefined,
      message: typeof e.message === 'string' ? sanitizeMessage(e.message) : '',
      name: typeof e.name === 'string' ? e.name : undefined,
    };
  }
  if (typeof err === 'string') {
    return { message: sanitizeMessage(err) };
  }
  return { message: 'Unexpected error.' };
}

export function classifyRepositoryError(
  err: unknown,
  context?: { entity?: string; recordId?: string },
): RepositoryError {
  if (err instanceof MapperValidationError) {
    return {
      category: 'validation',
      message: sanitizeMessage(err.message),
      code: err.code,
      field: err.field,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  const meta = extractErrorMeta(err);
  const lower = meta.message.toLowerCase();

  // PostgreSQL / PostgREST explicit codes take precedence.
  if (meta.code === '23505' || meta.status === 409) {
    return {
      category: 'conflict',
      message: meta.message || 'A record with the same identifier already exists.',
      code: meta.code,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  if (
    meta.code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      category: 'rls',
      message:
        'Access denied by database security policy. Confirm you are signed in as the record owner.',
      code: meta.code,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  if (
    meta.status === 401 ||
    meta.code === 'PGRST301' ||
    meta.code === 'PGRST302' ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('not authenticated') ||
    lower.includes('auth session missing')
  ) {
    return {
      category: 'auth',
      message: 'Authentication session is missing or expired. Please sign in again.',
      code: meta.code,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  if (
    meta.code === '22007' ||
    meta.code === '22P02' ||
    meta.code === '23502' ||
    meta.code === '23503' ||
    meta.code === '23514' ||
    meta.code === '42P10'
  ) {
    return {
      category: 'validation',
      message: meta.message || 'Data failed database validation constraints.',
      code: meta.code,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  if (
    meta.status === 502 ||
    meta.status === 503 ||
    meta.status === 504 ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('timeout')
  ) {
    return {
      category: 'network',
      message: 'Network error while reaching Supabase. Check your connection and retry.',
      code: meta.code,
      entity: context?.entity,
      recordId: context?.recordId,
    };
  }

  return {
    category: 'unknown',
    message: meta.message || 'An unexpected database error occurred.',
    code: meta.code,
    entity: context?.entity,
    recordId: context?.recordId,
  };
}

function isDuplicateError(err: unknown): boolean {
  const meta = extractErrorMeta(err);
  return meta.code === '23505' || meta.status === 409;
}

function emptyCounts(): EntityImportCounts {
  return { imported: 0, skipped: 0, failed: 0 };
}

function sumCounts(...parts: EntityImportCounts[]): EntityImportCounts {
  return parts.reduce(
    (acc, cur) => ({
      imported: acc.imported + cur.imported,
      skipped: acc.skipped + cur.skipped,
      failed: acc.failed + cur.failed,
    }),
    emptyCounts(),
  );
}

function assertNonEmptyId(id: string, entity: string): string {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new MapperValidationError(
      `${entity}.id`,
      `A non-empty identifier is required for ${entity}.`,
    );
  }
  return id.trim();
}

function resolveIdFilter(id: string): { column: 'id' | 'legacy_local_id'; value: string } {
  return isUuid(id)
    ? { column: 'id', value: id }
    : { column: 'legacy_local_id', value: id };
}

/**
 * Factory for creating the authenticated Supabase workspace repository.
 * Defaults to the project's existing initSupabaseClient() runtime bootstrap.
 */
export function createSupabaseWorkspaceRepository(
  clientProvider: SupabaseClientProvider = initSupabaseClient,
) {
  async function requireAuthenticatedClient(): Promise<
    RepositoryResult<{ client: SupabaseClient; userId: string }>
  > {
    let client: SupabaseClient;
    try {
      client = await clientProvider();
    } catch (err) {
      return { ok: false, error: classifyRepositoryError(err, { entity: 'auth' }) };
    }

    try {
      const { data, error } = await client.auth.getUser();
      if (error) {
        const classified = classifyRepositoryError(error, { entity: 'auth' });
        if (classified.category === 'network') {
          return { ok: false, error: classified };
        }
        return {
          ok: false,
          error: {
            category: 'auth',
            message: 'Authentication required. Please sign in to access your workspace.',
            code: classified.code,
            entity: 'auth',
          },
        };
      }

      const userId = data?.user?.id;
      if (typeof userId !== 'string' || !isUuid(userId)) {
        return {
          ok: false,
          error: {
            category: 'auth',
            message: 'Authentication required. Please sign in to access your workspace.',
            entity: 'auth',
          },
        };
      }

      return { ok: true, data: { client, userId } };
    } catch (err) {
      return { ok: false, error: classifyRepositoryError(err, { entity: 'auth' }) };
    }
  }

  async function fetchExistingLegacyIds(
    client: SupabaseClient,
    table: 'research_briefs' | 'content_ideas' | 'learning_notes',
  ): Promise<RepositoryResult<Set<string>>> {
    try {
      const { data, error } = await client
        .from(table)
        .select('legacy_local_id')
        .not('legacy_local_id', 'is', null);

      if (error) {
        return { ok: false, error: classifyRepositoryError(error, { entity: table }) };
      }

      const existing = new Set<string>();
      for (const row of (data ?? []) as Array<{ legacy_local_id?: unknown }>) {
        if (typeof row.legacy_local_id === 'string' && row.legacy_local_id.trim()) {
          existing.add(row.legacy_local_id.trim());
        }
      }
      return { ok: true, data: existing };
    } catch (err) {
      return { ok: false, error: classifyRepositoryError(err, { entity: table }) };
    }
  }

  async function loadRemoteWorkspace(): Promise<RepositoryResult<RemoteWorkspaceData>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    try {
      const [profileRes, briefsRes, ideasRes, notesRes] = await Promise.all([
        client.from('creator_profiles').select('*').maybeSingle(),
        client.from('research_briefs').select('*').order('saved_at', { ascending: false }),
        client.from('content_ideas').select('*').order('created_at', { ascending: false }),
        client.from('learning_notes').select('*').order('note_date', { ascending: false }),
      ]);

      if (profileRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(profileRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }
      if (briefsRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(briefsRes.error, { entity: 'research_briefs' }),
        };
      }
      if (ideasRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(ideasRes.error, { entity: 'content_ideas' }),
        };
      }
      if (notesRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(notesRes.error, { entity: 'learning_notes' }),
        };
      }

      const warnings: RepositoryError[] = [];

      let profile: CreatorProfile | null = null;
      let milestones: GrowthMilestone[] = [];
      let agentPlans: Record<string, boolean> = {};
      let hasRemoteProfile = false;

      if (profileRes.data) {
        try {
          const mappedProfile = fromDbCreatorProfileRow(
            profileRes.data as DbCreatorProfileRow,
          );
          hasRemoteProfile = true;
          profile = mappedProfile.profile;
          milestones = mappedProfile.milestones;
          agentPlans = mappedProfile.agentPlans;
        } catch (err) {
          warnings.push(
            classifyRepositoryError(err, { entity: 'creator_profiles' }),
          );
        }
      }

      const researchBriefs: ResearchBrief[] = [];
      const briefIdMap: Record<string, string> = {};
      for (const raw of (briefsRes.data ?? []) as DbResearchBriefRow[]) {
        try {
          const mapped = fromDbResearchBriefRow(raw);
          researchBriefs.push(mapped.data);
          if (mapped.legacyLocalId) {
            briefIdMap[mapped.legacyLocalId] = mapped.dbId;
          }
        } catch (err) {
          warnings.push(
            classifyRepositoryError(err, {
              entity: 'research_briefs',
              recordId: typeof raw?.id === 'string' ? raw.id : undefined,
            }),
          );
        }
      }

      const projects: ContentProject[] = [];
      const projectIdMap: Record<string, string> = {};
      for (const raw of (ideasRes.data ?? []) as DbContentIdeaRow[]) {
        try {
          const mapped = fromDbContentIdeaRow(raw);
          projects.push(mapped.data);
          if (mapped.legacyLocalId) {
            projectIdMap[mapped.legacyLocalId] = mapped.dbId;
          }
        } catch (err) {
          warnings.push(
            classifyRepositoryError(err, {
              entity: 'content_ideas',
              recordId: typeof raw?.id === 'string' ? raw.id : undefined,
            }),
          );
        }
      }

      const learningNotes: LearningNote[] = [];
      const noteIdMap: Record<string, string> = {};
      for (const raw of (notesRes.data ?? []) as DbLearningNoteRow[]) {
        try {
          const mapped = fromDbLearningNoteRow(raw);
          learningNotes.push(mapped.data);
          if (mapped.legacyLocalId) {
            noteIdMap[mapped.legacyLocalId] = mapped.dbId;
          }
        } catch (err) {
          warnings.push(
            classifyRepositoryError(err, {
              entity: 'learning_notes',
              recordId: typeof raw?.id === 'string' ? raw.id : undefined,
            }),
          );
        }
      }

      return {
        ok: true,
        data: {
          hasRemoteProfile,
          hasAnyRemoteData:
            hasRemoteProfile ||
            researchBriefs.length > 0 ||
            projects.length > 0 ||
            learningNotes.length > 0,
          profile,
          milestones,
          agentPlans,
          projects,
          researchBriefs,
          learningNotes,
          idMaps: {
            projects: projectIdMap,
            researchBriefs: briefIdMap,
            learningNotes: noteIdMap,
          },
          warnings,
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'workspace' }),
      };
    }
  }

  async function upsertProfile(
    profile: CreatorProfile,
  ): Promise<RepositoryResult<CreatorProfile>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let updatePayload;
    try {
      updatePayload = toCreatorProfileUpdate(profile);
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }

    try {
      const existingRes = await client
        .from('creator_profiles')
        .select('id')
        .maybeSingle();

      if (existingRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(existingRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }

      if (existingRes.data) {
        const updateRes = await client
          .from('creator_profiles')
          .update(updatePayload)
          .eq('id', (existingRes.data as { id: string }).id)
          .select('*')
          .maybeSingle();

        if (updateRes.error) {
          return {
            ok: false,
            error: classifyRepositoryError(updateRes.error, {
              entity: 'creator_profiles',
            }),
          };
        }
        if (!updateRes.data) {
          return {
            ok: false,
            error: {
              category: 'rls',
              message: 'Profile update was denied or the profile no longer exists.',
              entity: 'creator_profiles',
            },
          };
        }
        return {
          ok: true,
          data: fromDbCreatorProfileRow(updateRes.data as DbCreatorProfileRow).profile,
        };
      }

      // Insert omits `owner_id` so PostgreSQL default `auth.uid()` assigns ownership.
      const insertPayload = toCreatorProfileInsert(profile);
      const insertRes = await client
        .from('creator_profiles')
        .insert(insertPayload)
        .select('*')
        .single();

      if (insertRes.error) {
        // Handle concurrent profile-create race (unique(owner_id) 23505) safely.
        if (isDuplicateError(insertRes.error)) {
          const retryLookup = await client
            .from('creator_profiles')
            .select('id')
            .maybeSingle();

          if (retryLookup.data) {
            const retryUpdate = await client
              .from('creator_profiles')
              .update(updatePayload)
              .eq('id', (retryLookup.data as { id: string }).id)
              .select('*')
              .maybeSingle();

            if (retryUpdate.error) {
              return {
                ok: false,
                error: classifyRepositoryError(retryUpdate.error, {
                  entity: 'creator_profiles',
                }),
              };
            }
            if (retryUpdate.data) {
              return {
                ok: true,
                data: fromDbCreatorProfileRow(retryUpdate.data as DbCreatorProfileRow)
                  .profile,
              };
            }
          }
        }
        return {
          ok: false,
          error: classifyRepositoryError(insertRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }

      return {
        ok: true,
        data: fromDbCreatorProfileRow(insertRes.data as DbCreatorProfileRow).profile,
      };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }
  }

  async function saveMilestones(
    milestones: GrowthMilestone[],
  ): Promise<RepositoryResult<GrowthMilestone[]>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let validated: GrowthMilestone[];
    try {
      validated = validateMilestonesJsonb(milestones, 'roadmap_milestones');
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }

    try {
      const existingRes = await client
        .from('creator_profiles')
        .select('id')
        .maybeSingle();

      if (existingRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(existingRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }
      if (!existingRes.data) {
        return {
          ok: false,
          error: {
            category: 'validation',
            message:
              'Creator profile must be saved before updating roadmap milestones.',
            entity: 'creator_profiles',
            field: 'roadmap_milestones',
          },
        };
      }

      const updateRes = await client
        .from('creator_profiles')
        .update({ roadmap_milestones: validated })
        .eq('id', (existingRes.data as { id: string }).id)
        .select('*')
        .maybeSingle();

      if (updateRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(updateRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }
      if (!updateRes.data) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Milestones update was denied or the profile no longer exists.',
            entity: 'creator_profiles',
          },
        };
      }

      return {
        ok: true,
        data: fromDbCreatorProfileRow(updateRes.data as DbCreatorProfileRow).milestones,
      };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }
  }

  async function saveAgentPlans(
    agentPlans: Record<string, boolean>,
  ): Promise<RepositoryResult<Record<string, boolean>>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let validated: Record<string, boolean>;
    try {
      validated = validateAgentPlansJsonb(agentPlans, 'agent_plans');
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }

    try {
      const existingRes = await client
        .from('creator_profiles')
        .select('id')
        .maybeSingle();

      if (existingRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(existingRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }
      if (!existingRes.data) {
        return {
          ok: false,
          error: {
            category: 'validation',
            message: 'Creator profile must be saved before updating agent plans.',
            entity: 'creator_profiles',
            field: 'agent_plans',
          },
        };
      }

      const updateRes = await client
        .from('creator_profiles')
        .update({ agent_plans: validated })
        .eq('id', (existingRes.data as { id: string }).id)
        .select('*')
        .maybeSingle();

      if (updateRes.error) {
        return {
          ok: false,
          error: classifyRepositoryError(updateRes.error, {
            entity: 'creator_profiles',
          }),
        };
      }
      if (!updateRes.data) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Agent plans update was denied or the profile no longer exists.',
            entity: 'creator_profiles',
          },
        };
      }

      return {
        ok: true,
        data: fromDbCreatorProfileRow(updateRes.data as DbCreatorProfileRow).agentPlans,
      };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }
  }

  async function createProject(
    project: ContentProject,
  ): Promise<RepositoryResult<MappedRecord<ContentProject>>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let payload;
    try {
      payload = toContentIdeaInsert(project, { preserveLegacyLocalId: true });
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: typeof project?.id === 'string' ? project.id : undefined,
        }),
      };
    }

    try {
      const { data, error } = await client
        .from('content_ideas')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'content_ideas',
            recordId: payload.legacy_local_id ?? undefined,
          }),
        };
      }

      return { ok: true, data: fromDbContentIdeaRow(data as DbContentIdeaRow) };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: payload.legacy_local_id ?? undefined,
        }),
      };
    }
  }

  async function updateProject(
    project: ContentProject,
  ): Promise<RepositoryResult<MappedRecord<ContentProject>>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let id: string;
    let payload;
    try {
      id = assertNonEmptyId(project?.id, 'project');
      payload = toContentIdeaUpdate(project);
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: typeof project?.id === 'string' ? project.id : undefined,
        }),
      };
    }

    const filter = resolveIdFilter(id);
    try {
      const { data, error } = await client
        .from('content_ideas')
        .update(payload)
        .eq(filter.column, filter.value)
        .select('*')
        .maybeSingle();

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'content_ideas',
            recordId: id,
          }),
        };
      }
      if (!data) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Project update was denied or the record was not found.',
            entity: 'content_ideas',
            recordId: id,
          },
        };
      }

      return { ok: true, data: fromDbContentIdeaRow(data as DbContentIdeaRow) };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: id,
        }),
      };
    }
  }

  async function deleteProject(projectId: string): Promise<RepositoryResult<{ deletedId: string }>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let id: string;
    try {
      id = assertNonEmptyId(projectId, 'project');
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'content_ideas' }),
      };
    }

    const filter = resolveIdFilter(id);
    try {
      const { data, error } = await client
        .from('content_ideas')
        .delete()
        .eq(filter.column, filter.value)
        .select('id');

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'content_ideas',
            recordId: id,
          }),
        };
      }
      const rows = (data ?? []) as Array<{ id: string }>;
      if (rows.length === 0) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Project delete was denied or the record was not found.',
            entity: 'content_ideas',
            recordId: id,
          },
        };
      }

      return { ok: true, data: { deletedId: rows[0].id } };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: id,
        }),
      };
    }
  }

  async function createBrief(
    brief: ResearchBrief,
  ): Promise<RepositoryResult<MappedRecord<ResearchBrief>>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let payload;
    try {
      payload = toResearchBriefInsert(brief, { preserveLegacyLocalId: true });
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'research_briefs',
          recordId: typeof brief?.id === 'string' ? brief.id : undefined,
        }),
      };
    }

    try {
      const { data, error } = await client
        .from('research_briefs')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'research_briefs',
            recordId: payload.legacy_local_id ?? undefined,
          }),
        };
      }

      return { ok: true, data: fromDbResearchBriefRow(data as DbResearchBriefRow) };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'research_briefs',
          recordId: payload.legacy_local_id ?? undefined,
        }),
      };
    }
  }

  async function deleteBrief(briefId: string): Promise<RepositoryResult<{ deletedId: string }>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let id: string;
    try {
      id = assertNonEmptyId(briefId, 'brief');
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'research_briefs' }),
      };
    }

    const filter = resolveIdFilter(id);
    try {
      const { data, error } = await client
        .from('research_briefs')
        .delete()
        .eq(filter.column, filter.value)
        .select('id');

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'research_briefs',
            recordId: id,
          }),
        };
      }
      const rows = (data ?? []) as Array<{ id: string }>;
      if (rows.length === 0) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Research brief delete was denied or the record was not found.',
            entity: 'research_briefs',
            recordId: id,
          },
        };
      }

      return { ok: true, data: { deletedId: rows[0].id } };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'research_briefs',
          recordId: id,
        }),
      };
    }
  }

  async function createLearningNote(
    note: LearningNote,
  ): Promise<RepositoryResult<MappedRecord<LearningNote>>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let payload;
    try {
      payload = toLearningNoteInsert(note, { preserveLegacyLocalId: true });
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'learning_notes',
          recordId: typeof note?.id === 'string' ? note.id : undefined,
        }),
      };
    }

    try {
      const { data, error } = await client
        .from('learning_notes')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'learning_notes',
            recordId: payload.legacy_local_id ?? undefined,
          }),
        };
      }

      return { ok: true, data: fromDbLearningNoteRow(data as DbLearningNoteRow) };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'learning_notes',
          recordId: payload.legacy_local_id ?? undefined,
        }),
      };
    }
  }

  async function deleteLearningNote(
    noteId: string,
  ): Promise<RepositoryResult<{ deletedId: string }>> {
    const auth = await requireAuthenticatedClient();
    if (!auth.ok) return auth;
    const { client } = auth.data;

    let id: string;
    try {
      id = assertNonEmptyId(noteId, 'note');
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'learning_notes' }),
      };
    }

    const filter = resolveIdFilter(id);
    try {
      const { data, error } = await client
        .from('learning_notes')
        .delete()
        .eq(filter.column, filter.value)
        .select('id');

      if (error) {
        return {
          ok: false,
          error: classifyRepositoryError(error, {
            entity: 'learning_notes',
            recordId: id,
          }),
        };
      }
      const rows = (data ?? []) as Array<{ id: string }>;
      if (rows.length === 0) {
        return {
          ok: false,
          error: {
            category: 'rls',
            message: 'Learning note delete was denied or the record was not found.',
            entity: 'learning_notes',
            recordId: id,
          },
        };
      }

      return { ok: true, data: { deletedId: rows[0].id } };
    } catch (err) {
      return {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'learning_notes',
          recordId: id,
        }),
      };
    }
  }

  /**
   * Idempotent, non-destructive WorkspaceState import.
   * - Order: creator_profiles -> research_briefs -> content_ideas -> learning_notes.
   * - Uses select-existing-then-insert (NO `.upsert()` on partial legacy_local_id indexes).
   * - Never deletes remote rows, never overwrites existing remote rows silently,
   *   never writes `owner_id` (relies on PostgreSQL default `auth.uid()`),
   *   never writes a migration-complete marker, and never imports demo defaults.
   */
  async function importLocalWorkspaceToSupabase(
    workspace: WorkspaceState,
  ): Promise<ImportWorkspaceReport> {
    const profileCounts = emptyCounts();
    const briefCounts = emptyCounts();
    const projectCounts = emptyCounts();
    const noteCounts = emptyCounts();
    const errors: RepositoryError[] = [];

    const auth = await requireAuthenticatedClient();
    if (!auth.ok) {
      errors.push(auth.error);
      return {
        ok: false,
        totals: sumCounts(profileCounts, briefCounts, projectCounts, noteCounts),
        profile: profileCounts,
        researchBriefs: briefCounts,
        projects: projectCounts,
        learningNotes: noteCounts,
        errors,
      };
    }
    const { client } = auth.data;

    // 1. Creator profile (+ roadmap_milestones & agent_plans)
    try {
      const existingProfile = await client
        .from('creator_profiles')
        .select('id')
        .maybeSingle();

      if (existingProfile.error) {
        profileCounts.failed += 1;
        errors.push(
          classifyRepositoryError(existingProfile.error, {
            entity: 'creator_profiles',
          }),
        );
      } else if (existingProfile.data) {
        // Existing remote profile is preserved untouched (never silently overwritten).
        profileCounts.skipped += 1;
      } else {
        const payload = toCreatorProfileInsert(workspace.profile, {
          milestones: workspace.milestones,
          agentPlans: workspace.agentPlans,
        });
        const insertRes = await client
          .from('creator_profiles')
          .insert(payload)
          .select('id')
          .single();

        if (insertRes.error) {
          if (isDuplicateError(insertRes.error)) {
            profileCounts.skipped += 1;
          } else {
            profileCounts.failed += 1;
            errors.push(
              classifyRepositoryError(insertRes.error, {
                entity: 'creator_profiles',
              }),
            );
          }
        } else {
          profileCounts.imported += 1;
        }
      }
    } catch (err) {
      profileCounts.failed += 1;
      errors.push(classifyRepositoryError(err, { entity: 'creator_profiles' }));
    }

    // 2. Research briefs (select-existing-legacy-ids then insert missing)
    const existingBriefsRes = await fetchExistingLegacyIds(client, 'research_briefs');
    if (!existingBriefsRes.ok) {
      briefCounts.failed += workspace.researchBriefs.length;
      errors.push(existingBriefsRes.error);
    } else {
      const seenBriefIds = existingBriefsRes.data;
      for (const brief of workspace.researchBriefs) {
        const rawId = typeof brief?.id === 'string' ? brief.id.trim() : undefined;
        try {
          const payload = toResearchBriefInsert(brief, { preserveLegacyLocalId: true });
          const legacyId = payload.legacy_local_id as string;

          if (seenBriefIds.has(legacyId)) {
            briefCounts.skipped += 1;
            continue;
          }

          const insertRes = await client
            .from('research_briefs')
            .insert(payload)
            .select('id')
            .single();

          if (insertRes.error) {
            if (isDuplicateError(insertRes.error)) {
              seenBriefIds.add(legacyId);
              briefCounts.skipped += 1;
            } else {
              briefCounts.failed += 1;
              errors.push(
                classifyRepositoryError(insertRes.error, {
                  entity: 'research_briefs',
                  recordId: legacyId,
                }),
              );
            }
          } else {
            seenBriefIds.add(legacyId);
            briefCounts.imported += 1;
          }
        } catch (err) {
          briefCounts.failed += 1;
          errors.push(
            classifyRepositoryError(err, {
              entity: 'research_briefs',
              recordId: rawId,
            }),
          );
        }
      }
    }

    // 3. Content projects -> content_ideas
    const existingProjectsRes = await fetchExistingLegacyIds(client, 'content_ideas');
    if (!existingProjectsRes.ok) {
      projectCounts.failed += workspace.projects.length;
      errors.push(existingProjectsRes.error);
    } else {
      const seenProjectIds = existingProjectsRes.data;
      for (const project of workspace.projects) {
        const rawId = typeof project?.id === 'string' ? project.id.trim() : undefined;
        try {
          const payload = toContentIdeaInsert(project, { preserveLegacyLocalId: true });
          const legacyId = payload.legacy_local_id as string;

          if (seenProjectIds.has(legacyId)) {
            projectCounts.skipped += 1;
            continue;
          }

          const insertRes = await client
            .from('content_ideas')
            .insert(payload)
            .select('id')
            .single();

          if (insertRes.error) {
            if (isDuplicateError(insertRes.error)) {
              seenProjectIds.add(legacyId);
              projectCounts.skipped += 1;
            } else {
              projectCounts.failed += 1;
              errors.push(
                classifyRepositoryError(insertRes.error, {
                  entity: 'content_ideas',
                  recordId: legacyId,
                }),
              );
            }
          } else {
            seenProjectIds.add(legacyId);
            projectCounts.imported += 1;
          }
        } catch (err) {
          projectCounts.failed += 1;
          errors.push(
            classifyRepositoryError(err, {
              entity: 'content_ideas',
              recordId: rawId,
            }),
          );
        }
      }
    }

    // 4. Learning notes (createdAt -> note_date)
    const existingNotesRes = await fetchExistingLegacyIds(client, 'learning_notes');
    if (!existingNotesRes.ok) {
      noteCounts.failed += workspace.learningNotes.length;
      errors.push(existingNotesRes.error);
    } else {
      const seenNoteIds = existingNotesRes.data;
      for (const note of workspace.learningNotes) {
        const rawId = typeof note?.id === 'string' ? note.id.trim() : undefined;
        try {
          const payload = toLearningNoteInsert(note, { preserveLegacyLocalId: true });
          const legacyId = payload.legacy_local_id as string;

          if (seenNoteIds.has(legacyId)) {
            noteCounts.skipped += 1;
            continue;
          }

          const insertRes = await client
            .from('learning_notes')
            .insert(payload)
            .select('id')
            .single();

          if (insertRes.error) {
            if (isDuplicateError(insertRes.error)) {
              seenNoteIds.add(legacyId);
              noteCounts.skipped += 1;
            } else {
              noteCounts.failed += 1;
              errors.push(
                classifyRepositoryError(insertRes.error, {
                  entity: 'learning_notes',
                  recordId: legacyId,
                }),
              );
            }
          } else {
            seenNoteIds.add(legacyId);
            noteCounts.imported += 1;
          }
        } catch (err) {
          noteCounts.failed += 1;
          errors.push(
            classifyRepositoryError(err, {
              entity: 'learning_notes',
              recordId: rawId,
            }),
          );
        }
      }
    }

    const totals = sumCounts(profileCounts, briefCounts, projectCounts, noteCounts);
    return {
      ok: totals.failed === 0 && errors.length === 0,
      totals,
      profile: profileCounts,
      researchBriefs: briefCounts,
      projects: projectCounts,
      learningNotes: noteCounts,
      errors,
    };
  }

  return {
    loadRemoteWorkspace,
    upsertProfile,
    saveMilestones,
    saveAgentPlans,
    createProject,
    updateProject,
    deleteProject,
    createBrief,
    deleteBrief,
    createLearningNote,
    deleteLearningNote,
    importLocalWorkspaceToSupabase,
  };
}

const defaultRepository = createSupabaseWorkspaceRepository(initSupabaseClient);

export const loadRemoteWorkspace = defaultRepository.loadRemoteWorkspace;
export const upsertProfile = defaultRepository.upsertProfile;
export const saveMilestones = defaultRepository.saveMilestones;
export const saveAgentPlans = defaultRepository.saveAgentPlans;
export const createProject = defaultRepository.createProject;
export const updateProject = defaultRepository.updateProject;
export const deleteProject = defaultRepository.deleteProject;
export const createBrief = defaultRepository.createBrief;
export const deleteBrief = defaultRepository.deleteBrief;
export const createLearningNote = defaultRepository.createLearningNote;
export const deleteLearningNote = defaultRepository.deleteLearningNote;
export const importLocalWorkspaceToSupabase =
  defaultRepository.importLocalWorkspaceToSupabase;
