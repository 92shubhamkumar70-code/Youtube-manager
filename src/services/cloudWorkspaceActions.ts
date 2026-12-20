import { DEMO_PROJECTS } from '../data/demoData';
import type { ContentProject, CreatorProfile } from '../types/domain';
import type { MappedRecord } from './supabaseMappers';
import {
  classifyRepositoryError,
  createProject,
  deleteProject,
  updateProject,
  upsertProfile,
  type RepositoryError,
  type RepositoryResult,
} from './supabaseWorkspaceRepository';

/**
 * Authoritative read-only set of bundled static demo project IDs.
 * Used strictly to prevent demo records from ever being written to Supabase.
 */
export const DEMO_PROJECT_IDS: ReadonlySet<string> = new Set(
  DEMO_PROJECTS.map((project) => project.id),
);

export type ProjectSyncTarget = 'cloud' | 'demo_local_only' | 'user_local_only';

export type LocalOnlyReason = 'demo' | 'not_in_cloud';

export type UiMutationResult =
  | { ok: true; savedTo: 'cloud' | 'local'; message: string; recordId?: string }
  | { ok: false; error: RepositoryError; stale?: boolean };

export interface CloudWriteFailure {
  ok: false;
  error: RepositoryError;
}

export type ProfileSaveResult =
  | { ok: true; profile: CreatorProfile; userId: string }
  | CloudWriteFailure
  | { ok: false; stale: true };

export type ProjectCreateResult =
  | { ok: true; record: MappedRecord<ContentProject>; userId: string }
  | CloudWriteFailure
  | { ok: false; stale: true };

export type ProjectUpdateResult =
  | { ok: true; mode: 'cloud'; record: MappedRecord<ContentProject>; userId: string }
  | { ok: true; mode: 'local_only'; reason: LocalOnlyReason; project: ContentProject }
  | CloudWriteFailure
  | { ok: false; stale: true };

export type ProjectDeleteResult =
  | { ok: true; mode: 'cloud'; deletedId: string; userId: string }
  | { ok: true; mode: 'local_only'; reason: LocalOnlyReason; deletedId: string }
  | CloudWriteFailure
  | { ok: false; stale: true };

export interface CloudWorkspaceRepoDeps {
  upsertProfile: (profile: CreatorProfile) => Promise<RepositoryResult<CreatorProfile>>;
  createProject: (
    project: ContentProject,
  ) => Promise<RepositoryResult<MappedRecord<ContentProject>>>;
  updateProject: (
    project: ContentProject,
  ) => Promise<RepositoryResult<MappedRecord<ContentProject>>>;
  deleteProject: (projectId: string) => Promise<RepositoryResult<{ deletedId: string }>>;
}

const DEFAULT_DEPS: CloudWorkspaceRepoDeps = {
  upsertProfile,
  createProject,
  updateProject,
  deleteProject,
};

/**
 * Returns true when a project matches a bundled demo ID or a remote row whose
 * preserved legacy_local_id matches a bundled demo ID.
 */
export function isDemoProject(
  projectId: string,
  blockedDemoDbIds: ReadonlySet<string> = new Set(),
): boolean {
  return DEMO_PROJECT_IDS.has(projectId) || blockedDemoDbIds.has(projectId);
}

/**
 * Determines whether a project may be written to Supabase.
 * Conservative by design: never guesses that an unknown/local project belongs in cloud.
 */
export function classifyProjectSyncTarget(
  projectId: string,
  cloudProjectIds: ReadonlySet<string>,
  blockedDemoDbIds: ReadonlySet<string> = new Set(),
): ProjectSyncTarget {
  if (isDemoProject(projectId, blockedDemoDbIds)) {
    return 'demo_local_only';
  }
  if (cloudProjectIds.has(projectId)) {
    return 'cloud';
  }
  return 'user_local_only';
}

/**
 * Identifies DB UUIDs returned by loadRemoteWorkspace() whose legacy_local_id
 * matches a bundled demo project ID so they are never treated as user-created cloud records.
 */
export function extractBlockedDemoDbIds(
  projectLegacyIdMap: Record<string, string>,
): string[] {
  const blocked: string[] = [];
  for (const [legacyId, dbUuid] of Object.entries(projectLegacyIdMap)) {
    if (DEMO_PROJECT_IDS.has(legacyId)) {
      blocked.push(dbUuid);
    }
  }
  return blocked;
}

/**
 * Factory for Phase 2.2C2A authenticated cloud CRUD for CreatorProfile and
 * user-created ContentProject records only.
 *
 * Security & preservation invariants:
 * - Never writes demo projects to Supabase.
 * - Never silently uploads un-synced local drafts during update/delete.
 * - Never accepts or reports success before Supabase confirms the write.
 * - Drops stale responses when `isStale()` flips true after an account switch or unmount.
 */
export function createCloudWorkspaceActions(
  deps: CloudWorkspaceRepoDeps = DEFAULT_DEPS,
) {
  async function saveProfile(params: {
    userId: string;
    profile: CreatorProfile;
    isStale: () => boolean;
  }): Promise<ProfileSaveResult> {
    const { userId, profile, isStale } = params;
    if (isStale()) return { ok: false, stale: true };

    let result: RepositoryResult<CreatorProfile>;
    try {
      result = await deps.upsertProfile(profile);
    } catch (err) {
      result = {
        ok: false,
        error: classifyRepositoryError(err, { entity: 'creator_profiles' }),
      };
    }

    if (isStale()) return { ok: false, stale: true };
    if (!result.ok) return result;
    return { ok: true, profile: result.data, userId };
  }

  async function createUserProject(params: {
    userId: string;
    project: ContentProject;
    isStale: () => boolean;
  }): Promise<ProjectCreateResult> {
    const { userId, project, isStale } = params;
    if (isStale()) return { ok: false, stale: true };

    if (isDemoProject(project.id)) {
      return {
        ok: false,
        error: {
          category: 'validation',
          entity: 'content_ideas',
          recordId: project.id,
          message: 'Bundled demo projects cannot be uploaded to Supabase.',
        },
      };
    }

    let result: RepositoryResult<MappedRecord<ContentProject>>;
    try {
      result = await deps.createProject(project);
    } catch (err) {
      result = {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: project.id,
        }),
      };
    }

    if (isStale()) return { ok: false, stale: true };
    if (!result.ok) return result;
    return { ok: true, record: result.data, userId };
  }

  async function updateUserProject(params: {
    userId: string;
    project: ContentProject;
    cloudProjectIds: ReadonlySet<string>;
    blockedDemoDbIds?: ReadonlySet<string>;
    isStale: () => boolean;
  }): Promise<ProjectUpdateResult> {
    const {
      userId,
      project,
      cloudProjectIds,
      blockedDemoDbIds = new Set(),
      isStale,
    } = params;
    if (isStale()) return { ok: false, stale: true };

    const target = classifyProjectSyncTarget(
      project.id,
      cloudProjectIds,
      blockedDemoDbIds,
    );

    if (target === 'demo_local_only') {
      return { ok: true, mode: 'local_only', reason: 'demo', project };
    }
    if (target === 'user_local_only') {
      return { ok: true, mode: 'local_only', reason: 'not_in_cloud', project };
    }

    let result: RepositoryResult<MappedRecord<ContentProject>>;
    try {
      result = await deps.updateProject(project);
    } catch (err) {
      result = {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: project.id,
        }),
      };
    }

    if (isStale()) return { ok: false, stale: true };
    if (!result.ok) return result;
    return { ok: true, mode: 'cloud', record: result.data, userId };
  }

  async function deleteUserProject(params: {
    userId: string;
    projectId: string;
    cloudProjectIds: ReadonlySet<string>;
    blockedDemoDbIds?: ReadonlySet<string>;
    isStale: () => boolean;
  }): Promise<ProjectDeleteResult> {
    const {
      userId,
      projectId,
      cloudProjectIds,
      blockedDemoDbIds = new Set(),
      isStale,
    } = params;
    if (isStale()) return { ok: false, stale: true };

    const target = classifyProjectSyncTarget(
      projectId,
      cloudProjectIds,
      blockedDemoDbIds,
    );

    if (target === 'demo_local_only') {
      return { ok: true, mode: 'local_only', reason: 'demo', deletedId: projectId };
    }
    if (target === 'user_local_only') {
      return {
        ok: true,
        mode: 'local_only',
        reason: 'not_in_cloud',
        deletedId: projectId,
      };
    }

    let result: RepositoryResult<{ deletedId: string }>;
    try {
      result = await deps.deleteProject(projectId);
    } catch (err) {
      result = {
        ok: false,
        error: classifyRepositoryError(err, {
          entity: 'content_ideas',
          recordId: projectId,
        }),
      };
    }

    if (isStale()) return { ok: false, stale: true };
    if (!result.ok) return result;
    return { ok: true, mode: 'cloud', deletedId: result.data.deletedId, userId };
  }

  return {
    saveProfile,
    createUserProject,
    updateUserProject,
    deleteUserProject,
  };
}

export const defaultCloudWorkspaceActions = createCloudWorkspaceActions();
