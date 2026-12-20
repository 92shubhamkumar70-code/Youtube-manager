import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyProjectSyncTarget,
  createCloudWorkspaceActions,
  DEMO_PROJECT_IDS,
  extractBlockedDemoDbIds,
  isDemoProject,
} from '../cloudWorkspaceActions.ts';
import { resolveRemoteWorkspaceLoad } from '../remoteWorkspaceLoader.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CLOUD_UUID = '11111111-1111-4111-8111-111111111111';
const DEMO_LEGACY_UUID = '22222222-2222-4222-8222-222222222222';

function makeProfile(overrides = {}) {
  return {
    displayName: 'Creator A',
    handle: '@creatora',
    niche: 'Video workflows',
    weeklyTarget: '1 Long-form',
    audienceGoal: '20k subs',
    avatarUrl: '',
    ...overrides,
  };
}

function makeProject(overrides = {}) {
  return {
    id: 'prj-user-123',
    title: 'User video draft',
    alternateTitle: '',
    format: 'Long-form',
    stage: 'Idea',
    pillar: 'Deep-Dive Systems',
    scheduledDate: '2027-01-10',
    targetDuration: '10:00',
    thumbTone: 'slate',
    hookDraft: 'Opening line.',
    outline: ['Intro'],
    thumbnailConcept: 'Clean frame',
    descriptionDraft: '',
    chaptersDraft: [],
    tags: [],
    productionChecklist: [],
    publishChecklist: [],
    isLocalDraft: true,
    ...overrides,
  };
}

function makeSpyDeps(overrides = {}) {
  const calls = [];
  const deps = {
    async upsertProfile(profile) {
      calls.push({ op: 'upsertProfile', profile });
      return { ok: true, data: profile };
    },
    async createProject(project) {
      calls.push({ op: 'createProject', project });
      return {
        ok: true,
        data: {
          dbId: CLOUD_UUID,
          legacyLocalId: project.id,
          isDemo: false,
          data: { ...project, id: CLOUD_UUID },
        },
      };
    },
    async updateProject(project) {
      calls.push({ op: 'updateProject', project });
      return {
        ok: true,
        data: {
          dbId: project.id,
          legacyLocalId: null,
          isDemo: false,
          data: project,
        },
      };
    },
    async deleteProject(projectId) {
      calls.push({ op: 'deleteProject', projectId });
      return { ok: true, data: { deletedId: projectId } };
    },
    ...overrides,
  };
  return { deps, calls };
}

describe('demo protection helpers', () => {
  it('recognizes all bundled DEMO_PROJECTS IDs and demo-origin DB UUIDs', () => {
    assert.ok(DEMO_PROJECT_IDS.has('prj-01'));
    assert.ok(DEMO_PROJECT_IDS.has('prj-06'));
    assert.equal(isDemoProject('prj-01'), true);
    assert.equal(isDemoProject('prj-user-123'), false);

    const blocked = extractBlockedDemoDbIds({
      'prj-01': DEMO_LEGACY_UUID,
      'prj-user-999': CLOUD_UUID,
    });
    assert.deepEqual(blocked, [DEMO_LEGACY_UUID]);

    const blockedSet = new Set(blocked);
    const cloudSet = new Set([CLOUD_UUID, DEMO_LEGACY_UUID]);

    assert.equal(
      classifyProjectSyncTarget('prj-01', cloudSet, blockedSet),
      'demo_local_only',
    );
    assert.equal(
      classifyProjectSyncTarget(DEMO_LEGACY_UUID, cloudSet, blockedSet),
      'demo_local_only',
    );
    assert.equal(
      classifyProjectSyncTarget(CLOUD_UUID, cloudSet, blockedSet),
      'cloud',
    );
    assert.equal(
      classifyProjectSyncTarget('prj-local-only', cloudSet, blockedSet),
      'user_local_only',
    );
  });

  it('excludes demo-origin DB UUIDs from cloudProjectIds during remoteWorkspaceLoader resolution', () => {
    const snap = resolveRemoteWorkspaceLoad(
      USER_A,
      {
        ok: true,
        data: {
          hasRemoteProfile: true,
          hasAnyRemoteData: true,
          profile: makeProfile(),
          milestones: [],
          agentPlans: {},
          projects: [makeProject({ id: CLOUD_UUID }), makeProject({ id: DEMO_LEGACY_UUID })],
          researchBriefs: [],
          learningNotes: [],
          idMaps: {
            projects: { 'prj-01': DEMO_LEGACY_UUID, 'prj-user-999': CLOUD_UUID },
            researchBriefs: {},
            learningNotes: {},
          },
          warnings: [],
        },
      },
      {
        profile: makeProfile(),
        milestones: [],
        agentPlans: {},
        projects: [],
        researchBriefs: [],
        learningNotes: [],
      },
    );

    assert.deepEqual(snap.cloudProjectIds, [CLOUD_UUID]);
    assert.deepEqual(snap.blockedDemoDbIds, [DEMO_LEGACY_UUID]);
  });
});

describe('cloudWorkspaceActions — profile CRUD, failure & retry', () => {
  it('saves profile only after Supabase confirms, handles failures, and succeeds on retry', async () => {
    let attempt = 0;
    const { deps, calls } = makeSpyDeps({
      async upsertProfile(profile) {
        calls.push({ op: 'upsertProfile', profile });
        attempt += 1;
        if (attempt === 1) {
          return {
            ok: false,
            error: { category: 'network', message: 'Offline right now.' },
          };
        }
        return { ok: true, data: profile };
      },
    });
    const actions = createCloudWorkspaceActions(deps);

    const first = await actions.saveProfile({
      userId: USER_A,
      profile: makeProfile({ displayName: 'Updated Name' }),
      isStale: () => false,
    });
    assert.equal(first.ok, false);
    assert.equal(first.error.category, 'network');

    const retry = await actions.saveProfile({
      userId: USER_A,
      profile: makeProfile({ displayName: 'Updated Name' }),
      isStale: () => false,
    });
    assert.equal(retry.ok, true);
    assert.equal(retry.profile.displayName, 'Updated Name');
    assert.equal(calls.length, 2);
  });
});

describe('cloudWorkspaceActions — project CRUD & demo exclusion', () => {
  it('creates user projects in Supabase and refuses bundled demo project IDs', async () => {
    const { deps, calls } = makeSpyDeps();
    const actions = createCloudWorkspaceActions(deps);

    const demoAttempt = await actions.createUserProject({
      userId: USER_A,
      project: makeProject({ id: 'prj-01', title: 'Demo lighting' }),
      isStale: () => false,
    });
    assert.equal(demoAttempt.ok, false);
    assert.equal(demoAttempt.error.category, 'validation');
    assert.equal(calls.length, 0);

    const userCreate = await actions.createUserProject({
      userId: USER_A,
      project: makeProject({ id: 'prj-user-abc', title: 'My real draft' }),
      isStale: () => false,
    });
    assert.equal(userCreate.ok, true);
    assert.equal(userCreate.record.dbId, CLOUD_UUID);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].op, 'createProject');
  });

  it('keeps demo and unsynced local updates/deletes strictly local with zero Supabase calls', async () => {
    const { deps, calls } = makeSpyDeps();
    const actions = createCloudWorkspaceActions(deps);
    const cloudProjectIds = new Set([CLOUD_UUID]);
    const blockedDemoDbIds = new Set([DEMO_LEGACY_UUID]);

    const updDemo = await actions.updateUserProject({
      userId: USER_A,
      project: makeProject({ id: 'prj-01' }),
      cloudProjectIds,
      blockedDemoDbIds,
      isStale: () => false,
    });
    assert.equal(updDemo.ok, true);
    assert.equal(updDemo.mode, 'local_only');
    assert.equal(updDemo.reason, 'demo');

    const updBlockedDemoDb = await actions.updateUserProject({
      userId: USER_A,
      project: makeProject({ id: DEMO_LEGACY_UUID }),
      cloudProjectIds,
      blockedDemoDbIds,
      isStale: () => false,
    });
    assert.equal(updBlockedDemoDb.ok, true);
    assert.equal(updBlockedDemoDb.mode, 'local_only');
    assert.equal(updBlockedDemoDb.reason, 'demo');

    const updUnsynced = await actions.updateUserProject({
      userId: USER_A,
      project: makeProject({ id: 'prj-local-only' }),
      cloudProjectIds,
      blockedDemoDbIds,
      isStale: () => false,
    });
    assert.equal(updUnsynced.ok, true);
    assert.equal(updUnsynced.mode, 'local_only');
    assert.equal(updUnsynced.reason, 'not_in_cloud');

    const delDemo = await actions.deleteUserProject({
      userId: USER_A,
      projectId: 'prj-02',
      cloudProjectIds,
      blockedDemoDbIds,
      isStale: () => false,
    });
    assert.equal(delDemo.ok, true);
    assert.equal(delDemo.mode, 'local_only');
    assert.equal(delDemo.reason, 'demo');

    // Zero Supabase calls were made!
    assert.equal(calls.length, 0);
  });

  it('routes confirmed cloud project update/delete to Supabase and surfaces RLS/conflict/network errors', async () => {
    let failDelete = true;
    const { deps, calls } = makeSpyDeps({
      async deleteProject(projectId) {
        calls.push({ op: 'deleteProject', projectId });
        if (failDelete) {
          return {
            ok: false,
            error: { category: 'rls', message: 'Access denied.' },
          };
        }
        return { ok: true, data: { deletedId: projectId } };
      },
    });
    const actions = createCloudWorkspaceActions(deps);
    const cloudProjectIds = new Set([CLOUD_UUID]);

    const upd = await actions.updateUserProject({
      userId: USER_A,
      project: makeProject({ id: CLOUD_UUID, title: 'Updated cloud draft' }),
      cloudProjectIds,
      isStale: () => false,
    });
    assert.equal(upd.ok, true);
    assert.equal(upd.mode, 'cloud');
    assert.equal(upd.record.data.title, 'Updated cloud draft');

    const delFail = await actions.deleteUserProject({
      userId: USER_A,
      projectId: CLOUD_UUID,
      cloudProjectIds,
      isStale: () => false,
    });
    assert.equal(delFail.ok, false);
    assert.equal(delFail.error.category, 'rls');

    failDelete = false;
    const delRetry = await actions.deleteUserProject({
      userId: USER_A,
      projectId: CLOUD_UUID,
      cloudProjectIds,
      isStale: () => false,
    });
    assert.equal(delRetry.ok, true);
    assert.equal(delRetry.mode, 'cloud');
    assert.equal(delRetry.deletedId, CLOUD_UUID);
  });

  it('drops stale in-flight write responses after switching authenticated accounts', async () => {
    let activeUser = USER_A;
    let resolveSave;
    const { deps } = makeSpyDeps({
      upsertProfile(profile) {
        return new Promise((resolve) => {
          resolveSave = () => resolve({ ok: true, data: profile });
        });
      },
    });
    const actions = createCloudWorkspaceActions(deps);

    const pending = actions.saveProfile({
      userId: USER_A,
      profile: makeProfile({ displayName: 'User A Write' }),
      isStale: () => activeUser !== USER_A,
    });

    // Switch account before User A's write resolves
    activeUser = USER_B;
    resolveSave();

    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.stale, true);
  });
});
