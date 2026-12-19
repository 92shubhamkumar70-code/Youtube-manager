import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  fromDbContentIdeaRow,
  fromDbCreatorProfileRow,
  fromDbLearningNoteRow,
  fromDbResearchBriefRow,
  isValidIsoDate,
  mapCompetitionLabelToDb,
  mapDbCompetitionLabelToDomain,
  mapDbContentStageToDomain,
  mapDbDemandLabelToDomain,
  mapDbLearningCategoryToDomain,
  mapDbResearchCategoryToDomain,
  mapDbVideoFormatToDomain,
  mapDemandLabelToDb,
  mapLearningCategoryToDb,
  MapperValidationError,
  mapProductionStageToDb,
  mapResearchCategoryToDb,
  mapThumbTone,
  mapVideoFormatToDb,
  toContentIdeaInsert,
  toCreatorProfileInsert,
  toLearningNoteInsert,
  toResearchBriefInsert,
  validateAgentPlansJsonb,
  validateChecklistArray,
  validateMilestonesJsonb,
} from '../supabaseMappers.ts';
import {
  classifyRepositoryError,
  createSupabaseWorkspaceRepository,
} from '../supabaseWorkspaceRepository.ts';

const AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const EVIL_OWNER_ID = '99999999-9999-4999-8999-999999999999';

function makeValidWorkspace() {
  return {
    profile: {
      displayName: 'Creator One',
      handle: '@creatorone',
      niche: 'Video workflows',
      weeklyTarget: '1 Long-form',
      audienceGoal: '10k subs',
      avatarUrl: '',
    },
    milestones: [
      {
        id: 'ms-1',
        phase: 'Days 1-30',
        title: 'Publish weekly',
        targetDate: '2027-01-15',
        metricTarget: '4 videos',
        done: true,
      },
    ],
    agentPlans: {
      'ag-research': true,
      'ag-publishing': false,
    },
    researchBriefs: [
      {
        id: 'res-1',
        title: 'Lighting setup guide',
        category: 'Tutorials',
        demandLabel: 'High',
        competitionLabel: 'Moderate',
        targetAudience: 'Solo creators',
        angle: 'One key light',
        keywordHints: ['lighting', 'desk'],
        notes: 'Keep it practical',
        savedAt: '2026-12-16',
        isLocalDraft: true,
      },
      {
        id: 'res-2',
        title: 'Calm editing pacing',
        category: 'Case Studies',
        demandLabel: 'Emerging',
        competitionLabel: 'Low',
        targetAudience: 'Educators',
        angle: 'Compare curves',
        keywordHints: ['pacing'],
        notes: 'Cite examples',
        savedAt: '2026-12-17',
      },
    ],
    projects: [
      {
        id: 'prj-1',
        title: 'One light three looks',
        alternateTitle: 'Fix flat lighting',
        format: 'Long-form',
        stage: 'Packaging',
        pillar: 'Systems',
        scheduledDate: '2026-12-22',
        targetDuration: '11:30',
        thumbTone: 'amber',
        hookDraft: 'Watch this shift.',
        outline: ['Cold open', 'Demo'],
        thumbnailConcept: 'Split light frame',
        descriptionDraft: 'Guide description',
        chaptersDraft: ['00:00 Intro'],
        tags: ['lighting'],
        productionChecklist: [{ id: 'p1', label: 'Record', done: true }],
        publishChecklist: [{ id: 'pub1', label: 'Title', done: false }],
        isLocalDraft: true,
      },
      {
        id: 'prj-2',
        title: 'Quick echo fix',
        alternateTitle: 'Stop echo',
        format: 'Short',
        stage: 'Ready',
        pillar: 'Audio',
        scheduledDate: null,
        targetDuration: '0:42',
        thumbTone: 'slate',
        hookDraft: 'Listen to this.',
        outline: ['Clap test'],
        thumbnailConcept: 'Mic crop',
        descriptionDraft: 'Short tip',
        chaptersDraft: [],
        tags: ['audio'],
        productionChecklist: [],
        publishChecklist: [],
      },
    ],
    learningNotes: [
      {
        id: 'ln-1',
        title: 'Lead with proof frame',
        category: 'Hook Patterns',
        observation: 'Show finished result first.',
        evidenceContext: 'Higher 0:30 hold.',
        createdAt: '2026-12-14',
        isLocalDraft: true,
      },
    ],
  };
}

/**
 * In-memory mock Supabase client strictly enforcing:
 * - No `.upsert()` calls allowed anywhere (partial unique index rule).
 * - Tracks every table operation, payload, and call order.
 * - Supports injectable insert/select/update/delete failures for retry/RLS tests.
 */
function createMockSupabaseClient(options = {}) {
  const tables = {
    creator_profiles: [...(options.initial?.creator_profiles ?? [])],
    research_briefs: [...(options.initial?.research_briefs ?? [])],
    content_ideas: [...(options.initial?.content_ideas ?? [])],
    learning_notes: [...(options.initial?.learning_notes ?? [])],
  };

  const calls = [];
  const authUser = options.authUser === undefined ? { id: AUTH_USER_ID } : options.authUser;
  const authError = options.authError ?? null;
  const onInsert = options.onInsert ?? null;

  function applyFilters(rows, filters) {
    return rows.filter((row) =>
      filters.every((f) => {
        if (f.type === 'eq') return row[f.col] === f.val;
        if (f.type === 'not_null') return row[f.col] !== null && row[f.col] !== undefined;
        return true;
      }),
    );
  }

  function makeQuery(table) {
    const state = {
      action: 'select',
      payload: null,
      filters: [],
      orderBy: null,
      mode: 'many',
    };

    const execute = async () => {
      calls.push({
        table,
        action: state.action,
        payload: state.payload ? structuredClone(state.payload) : null,
        filters: structuredClone(state.filters),
      });

      if (state.action === 'select') {
        let rows = applyFilters(tables[table], state.filters).map((r) =>
          structuredClone(r),
        );
        if (state.orderBy) {
          const { col, ascending } = state.orderBy;
          rows.sort((a, b) => {
            const av = String(a[col] ?? '');
            const bv = String(b[col] ?? '');
            return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }
        if (state.mode === 'maybeSingle') {
          return { data: rows[0] ?? null, error: null };
        }
        if (state.mode === 'single') {
          if (rows.length === 0) {
            return { data: null, error: { code: 'PGRST116', message: 'No rows' } };
          }
          return { data: rows[0], error: null };
        }
        return { data: rows, error: null };
      }

      if (state.action === 'insert') {
        if (onInsert) {
          const injected = onInsert(table, state.payload, tables[table]);
          if (injected) return injected;
        }
        // Simulate partial unique index on legacy_local_id
        if (
          state.payload &&
          state.payload.legacy_local_id &&
          tables[table].some(
            (r) =>
              r.owner_id === AUTH_USER_ID &&
              r.legacy_local_id === state.payload.legacy_local_id,
          )
        ) {
          return {
            data: null,
            error: {
              code: '23505',
              message: `duplicate key value violates unique constraint "${table}_owner_legacy_id"`,
            },
          };
        }
        if (
          table === 'creator_profiles' &&
          tables[table].some((r) => r.owner_id === AUTH_USER_ID)
        ) {
          return {
            data: null,
            error: {
              code: '23505',
              message: 'duplicate key value violates unique constraint "uq_creator_profiles_owner"',
            },
          };
        }

        const now = '2026-12-19T12:00:00Z';
        const row = {
          id: randomUUID(),
          owner_id: AUTH_USER_ID, // simulates PostgreSQL DEFAULT auth.uid()
          roadmap_milestones: [],
          agent_plans: {},
          research_brief_id: null,
          video_id: null,
          created_at: now,
          updated_at: now,
          ...structuredClone(state.payload),
        };
        tables[table].push(row);
        return { data: structuredClone(row), error: null };
      }

      if (state.action === 'update') {
        const matched = applyFilters(tables[table], state.filters);
        if (matched.length === 0) {
          return { data: state.mode === 'maybeSingle' ? null : [], error: null };
        }
        const updated = matched.map((row) => {
          Object.assign(row, structuredClone(state.payload), {
            updated_at: '2026-12-19T12:05:00Z',
          });
          return structuredClone(row);
        });
        if (state.mode === 'maybeSingle') {
          return { data: updated[0] ?? null, error: null };
        }
        return { data: updated, error: null };
      }

      if (state.action === 'delete') {
        const matched = new Set(applyFilters(tables[table], state.filters));
        const deleted = [];
        tables[table] = tables[table].filter((row) => {
          if (matched.has(row)) {
            deleted.push({ id: row.id });
            return false;
          }
          return true;
        });
        return { data: deleted, error: null };
      }

      return { data: null, error: { message: 'Unsupported mock action' } };
    };

    const builder = {
      select() {
        return builder;
      },
      insert(payload) {
        state.action = 'insert';
        state.payload = payload;
        return builder;
      },
      update(payload) {
        state.action = 'update';
        state.payload = payload;
        return builder;
      },
      delete() {
        state.action = 'delete';
        return builder;
      },
      upsert() {
        throw new Error(
          'FORBIDDEN: .upsert() must not be called on tables with partial unique indexes.',
        );
      },
      eq(col, val) {
        state.filters.push({ type: 'eq', col, val });
        return builder;
      },
      not(col, op, val) {
        if (op === 'is' && val === null) {
          state.filters.push({ type: 'not_null', col });
        }
        return builder;
      },
      order(col, opts = {}) {
        state.orderBy = { col, ascending: Boolean(opts.ascending) };
        return builder;
      },
      maybeSingle() {
        state.mode = 'maybeSingle';
        return execute();
      },
      single() {
        state.mode = 'single';
        return execute();
      },
      then(resolve, reject) {
        return execute().then(resolve, reject);
      },
    };
    return builder;
  }

  const client = {
    auth: {
      async getUser() {
        if (authError) return { data: { user: null }, error: authError };
        return { data: { user: authUser }, error: null };
      },
    },
    from(table) {
      if (table.includes('oauth_tokens')) {
        throw new Error('SECURITY VIOLATION: client accessed private.channel_oauth_tokens');
      }
      if (!(table in tables)) {
        throw new Error(`Unexpected table: ${table}`);
      }
      return makeQuery(table);
    },
  };

  return { client, tables, calls };
}

describe('supabaseMappers — enums', () => {
  it('round-trips every supported enum value cleanly', () => {
    for (const val of ['Long-form', 'Short', 'Live']) {
      assert.equal(mapDbVideoFormatToDomain(mapVideoFormatToDb(val)), val);
    }
    for (const val of ['Idea', 'Scripting', 'Recording', 'Editing', 'Packaging', 'Ready']) {
      assert.equal(mapDbContentStageToDomain(mapProductionStageToDb(val)), val);
    }
    for (const val of ['slate', 'amber', 'crimson', 'steel']) {
      assert.equal(mapThumbTone(val), val);
    }
    for (const val of ['Tutorials', 'Breakdowns', 'Case Studies', 'Shorts']) {
      assert.equal(mapDbResearchCategoryToDomain(mapResearchCategoryToDb(val)), val);
    }
    for (const val of ['High', 'Medium', 'Emerging']) {
      assert.equal(mapDbDemandLabelToDomain(mapDemandLabelToDb(val)), val);
    }
    for (const val of ['Low', 'Moderate', 'Competitive']) {
      assert.equal(mapDbCompetitionLabelToDomain(mapCompetitionLabelToDb(val)), val);
    }
    for (const val of ['Hook Patterns', 'Pacing', 'Thumbnails', 'Titles']) {
      assert.equal(mapDbLearningCategoryToDomain(mapLearningCategoryToDb(val)), val);
    }
  });

  it('rejects unsupported DB stage "archived" and invalid enum strings', () => {
    assert.throws(
      () => mapDbContentStageToDomain('archived'),
      (err) => err instanceof MapperValidationError && err.field === 'stage',
    );
    assert.throws(
      () => mapVideoFormatToDb('Podcast'),
      (err) => err instanceof MapperValidationError && err.field === 'format',
    );
    assert.throws(
      () => mapThumbTone('neon'),
      (err) => err instanceof MapperValidationError && err.field === 'thumb_tone',
    );
  });
});

describe('supabaseMappers — dates & LearningNote mapping', () => {
  it('validates strict YYYY-MM-DD calendar dates', () => {
    assert.equal(isValidIsoDate('2024-02-29'), true);
    assert.equal(isValidIsoDate('2026-12-19'), true);
    assert.equal(isValidIsoDate('2026-02-29'), false);
    assert.equal(isValidIsoDate('2026-02-30'), false);
    assert.equal(isValidIsoDate('2026-13-01'), false);
    assert.equal(isValidIsoDate('2026-12-19T00:00:00Z'), false);
    assert.equal(isValidIsoDate('12/19/2026'), false);
    assert.equal(isValidIsoDate('not-a-date'), false);
  });

  it('maps LearningNote.createdAt to note_date (not created_at) and preserves legacy_local_id', () => {
    const note = {
      id: 'ln-abc',
      title: 'Cold open wins',
      category: 'Hook Patterns',
      observation: 'Start with proof.',
      evidenceContext: 'Dec 12 upload',
      createdAt: '2026-12-14',
      isLocalDraft: true,
    };

    const insertDto = toLearningNoteInsert(note);
    assert.equal(insertDto.note_date, '2026-12-14');
    assert.equal(insertDto.category, 'hook_patterns');
    assert.equal(insertDto.legacy_local_id, 'ln-abc');
    assert.equal(insertDto.is_demo, false);
    assert.equal('id' in insertDto, false);
    assert.equal('owner_id' in insertDto, false);
    assert.equal('created_at' in insertDto, false);

    const dbUuid = randomUUID();
    const mapped = fromDbLearningNoteRow({
      id: dbUuid,
      owner_id: AUTH_USER_ID,
      video_id: null,
      title: 'Cold open wins',
      category: 'hook_patterns',
      observation: 'Start with proof.',
      evidence_context: 'Dec 12 upload',
      note_date: '2026-12-14',
      is_local_draft: true,
      is_demo: false,
      legacy_local_id: 'ln-abc',
      created_at: '2026-12-19T08:00:00Z',
      updated_at: '2026-12-19T08:00:00Z',
    });

    assert.equal(mapped.dbId, dbUuid);
    assert.equal(mapped.legacyLocalId, 'ln-abc');
    assert.equal(mapped.data.id, dbUuid);
    assert.equal(mapped.data.createdAt, '2026-12-14');
  });

  it('rejects invalid dates on LearningNote, ResearchBrief, and ContentProject', () => {
    const ws = makeValidWorkspace();
    assert.throws(
      () => toLearningNoteInsert({ ...ws.learningNotes[0], createdAt: '2026-02-30' }),
      MapperValidationError,
    );
    assert.throws(
      () => toResearchBriefInsert({ ...ws.researchBriefs[0], savedAt: 'bad-date' }),
      MapperValidationError,
    );
    assert.throws(
      () => toContentIdeaInsert({ ...ws.projects[0], scheduledDate: '2026-99-01' }),
      MapperValidationError,
    );
  });
});

describe('supabaseMappers — JSONB & required fields', () => {
  it('validates milestones, agent_plans, and checklist JSONB structures strictly', () => {
    assert.throws(() => validateMilestonesJsonb({}), MapperValidationError);
    assert.throws(
      () =>
        validateMilestonesJsonb([
          { id: 'm1', phase: 'P1', title: 'T', targetDate: 'invalid', metricTarget: '', done: false },
        ]),
      MapperValidationError,
    );
    assert.throws(
      () =>
        validateMilestonesJsonb([
          { id: 'm1', phase: 'P1', title: 'T', targetDate: '2027-01-01', metricTarget: '', done: 'yes' },
        ]),
      MapperValidationError,
    );

    assert.throws(() => validateAgentPlansJsonb([]), MapperValidationError);
    assert.throws(() => validateAgentPlansJsonb({ '': true }), MapperValidationError);
    assert.throws(() => validateAgentPlansJsonb({ 'ag-1': 'true' }), MapperValidationError);

    assert.throws(() => validateChecklistArray('bad', 'production_checklist'), MapperValidationError);
    assert.throws(
      () => validateChecklistArray([{ id: '', label: 'Step', done: false }], 'production_checklist'),
      MapperValidationError,
    );
    assert.throws(
      () => validateChecklistArray([{ id: 'c1', label: 'Step', done: 1 }], 'production_checklist'),
      MapperValidationError,
    );
  });

  it('never invents values for missing required fields', () => {
    const ws = makeValidWorkspace();
    assert.throws(
      () => toCreatorProfileInsert({ ...ws.profile, displayName: '   ' }),
      MapperValidationError,
    );
    assert.throws(
      () => toContentIdeaInsert({ ...ws.projects[0], title: '' }),
      MapperValidationError,
    );
    assert.throws(
      () => toContentIdeaInsert({ ...ws.projects[0], id: '' }),
      MapperValidationError,
    );
    assert.throws(
      () => toResearchBriefInsert({ ...ws.researchBriefs[0], title: ' ' }),
      MapperValidationError,
    );
    assert.throws(
      () => toLearningNoteInsert({ ...ws.learningNotes[0], title: '' }),
      MapperValidationError,
    );
  });

  it('validates DB rows strictly when reading back', () => {
    assert.throws(
      () =>
        fromDbCreatorProfileRow({
          id: 'not-a-uuid',
          owner_id: AUTH_USER_ID,
          display_name: 'Valid',
          handle: '',
          niche: '',
          weekly_target: '',
          audience_goal: '',
          avatar_url: null,
          roadmap_milestones: [],
          agent_plans: {},
          created_at: '',
          updated_at: '',
        }),
      MapperValidationError,
    );

    assert.throws(
      () =>
        fromDbContentIdeaRow({
          id: randomUUID(),
          owner_id: AUTH_USER_ID,
          research_brief_id: null,
          title: 'Archived draft',
          alternate_title: '',
          format: 'long_form',
          stage: 'archived',
          pillar: '',
          scheduled_date: null,
          target_duration: '',
          thumbnail_url: null,
          thumb_tone: 'slate',
          hook_draft: '',
          outline: [],
          thumbnail_concept: '',
          description_draft: '',
          chapters_draft: [],
          tags: [],
          production_checklist: [],
          publish_checklist: [],
          is_local_draft: false,
          is_demo: false,
          legacy_local_id: null,
          created_at: '',
          updated_at: '',
        }),
      MapperValidationError,
    );
  });
});

describe('supabaseWorkspaceRepository — security & error classification', () => {
  it('blocks every operation when unauthenticated without querying tables', async () => {
    const mock = createMockSupabaseClient({ authUser: null });
    const repo = createSupabaseWorkspaceRepository(async () => mock.client);

    const loadRes = await repo.loadRemoteWorkspace();
    assert.equal(loadRes.ok, false);
    assert.equal(loadRes.error.category, 'auth');

    const importRes = await repo.importLocalWorkspaceToSupabase(makeValidWorkspace());
    assert.equal(importRes.ok, false);
    assert.equal(importRes.errors[0].category, 'auth');

    assert.equal(mock.calls.length, 0);
  });

  it('never accepts owner_id or id from imported records', async () => {
    const mock = createMockSupabaseClient();
    const repo = createSupabaseWorkspaceRepository(async () => mock.client);

    const ws = makeValidWorkspace();
    // Inject spoofed owner_id / ownerId values matching an untrusted JSON import
    const poisoned = {
      ...ws,
      profile: { ...ws.profile, owner_id: EVIL_OWNER_ID, ownerId: EVIL_OWNER_ID },
      researchBriefs: ws.researchBriefs.map((b) => ({
        ...b,
        owner_id: EVIL_OWNER_ID,
        ownerId: EVIL_OWNER_ID,
      })),
      projects: ws.projects.map((p) => ({
        ...p,
        owner_id: EVIL_OWNER_ID,
        ownerId: EVIL_OWNER_ID,
      })),
      learningNotes: ws.learningNotes.map((n) => ({
        ...n,
        owner_id: EVIL_OWNER_ID,
        ownerId: EVIL_OWNER_ID,
      })),
    };

    const report = await repo.importLocalWorkspaceToSupabase(poisoned);
    assert.equal(report.ok, true);
    assert.equal(report.totals.imported, 6);

    const insertCalls = mock.calls.filter((c) => c.action === 'insert');
    assert.equal(insertCalls.length, 6);

    for (const call of insertCalls) {
      assert.equal('owner_id' in call.payload, false);
      assert.equal('ownerId' in call.payload, false);
      assert.equal('id' in call.payload, false);
    }

    // All stored rows received owner_id from simulated auth.uid(), never EVIL_OWNER_ID.
    for (const table of Object.values(mock.tables)) {
      for (const row of table) {
        assert.equal(row.owner_id, AUTH_USER_ID);
      }
    }
  });

  it('refuses to invent display_name in saveMilestones / saveAgentPlans when profile does not exist', async () => {
    const mock = createMockSupabaseClient();
    const repo = createSupabaseWorkspaceRepository(async () => mock.client);

    const mRes = await repo.saveMilestones(makeValidWorkspace().milestones);
    assert.equal(mRes.ok, false);
    assert.equal(mRes.error.category, 'validation');

    const aRes = await repo.saveAgentPlans({ 'ag-research': true });
    assert.equal(aRes.ok, false);
    assert.equal(aRes.error.category, 'validation');
  });

  it('classifies auth, rls, validation, conflict, network, and redacts sensitive tokens', () => {
    assert.equal(classifyRepositoryError({ code: '42501', message: 'permission denied' }).category, 'rls');
    assert.equal(classifyRepositoryError({ code: '23505', message: 'duplicate key' }).category, 'conflict');
    assert.equal(classifyRepositoryError({ code: '22007', message: 'invalid input syntax for type date' }).category, 'validation');
    assert.equal(classifyRepositoryError({ code: 'PGRST301', message: 'JWT expired' }).category, 'auth');
    assert.equal(classifyRepositoryError(new TypeError('Failed to fetch')).category, 'network');
    assert.equal(classifyRepositoryError({ message: 'weird failure' }).category, 'unknown');

    const redacted = classifyRepositoryError({
      message: 'Failed with Bearer abc.def.ghi and sb_secret_1234567890abcdef',
    });
    assert.equal(redacted.message.includes('abc.def.ghi'), false);
    assert.equal(redacted.message.includes('sb_secret_1234567890abcdef'), false);
  });
});

describe('supabaseWorkspaceRepository — import order, duplicate handling & partial-failure retry', () => {
  it('imports in order, skips existing legacy_local_id rows, and handles 23505 races as skipped', async () => {
    const existingBriefId = randomUUID();
    const mock = createMockSupabaseClient({
      initial: {
        research_briefs: [
          {
            id: existingBriefId,
            owner_id: AUTH_USER_ID,
            title: 'Existing cloud title — must not be overwritten',
            category: 'tutorials',
            demand_label: 'high',
            competition_label: 'moderate',
            target_audience: '',
            angle: '',
            keyword_hints: [],
            notes: '',
            saved_at: '2026-12-01',
            is_local_draft: false,
            is_demo: false,
            legacy_local_id: 'res-1',
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          },
        ],
      },
      onInsert(table, payload) {
        if (table === 'content_ideas' && payload.legacy_local_id === 'prj-1') {
          // Simulate concurrent insert race hitting PostgreSQL 23505
          return {
            data: null,
            error: { code: '23505', message: 'duplicate key value violates unique constraint' },
          };
        }
        return null;
      },
    });

    const repo = createSupabaseWorkspaceRepository(async () => mock.client);
    const report = await repo.importLocalWorkspaceToSupabase(makeValidWorkspace());

    assert.equal(report.ok, true);
    assert.deepEqual(report.profile, { imported: 1, skipped: 0, failed: 0 });
    assert.deepEqual(report.researchBriefs, { imported: 1, skipped: 1, failed: 0 });
    assert.deepEqual(report.projects, { imported: 1, skipped: 1, failed: 0 });
    assert.deepEqual(report.learningNotes, { imported: 1, skipped: 0, failed: 0 });
    assert.deepEqual(report.totals, { imported: 4, skipped: 2, failed: 0 });

    // Confirm existing cloud brief was NOT overwritten
    const preserved = mock.tables.research_briefs.find((r) => r.id === existingBriefId);
    assert.equal(preserved.title, 'Existing cloud title — must not be overwritten');

    // Confirm strict import order: profile -> briefs -> projects -> notes
    const insertTables = mock.calls.filter((c) => c.action === 'insert').map((c) => c.table);
    assert.deepEqual(insertTables, [
      'creator_profiles',
      'research_briefs',
      'content_ideas', // prj-1 race hit 23505
      'content_ideas', // prj-2 imported
      'learning_notes',
    ]);
  });

  it('reports partial failures cleanly and retries safely without duplicates', async () => {
    let failTransient = true;
    const mock = createMockSupabaseClient({
      onInsert(table, payload) {
        if (failTransient && table === 'research_briefs' && payload.legacy_local_id === 'res-2') {
          return { data: null, error: new TypeError('Failed to fetch') };
        }
        if (failTransient && table === 'content_ideas' && payload.legacy_local_id === 'prj-1') {
          return {
            data: null,
            error: { code: '42501', message: 'new row violates row-level security policy' },
          };
        }
        return null;
      },
    });

    const repo = createSupabaseWorkspaceRepository(async () => mock.client);
    const ws = makeValidWorkspace();

    // First attempt: partial failure on res-2 (network) and prj-1 (rls)
    const first = await repo.importLocalWorkspaceToSupabase(ws);
    assert.equal(first.ok, false);
    assert.deepEqual(first.totals, { imported: 4, skipped: 0, failed: 2 });
    assert.deepEqual(
      first.errors.map((e) => e.category).sort(),
      ['network', 'rls'],
    );

    // Retry after transient issues clear: previously succeeded 4 rows are skipped,
    // only res-2 and prj-1 are inserted. Zero duplicates created.
    failTransient = false;
    const second = await repo.importLocalWorkspaceToSupabase(ws);
    assert.equal(second.ok, true);
    assert.deepEqual(second.totals, { imported: 2, skipped: 4, failed: 0 });
    assert.equal(mock.tables.creator_profiles.length, 1);
    assert.equal(mock.tables.research_briefs.length, 2);
    assert.equal(mock.tables.content_ideas.length, 2);
    assert.equal(mock.tables.learning_notes.length, 1);
  });

  it('uses legacy_local_id safely for updateProject/deleteProject with non-UUID IDs and reports malformed DB rows as warnings', async () => {
    const mock = createMockSupabaseClient();
    const repo = createSupabaseWorkspaceRepository(async () => mock.client);
    const ws = makeValidWorkspace();

    const created = await repo.createProject(ws.projects[0]);
    assert.equal(created.ok, true);
    assert.equal(created.data.legacyLocalId, 'prj-1');

    // Update using legacy string ID resolves to `legacy_local_id`, not UUID `id`
    const updated = await repo.updateProject({ ...ws.projects[0], title: 'Updated title' });
    assert.equal(updated.ok, true);
    assert.equal(updated.data.data.title, 'Updated title');
    const lastUpdate = mock.calls.filter((c) => c.action === 'update').at(-1);
    assert.deepEqual(lastUpdate.filters, [
      { type: 'eq', col: 'legacy_local_id', val: 'prj-1' },
    ]);

    // Insert a DB row with unsupported stage 'archived' to verify loadRemoteWorkspace warns cleanly
    mock.tables.content_ideas.push({
      id: randomUUID(),
      owner_id: AUTH_USER_ID,
      research_brief_id: null,
      title: 'Old archived item',
      alternate_title: '',
      format: 'long_form',
      stage: 'archived',
      pillar: '',
      scheduled_date: null,
      target_duration: '',
      thumbnail_url: null,
      thumb_tone: 'slate',
      hook_draft: '',
      outline: [],
      thumbnail_concept: '',
      description_draft: '',
      chapters_draft: [],
      tags: [],
      production_checklist: [],
      publish_checklist: [],
      is_local_draft: false,
      is_demo: false,
      legacy_local_id: 'prj-old',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });

    const loaded = await repo.loadRemoteWorkspace();
    assert.equal(loaded.ok, true);
    assert.equal(loaded.data.projects.length, 1);
    assert.equal(loaded.data.warnings.length, 1);
    assert.equal(loaded.data.warnings[0].category, 'validation');

    const deleted = await repo.deleteProject('prj-1');
    assert.equal(deleted.ok, true);
    const missingDelete = await repo.deleteProject('prj-does-not-exist');
    assert.equal(missingDelete.ok, false);
    assert.equal(missingDelete.error.category, 'rls');
  });
});
