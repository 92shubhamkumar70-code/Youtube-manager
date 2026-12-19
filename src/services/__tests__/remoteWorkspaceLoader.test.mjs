import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createInitialRemoteSnapshot,
  executeRemoteWorkspaceLoad,
  getRemoteBannerContent,
  resolveRemoteWorkspaceLoad,
  shouldPersistLocalWorkspace,
} from '../remoteWorkspaceLoader.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeLocalWorkspace() {
  return {
    profile: {
      displayName: 'Local Creator',
      handle: '@localcreator',
      niche: 'Local niche',
      weeklyTarget: '1 video',
      audienceGoal: '10k',
      avatarUrl: '',
    },
    milestones: [
      {
        id: 'local-ms-1',
        phase: 'Days 1-30',
        title: 'Local milestone',
        targetDate: '2027-01-10',
        metricTarget: '4 uploads',
        done: false,
      },
    ],
    agentPlans: { 'ag-research': true },
    projects: [
      {
        id: 'local-prj-1',
        title: 'Local project',
        alternateTitle: '',
        format: 'Long-form',
        stage: 'Idea',
        pillar: 'Systems',
        scheduledDate: null,
        targetDuration: '10:00',
        thumbTone: 'slate',
        hookDraft: 'Local hook',
        outline: ['Step 1'],
        thumbnailConcept: 'Local thumb',
        descriptionDraft: 'Local desc',
        chaptersDraft: [],
        tags: ['local'],
        productionChecklist: [],
        publishChecklist: [],
        isLocalDraft: true,
      },
    ],
    researchBriefs: [],
    learningNotes: [],
  };
}

function makeRemotePayload(overrides = {}) {
  return {
    hasRemoteProfile: true,
    hasAnyRemoteData: true,
    profile: {
      displayName: 'Cloud Creator',
      handle: '@cloudcreator',
      niche: 'Cloud niche',
      weeklyTarget: '2 videos',
      audienceGoal: '50k',
      avatarUrl: '',
    },
    milestones: [],
    agentPlans: { 'ag-research': false },
    projects: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Cloud project',
        alternateTitle: '',
        format: 'Short',
        stage: 'Ready',
        pillar: 'Audio',
        scheduledDate: '2026-12-25',
        targetDuration: '0:45',
        thumbTone: 'amber',
        hookDraft: 'Cloud hook',
        outline: ['Open'],
        thumbnailConcept: 'Mic',
        descriptionDraft: 'Desc',
        chaptersDraft: [],
        tags: ['cloud'],
        productionChecklist: [],
        publishChecklist: [],
        isLocalDraft: false,
      },
    ],
    researchBriefs: [],
    learningNotes: [],
    idMaps: { projects: {}, researchBriefs: {}, learningNotes: {} },
    warnings: [],
    ...overrides,
  };
}

describe('remoteWorkspaceLoader — states & preservation', () => {
  it('starts in explicit loading state and blocks LocalStorage writes', () => {
    const snap = createInitialRemoteSnapshot(USER_A);
    assert.equal(snap.source, 'loading');
    assert.equal(snap.kind, 'loading');
    assert.equal(snap.workspace, null);
    assert.equal(getRemoteBannerContent(snap), null);
    assert.equal(shouldPersistLocalWorkspace(snap, false), false);
  });

  it('loads populated remote workspace without mutating local fallback or allowing LocalStorage overwrite', () => {
    const local = makeLocalWorkspace();
    const localBefore = structuredClone(local);

    const snap = resolveRemoteWorkspaceLoad(
      USER_A,
      { ok: true, data: makeRemotePayload() },
      local,
      '2026-12-19T12:00:00Z',
    );

    assert.equal(snap.source, 'remote');
    assert.equal(snap.kind, 'remote_populated');
    assert.equal(snap.workspace?.profile.displayName, 'Cloud Creator');
    assert.equal(snap.workspace?.projects[0].title, 'Cloud project');
    assert.equal(shouldPersistLocalWorkspace(snap, false), false);
    assert.deepEqual(local, localBefore);

    const banner = getRemoteBannerContent(snap);
    assert.equal(banner?.tone, 'info');
    assert.equal(banner?.showRetry, true);
  });

  it('preserves mapper validation warnings (including archived stage) in populated remote banner', () => {
    const warning = {
      category: 'validation',
      entity: 'content_ideas',
      recordId: '33333333-3333-4333-8333-333333333333',
      field: 'stage',
      message: 'Database stage "archived" is not supported by frontend ProductionStage yet.',
    };

    const snap = resolveRemoteWorkspaceLoad(
      USER_A,
      { ok: true, data: makeRemotePayload({ warnings: [warning] }) },
      makeLocalWorkspace(),
    );

    assert.equal(snap.source, 'remote');
    assert.equal(snap.warnings.length, 1);

    const banner = getRemoteBannerContent(snap);
    assert.equal(banner?.tone, 'warning');
    assert.equal(banner?.warningDetails.length, 1);
    assert.match(banner.warningDetails[0], /archived/);
  });

  it('handles empty remote workspace safely without overwriting local data', () => {
    const snap = resolveRemoteWorkspaceLoad(
      USER_A,
      {
        ok: true,
        data: makeRemotePayload({
          hasRemoteProfile: false,
          hasAnyRemoteData: false,
          profile: null,
          projects: [],
          researchBriefs: [],
          learningNotes: [],
        }),
      },
      makeLocalWorkspace(),
    );

    assert.equal(snap.source, 'local');
    assert.equal(snap.kind, 'remote_empty');
    assert.equal(snap.workspace, null);
    // Allowed only on explicit local mutation (never during load itself).
    assert.equal(shouldPersistLocalWorkspace(snap, false), true);
    assert.equal(shouldPersistLocalWorkspace(snap, true), false);

    const banner = getRemoteBannerContent(snap);
    assert.equal(banner?.tone, 'info');
    assert.match(banner.title, /empty/i);
    assert.match(banner.description, /not overwritten|preserved/i);
  });

  it('separates empty remote workspace that still has archived/invalid row warnings', () => {
    const snap = resolveRemoteWorkspaceLoad(
      USER_A,
      {
        ok: true,
        data: makeRemotePayload({
          hasRemoteProfile: false,
          hasAnyRemoteData: false,
          profile: null,
          projects: [],
          warnings: [
            {
              category: 'validation',
              entity: 'content_ideas',
              recordId: '44444444-4444-4444-8444-444444444444',
              message: 'Database stage "archived" is not supported by frontend ProductionStage yet.',
            },
          ],
        }),
      },
      makeLocalWorkspace(),
    );

    assert.equal(snap.source, 'local');
    assert.equal(snap.kind, 'remote_empty');
    const banner = getRemoteBannerContent(snap);
    assert.equal(banner?.tone, 'warning');
    assert.equal(banner?.warningDetails.length, 1);
  });

  it('classifies network, auth, rls, and generic failures separately with retry', () => {
    const local = makeLocalWorkspace();
    const cases = [
      { category: 'network', expectedKind: 'network_error', msg: 'Failed to fetch' },
      { category: 'auth', expectedKind: 'auth_error', msg: 'Session expired' },
      { category: 'rls', expectedKind: 'rls_error', msg: 'Access denied' },
      { category: 'unknown', expectedKind: 'error', msg: 'Boom' },
    ];

    for (const c of cases) {
      const snap = resolveRemoteWorkspaceLoad(
        USER_A,
        { ok: false, error: { category: c.category, message: c.msg } },
        local,
      );
      assert.equal(snap.source, 'error');
      assert.equal(snap.kind, c.expectedKind);
      assert.equal(snap.workspace, null);
      const banner = getRemoteBannerContent(snap);
      assert.equal(banner?.tone, 'error');
      assert.equal(banner?.showRetry, true);
    }
  });
});

describe('executeRemoteWorkspaceLoad — retry & account switching isolation', () => {
  it('supports retrying after a network failure and transitions cleanly to remote', async () => {
    const local = makeLocalWorkspace();
    let attempt = 0;
    const loadFn = async () => {
      attempt += 1;
      if (attempt === 1) {
        return {
          ok: false,
          error: { category: 'network', message: 'Offline right now.' },
        };
      }
      return { ok: true, data: makeRemotePayload() };
    };

    const first = await executeRemoteWorkspaceLoad({
      userId: USER_A,
      localFallback: local,
      isStale: () => false,
      loadFn,
    });
    assert.equal(first?.source, 'error');
    assert.equal(first?.kind, 'network_error');

    const second = await executeRemoteWorkspaceLoad({
      userId: USER_A,
      localFallback: local,
      isStale: () => false,
      loadFn,
    });
    assert.equal(second?.source, 'remote');
    assert.equal(second?.workspace?.profile.displayName, 'Cloud Creator');
  });

  it('discards stale in-flight response from previous user after account switch', async () => {
    let activeUser = USER_A;
    let resolveUserA;
    const userAPromise = new Promise((resolve) => {
      resolveUserA = resolve;
    });

    const loadA = executeRemoteWorkspaceLoad({
      userId: USER_A,
      localFallback: makeLocalWorkspace(),
      isStale: () => activeUser !== USER_A,
      loadFn: () => userAPromise,
    });

    // Switch authenticated user BEFORE User A's remote response settles
    activeUser = USER_B;
    const loadB = await executeRemoteWorkspaceLoad({
      userId: USER_B,
      localFallback: makeLocalWorkspace(),
      isStale: () => activeUser !== USER_B,
      loadFn: async () => ({
        ok: true,
        data: makeRemotePayload({
          profile: {
            displayName: 'User B Cloud',
            handle: '@userb',
            niche: 'Music',
            weeklyTarget: '1',
            audienceGoal: '5k',
            avatarUrl: '',
          },
        }),
      }),
    });

    // Resolve User A AFTER User B already loaded
    resolveUserA({
      ok: true,
      data: makeRemotePayload({
        profile: {
          displayName: 'User A Secret Cloud',
          handle: '@usera',
          niche: 'Private',
          weeklyTarget: '1',
          audienceGoal: '1k',
          avatarUrl: '',
        },
      }),
    });

    const resultA = await loadA;
    assert.equal(resultA, null); // Dropped! Cannot overwrite User B state.
    assert.equal(loadB?.userId, USER_B);
    assert.equal(loadB?.workspace?.profile.displayName, 'User B Cloud');
  });
});
