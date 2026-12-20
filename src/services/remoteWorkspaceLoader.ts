import type { WorkspaceState } from '../types/domain';
import { extractBlockedDemoDbIds } from './cloudWorkspaceActions';
import {
  classifyRepositoryError,
  loadRemoteWorkspace,
  type RemoteWorkspaceData,
  type RepositoryError,
  type RepositoryResult,
} from './supabaseWorkspaceRepository';

export type WorkspaceSource = 'loading' | 'remote' | 'local' | 'error';

export type RemoteLoadOutcomeKind =
  | 'loading'
  | 'remote_populated'
  | 'remote_empty'
  | 'network_error'
  | 'auth_error'
  | 'rls_error'
  | 'error';

export interface RemoteWorkspaceSnapshot {
  userId: string;
  source: WorkspaceSource;
  kind: RemoteLoadOutcomeKind;
  hasRemoteProfile: boolean;
  workspace: WorkspaceState | null;
  cloudProjectIds: string[];
  blockedDemoDbIds: string[];
  warnings: RepositoryError[];
  error: RepositoryError | null;
  loadedAt: string | null;
}

export interface RemoteBannerContent {
  tone: 'info' | 'warning' | 'error';
  title: string;
  description: string;
  showRetry: boolean;
  retryLabel: string;
  warningDetails: string[];
}

export type RemoteLoadFn = () => Promise<RepositoryResult<RemoteWorkspaceData>>;

export function createInitialRemoteSnapshot(userId: string): RemoteWorkspaceSnapshot {
  return {
    userId,
    source: 'loading',
    kind: 'loading',
    hasRemoteProfile: false,
    workspace: null,
    cloudProjectIds: [],
    blockedDemoDbIds: [],
    warnings: [],
    error: null,
    loadedAt: null,
  };
}

function mapErrorCategoryToKind(
  category: RepositoryError['category'],
): Exclude<RemoteLoadOutcomeKind, 'loading' | 'remote_populated' | 'remote_empty'> {
  if (category === 'network') return 'network_error';
  if (category === 'auth') return 'auth_error';
  if (category === 'rls') return 'rls_error';
  return 'error';
}

/**
 * Pure state transition mapping a loadRemoteWorkspace() result into the
 * explicit Phase 2.2C1 workspace source snapshot.
 *
 * Preservation invariants:
 * - Never mutates or writes `localFallback`.
 * - Never sets `source: 'remote'` unless the remote load succeeded AND returned data.
 * - Preserves mapper validation warnings (e.g. unsupported `archived` stage).
 */
export function resolveRemoteWorkspaceLoad(
  userId: string,
  result: RepositoryResult<RemoteWorkspaceData>,
  localFallback: WorkspaceState,
  nowIso: string = new Date().toISOString(),
): RemoteWorkspaceSnapshot {
  if (!result.ok) {
    return {
      userId,
      source: 'error',
      kind: mapErrorCategoryToKind(result.error.category),
      hasRemoteProfile: false,
      workspace: null,
      cloudProjectIds: [],
      blockedDemoDbIds: [],
      warnings: [],
      error: result.error,
      loadedAt: null,
    };
  }

  const remote = result.data;
  const warnings = [...remote.warnings];
  const blockedDemoDbIds = extractBlockedDemoDbIds(remote.idMaps.projects);
  const blockedDemoSet = new Set(blockedDemoDbIds);
  const cloudProjectIds = remote.projects
    .map((p) => p.id)
    .filter((id) => !blockedDemoSet.has(id));

  if (!remote.hasAnyRemoteData) {
    return {
      userId,
      source: 'local',
      kind: 'remote_empty',
      hasRemoteProfile: false,
      workspace: null,
      cloudProjectIds: [],
      blockedDemoDbIds,
      warnings,
      error: null,
      loadedAt: nowIso,
    };
  }

  const mergedWorkspace: WorkspaceState = {
    // Only substitute local profile/milestones/agentPlans in-memory when the
    // remote account has no profile row yet or profile failed validation.
    profile:
      remote.hasRemoteProfile && remote.profile
        ? { ...remote.profile }
        : { ...localFallback.profile },
    milestones: remote.hasRemoteProfile
      ? remote.milestones.map((m) => ({ ...m }))
      : localFallback.milestones.map((m) => ({ ...m })),
    agentPlans: remote.hasRemoteProfile
      ? { ...remote.agentPlans }
      : { ...localFallback.agentPlans },
    projects: remote.projects.map((p) => ({
      ...p,
      outline: [...p.outline],
      chaptersDraft: [...p.chaptersDraft],
      tags: [...p.tags],
      productionChecklist: p.productionChecklist.map((c) => ({ ...c })),
      publishChecklist: p.publishChecklist.map((c) => ({ ...c })),
    })),
    researchBriefs: remote.researchBriefs.map((b) => ({
      ...b,
      keywordHints: [...b.keywordHints],
    })),
    learningNotes: remote.learningNotes.map((n) => ({ ...n })),
  };

  return {
    userId,
    source: 'remote',
    kind: 'remote_populated',
    hasRemoteProfile: remote.hasRemoteProfile,
    workspace: mergedWorkspace,
    cloudProjectIds,
    blockedDemoDbIds,
    warnings,
    error: null,
    loadedAt: nowIso,
  };
}

/**
 * Executes a guarded read-only remote load.
 * Returns `null` when superseded by an account switch, logout, or retry so
 * stale responses from a previous user can never leak into the active view.
 */
export async function executeRemoteWorkspaceLoad(params: {
  userId: string;
  localFallback: WorkspaceState;
  isStale: () => boolean;
  loadFn?: RemoteLoadFn;
}): Promise<RemoteWorkspaceSnapshot | null> {
  const { userId, localFallback, isStale, loadFn = loadRemoteWorkspace } = params;

  if (isStale()) {
    return null;
  }

  let result: RepositoryResult<RemoteWorkspaceData>;
  try {
    result = await loadFn();
  } catch (err) {
    result = {
      ok: false,
      error: classifyRepositoryError(err, { entity: 'workspace' }),
    };
  }

  if (isStale()) {
    return null;
  }

  return resolveRemoteWorkspaceLoad(userId, result, localFallback);
}

/**
 * LocalStorage safety gate for Phase 2.2C1.
 * Prevents remote loads, unfinished loads, or account switches from ever
 * overwriting `yt_ai_growth_partner_phase1_v1`.
 */
export function shouldPersistLocalWorkspace(
  snapshot: RemoteWorkspaceSnapshot,
  preserveRawStorage: boolean,
): boolean {
  if (preserveRawStorage) return false;
  if (snapshot.source === 'loading') return false;
  if (snapshot.source === 'remote') return false;
  return true;
}

/**
 * Produces accurate user-facing banner copy for each Phase 2.2C1 state.
 */
export function getRemoteBannerContent(
  snapshot: RemoteWorkspaceSnapshot,
): RemoteBannerContent | null {
  if (snapshot.source === 'loading') {
    return null;
  }

  const warningDetails = snapshot.warnings.map((w) => {
    const scope = w.entity ? `${w.entity}${w.recordId ? ` (${w.recordId.slice(0, 8)})` : ''}: ` : '';
    return `${scope}${w.message}`;
  });

  if (snapshot.kind === 'remote_populated') {
    if (warningDetails.length > 0) {
      return {
        tone: 'warning',
        title: `Cloud workspace loaded with ${warningDetails.length} validation ${
          warningDetails.length === 1 ? 'warning' : 'warnings'
        }`,
        description:
          'Profile and user-created projects sync to Supabase on explicit save. Research briefs and learning notes remain read-only until later phases. Local browser storage is preserved.',
        showRetry: true,
        retryLabel: 'Refresh cloud',
        warningDetails,
      };
    }

    return {
      tone: 'info',
      title: 'Cloud workspace connected',
      description:
        'Profile and user-created projects save to Supabase on explicit actions. Demo records and local backups stay untouched.',
      showRetry: true,
      retryLabel: 'Refresh cloud',
      warningDetails: [],
    };
  }

  if (snapshot.kind === 'remote_empty') {
    return {
      tone: warningDetails.length > 0 ? 'warning' : 'info',
      title:
        warningDetails.length > 0
          ? 'No displayable cloud records — showing local workspace'
          : 'Cloud workspace is empty — showing local workspace',
      description:
        warningDetails.length > 0
          ? 'Your saved local workspace is preserved untouched. Review the cloud validation warnings below before creating or importing anything.'
          : 'No cloud records exist yet for this account. Your local browser data is preserved; saving your profile or creating a new video draft will write only that record to Supabase without uploading demo data.',
      showRetry: true,
      retryLabel: 'Check again',
      warningDetails,
    };
  }

  if (snapshot.kind === 'network_error') {
    return {
      tone: 'error',
      title: 'Could not reach Supabase — showing local workspace',
      description:
        snapshot.error?.message ??
        'Network error while loading your cloud workspace. Your local browser data is preserved.',
      showRetry: true,
      retryLabel: 'Retry',
      warningDetails: [],
    };
  }

  if (snapshot.kind === 'auth_error') {
    return {
      tone: 'error',
      title: 'Session verification required — showing local workspace',
      description:
        snapshot.error?.message ??
        'Your authentication session could not be verified. Sign in again or retry while your local browser data stays safe.',
      showRetry: true,
      retryLabel: 'Retry',
      warningDetails: [],
    };
  }

  if (snapshot.kind === 'rls_error') {
    return {
      tone: 'error',
      title: 'Cloud access denied by security policy — showing local workspace',
      description:
        snapshot.error?.message ??
        'Row-level security blocked reading this cloud workspace. Your local browser data is preserved.',
      showRetry: true,
      retryLabel: 'Retry',
      warningDetails: [],
    };
  }

  return {
    tone: 'error',
    title: 'Cloud workspace load failed — showing local workspace',
    description:
      snapshot.error?.message ??
      'An unexpected error occurred while loading from Supabase. Your local browser data is preserved.',
    showRetry: true,
    retryLabel: 'Retry',
    warningDetails: [],
  };
}
