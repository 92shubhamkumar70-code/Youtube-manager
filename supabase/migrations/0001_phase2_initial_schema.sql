-- ============================================================================
-- YouTube AI Growth Partner — Phase 2 Initial Schema (NEW UNTESTED DRAFT)
-- File: supabase/migrations/0001_phase2_initial_schema.sql
--
-- STATUS:
--   - NEW DRAFT authored directly from Phase 1.5 source files:
--       src/types/domain.ts
--       src/services/workspaceRepository.ts
--       src/data/demoData.ts
--       src/pages/SettingsPage.tsx
--       src/App.tsx
--   - NOT a verbatim reconstruction of prior truncated chat Parts 1-5.
--   - NOT executed, NOT PostgreSQL-tested, and NOT production-ready.
--
-- TARGET:
--   - Brand-new Supabase PostgreSQL 15+ project (NOT rerunnable / idempotent).
--   - Uses PostgreSQL 15+ column-scoped `on delete set null (<fk_col>)` on
--     composite owner-scoped foreign keys so deleting a parent never nulls
--     `owner_id`.
--   - Single personal creator workspace (no SaaS, billing, orgs, or teams).
--
-- REQUIRED OUT-OF-BAND PREREQUISITES (DO NOT PUT PASSWORDS IN GIT OR SQL):
--   1. Confirm PostgreSQL version is 15+:
--        show server_version;
--   2. Create the dedicated passwordless backend role BEFORE running this file:
--        create role yt_oauth_backend
--          with login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
--      Then set its password strictly over interactive TLS `psql` (never in
--      Git, migration files, or saved Supabase SQL Editor scripts):
--        \password yt_oauth_backend
--      (Until a password is set, PostgreSQL rejects password logins.)
--   3. In Supabase Dashboard -> Settings -> API -> Exposed schemas, verify
--      `private` is NOT listed (only `public` / required Supabase schemas).
--   4. After creating your personal auth account, disable public signups if
--      keeping this strictly single-creator.
--
-- SECURITY NOTES:
--   - Zero passwords, API keys, OAuth tokens, or encryption keys exist here.
--   - `private.channel_oauth_tokens` is revoked from PUBLIC, anon,
--     authenticated, and service_role. Access exclusively via a direct TLS
--     Node.js PostgreSQL connection using `yt_oauth_backend` inside an
--     explicit transaction calling `select set_config('app.current_owner_id', $1, true);`
--     where `$1` is derived strictly from a verified server-side session JWT.
--     (`app.current_owner_id` is a trusted backend-supplied session GUC, NOT
--     an independently authenticated DB identity.)
--   - `approval_logs` allows client `INSERT` ONLY with
--     `approval_source = 'client'`. Before enabling live YouTube publishing,
--     the backend must independently verify approval against an immutable
--     payload SHA-256 hash and perform an atomic `publish_jobs` state claim
--     (and ideally revoke client `INSERT` on `approval_logs`).
-- ============================================================================

begin;

-- ============================================================================
-- 1. PRIVATE SCHEMA & SHARED TRIGGER FUNCTIONS
-- ============================================================================

create schema private;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================================
-- 2. PUBLIC APPLICATION TABLES (19 TABLES)
-- ============================================================================

-- 2.1 Creator profile (one row per owner; also holds Phase 1.5 roadmap
--     milestones and agent blueprint toggles as jsonb until normalized later)
create table public.creator_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null,
  handle text not null default '',
  niche text not null default '',
  weekly_target text not null default '',
  audience_goal text not null default '',
  avatar_url text,
  roadmap_milestones jsonb not null default '[]'::jsonb
    check (jsonb_typeof(roadmap_milestones) = 'array'),
  agent_plans jsonb not null default '{}'::jsonb
    check (jsonb_typeof(agent_plans) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_creator_profiles_owner unique (owner_id),
  constraint uq_creator_profiles_owner_id unique (owner_id, id)
);

-- 2.2 Connected YouTube channel metadata (NO OAuth tokens stored here)
create table public.channel_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  youtube_channel_id text,
  channel_title text not null,
  channel_handle text,
  custom_url text,
  avatar_url text,
  subscriber_count bigint check (subscriber_count is null or subscriber_count >= 0),
  video_count integer check (video_count is null or video_count >= 0),
  total_view_count bigint check (total_view_count is null or total_view_count >= 0),
  connection_status text not null default 'pending'
    check (connection_status in ('pending', 'connected', 'needs_reauth', 'disconnected')),
  granted_scopes text[] not null default '{}'::text[],
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_channel_connections_owner_id unique (owner_id, id)
);

-- 2.3 Published video catalog & summary metrics (aligned to VideoRecord)
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  channel_connection_id uuid,
  youtube_video_id text,
  title text not null,
  format text not null
    check (format in ('long_form', 'short', 'live')),
  published_at timestamptz,
  duration_sec integer check (duration_sec is null or duration_sec >= 0),
  views bigint not null default 0 check (views >= 0),
  watch_hours numeric(12,2) not null default 0 check (watch_hours >= 0),
  ctr_pct numeric(5,2) check (ctr_pct is null or (ctr_pct >= 0 and ctr_pct <= 100)),
  avg_view_duration_sec integer check (avg_view_duration_sec is null or avg_view_duration_sec >= 0),
  avg_percentage_viewed numeric(5,2)
    check (avg_percentage_viewed is null or avg_percentage_viewed >= 0),
  subscribers_gained integer not null default 0,
  likes bigint not null default 0 check (likes >= 0),
  comments bigint not null default 0 check (comments >= 0),
  thumbnail_url text,
  thumb_tone text not null default 'slate'
    check (thumb_tone in ('slate', 'amber', 'crimson', 'steel')),
  summary text not null default '',
  retention_curve jsonb not null default '[]'::jsonb
    check (jsonb_typeof(retention_curve) = 'array'),
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_videos_owner_id unique (owner_id, id),
  constraint fk_videos_channel_connection
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete set null (channel_connection_id)
);

-- 2.4 Daily per-video analytics snapshots
create table public.daily_video_analytics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  video_id uuid not null,
  metric_date date not null,
  views bigint not null default 0 check (views >= 0),
  watch_hours numeric(12,2) not null default 0 check (watch_hours >= 0),
  impressions bigint check (impressions is null or impressions >= 0),
  ctr_pct numeric(5,2) check (ctr_pct is null or (ctr_pct >= 0 and ctr_pct <= 100)),
  avg_view_duration_sec integer check (avg_view_duration_sec is null or avg_view_duration_sec >= 0),
  avg_percentage_viewed numeric(5,2)
    check (avg_percentage_viewed is null or avg_percentage_viewed >= 0),
  subscribers_gained integer not null default 0 check (subscribers_gained >= 0),
  subscribers_lost integer not null default 0 check (subscribers_lost >= 0),
  likes integer not null default 0 check (likes >= 0),
  comments integer not null default 0 check (comments >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_daily_video_analytics_owner_id unique (owner_id, id),
  constraint uq_daily_video_analytics_video_date unique (owner_id, video_id, metric_date),
  constraint fk_daily_video_analytics_video
    foreign key (owner_id, video_id)
    references public.videos (owner_id, id)
    on delete cascade
);

-- 2.5 Daily channel-level analytics snapshots (aligned to DailyMetricPoint +
--     TrafficSource[]). Multi-channel uniqueness enforced via two partial
--     unique indexes in Section 4 (NOT unique(owner_id, metric_date)).
create table public.channel_analytics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  channel_connection_id uuid,
  metric_date date not null,
  views bigint not null default 0 check (views >= 0),
  watch_hours numeric(12,2) not null default 0 check (watch_hours >= 0),
  impressions bigint check (impressions is null or impressions >= 0),
  ctr_pct numeric(5,2) check (ctr_pct is null or (ctr_pct >= 0 and ctr_pct <= 100)),
  subscribers_delta integer not null default 0,
  subscribers_total integer check (subscribers_total is null or subscribers_total >= 0),
  traffic_sources jsonb not null default '[]'::jsonb
    check (jsonb_typeof(traffic_sources) = 'array'),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_channel_analytics_owner_id unique (owner_id, id),
  constraint fk_channel_analytics_channel_connection
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete set null (channel_connection_id)
);

-- 2.6 Saved topic research briefs (aligned to ResearchBrief)
create table public.research_briefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  category text not null
    check (category in ('tutorials', 'breakdowns', 'case_studies', 'shorts')),
  demand_label text not null
    check (demand_label in ('high', 'medium', 'emerging')),
  competition_label text not null
    check (competition_label in ('low', 'moderate', 'competitive')),
  target_audience text not null default '',
  angle text not null default '',
  keyword_hints text[] not null default '{}'::text[],
  notes text not null default '',
  saved_at date not null default current_date,
  is_local_draft boolean not null default false,
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_research_briefs_owner_id unique (owner_id, id)
);

-- 2.7 Reference channel items & research sources (aligned to ReferenceChannelItem)
create table public.research_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  research_brief_id uuid,
  source_type text not null default 'reference_video'
    check (source_type in ('reference_video', 'channel', 'search_result', 'article', 'manual_note')),
  channel_name text not null default '',
  video_concept text not null,
  format text not null
    check (format in ('long_form', 'short', 'live')),
  source_url text,
  external_video_id text,
  hook_observation text not null default '',
  views_label text not null default '',
  ratio_note text not null default '',
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_research_sources_owner_id unique (owner_id, id),
  constraint fk_research_sources_brief
    foreign key (owner_id, research_brief_id)
    references public.research_briefs (owner_id, id)
    on delete set null (research_brief_id)
);

-- 2.8 Video production pipeline items (aligned to ContentProject)
create table public.content_ideas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  research_brief_id uuid,
  title text not null,
  alternate_title text not null default '',
  format text not null
    check (format in ('long_form', 'short', 'live')),
  stage text not null default 'idea'
    check (stage in ('idea', 'scripting', 'recording', 'editing', 'packaging', 'ready', 'archived')),
  pillar text not null default '',
  scheduled_date date,
  target_duration text not null default '',
  thumbnail_url text,
  thumb_tone text not null default 'slate'
    check (thumb_tone in ('slate', 'amber', 'crimson', 'steel')),
  hook_draft text not null default '',
  outline text[] not null default '{}'::text[],
  thumbnail_concept text not null default '',
  description_draft text not null default '',
  chapters_draft text[] not null default '{}'::text[],
  tags text[] not null default '{}'::text[],
  production_checklist jsonb not null default '[]'::jsonb
    check (jsonb_typeof(production_checklist) = 'array'),
  publish_checklist jsonb not null default '[]'::jsonb
    check (jsonb_typeof(publish_checklist) = 'array'),
  is_local_draft boolean not null default false,
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_content_ideas_owner_id unique (owner_id, id),
  constraint fk_content_ideas_brief
    foreign key (owner_id, research_brief_id)
    references public.research_briefs (owner_id, id)
    on delete set null (research_brief_id)
);

-- 2.9 Actionable growth recommendations (aligned to RecommendationItem)
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  video_id uuid,
  content_idea_id uuid,
  title text not null,
  category text not null
    check (category in ('packaging', 'retention', 'topic_gap', 'cadence')),
  rationale text not null default '',
  suggested_action text not null default '',
  target_page text not null default 'overview'
    check (target_page in (
      'overview', 'analytics', 'research', 'strategy', 'studio',
      'calendar', 'publishing', 'agents', 'learning', 'settings'
    )),
  source_label text not null default '',
  status text not null default 'open'
    check (status in ('open', 'accepted', 'dismissed', 'done')),
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_recommendations_owner_id unique (owner_id, id),
  constraint fk_recommendations_video
    foreign key (owner_id, video_id)
    references public.videos (owner_id, id)
    on delete set null (video_id),
  constraint fk_recommendations_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id)
);

-- 2.10 Versioned scripts attached to content ideas
create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid not null,
  version_number integer not null default 1 check (version_number >= 1),
  is_current boolean not null default false,
  hook_text text not null default '',
  body_markdown text not null default '',
  beat_sheet jsonb not null default '[]'::jsonb
    check (jsonb_typeof(beat_sheet) = 'array'),
  visual_notes text not null default '',
  estimated_duration_sec integer check (estimated_duration_sec is null or estimated_duration_sec >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'review', 'approved', 'archived')),
  created_by text not null default 'creator'
    check (created_by in ('creator', 'agent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_scripts_owner_id unique (owner_id, id),
  constraint uq_scripts_idea_version unique (owner_id, content_idea_id, version_number),
  constraint fk_scripts_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete cascade
);

-- 2.11 Media asset metadata (binaries live in external/Supabase Storage)
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid,
  asset_type text not null
    check (asset_type in ('video_master', 'audio_track', 'thumbnail', 'b_roll', 'caption', 'graphic', 'other')),
  storage_bucket text,
  storage_path text,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  duration_sec numeric(10,2) check (duration_sec is null or duration_sec >= 0),
  width_px integer check (width_px is null or width_px > 0),
  height_px integer check (height_px is null or height_px > 0),
  checksum_sha256 text
    check (checksum_sha256 is null or checksum_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'ready'
    check (status in ('uploading', 'ready', 'archived', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_media_assets_owner_id unique (owner_id, id),
  constraint fk_media_assets_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id)
);

-- 2.12 Server-side rendering / processing job records
create table public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid,
  script_id uuid,
  output_media_asset_id uuid,
  job_type text not null
    check (job_type in ('voiceover', 'thumbnail_render', 'caption_burn', 'video_export', 'preview_clip')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  input_params jsonb not null default '{}'::jsonb
    check (jsonb_typeof(input_params) = 'object'),
  error_message text,
  attempts integer not null default 0 check (attempts >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_render_jobs_owner_id unique (owner_id, id),
  constraint fk_render_jobs_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id),
  constraint fk_render_jobs_script
    foreign key (owner_id, script_id)
    references public.scripts (owner_id, id)
    on delete set null (script_id),
  constraint fk_render_jobs_output_media
    foreign key (owner_id, output_media_asset_id)
    references public.media_assets (owner_id, id)
    on delete set null (output_media_asset_id)
);

-- 2.13 Publish-ready metadata + asset snapshot awaiting approval
create table public.content_packages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid,
  channel_connection_id uuid,
  script_id uuid,
  video_media_asset_id uuid,
  thumbnail_media_asset_id uuid,
  package_version integer not null default 1 check (package_version >= 1),
  title text not null,
  alternate_title text not null default '',
  description text not null default '',
  chapters text[] not null default '{}'::text[],
  tags text[] not null default '{}'::text[],
  format text not null
    check (format in ('long_form', 'short', 'live')),
  visibility text not null default 'private'
    check (visibility in ('private', 'unlisted', 'public')),
  scheduled_publish_at timestamptz,
  payload_sha256 text
    check (payload_sha256 is null or payload_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'approved', 'scheduled', 'published', 'superseded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_content_packages_owner_id unique (owner_id, id),
  constraint fk_content_packages_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id),
  constraint fk_content_packages_channel_connection
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete set null (channel_connection_id),
  constraint fk_content_packages_script
    foreign key (owner_id, script_id)
    references public.scripts (owner_id, id)
    on delete set null (script_id),
  constraint fk_content_packages_video_asset
    foreign key (owner_id, video_media_asset_id)
    references public.media_assets (owner_id, id)
    on delete set null (video_media_asset_id),
  constraint fk_content_packages_thumbnail_asset
    foreign key (owner_id, thumbnail_media_asset_id)
    references public.media_assets (owner_id, id)
    on delete set null (thumbnail_media_asset_id)
);

-- 2.14 Append-only approval log (NO updated_at; client inserts restricted to
--      approval_source = 'client' via RLS WITH CHECK)
create table public.approval_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_type text not null
    check (entity_type in ('content_package', 'script', 'experiment', 'agent_task')),
  entity_id uuid not null,
  content_package_id uuid,
  decision text not null
    check (decision in ('approved', 'rejected', 'changes_requested', 'revoked')),
  approval_source text not null default 'client'
    check (approval_source in ('client', 'backend_verified')),
  approved_payload_sha256 text
    check (approved_payload_sha256 is null or approved_payload_sha256 ~ '^[0-9a-f]{64}$'),
  reason text not null default '',
  decided_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint uq_approval_logs_owner_id unique (owner_id, id),
  constraint fk_approval_logs_content_package
    foreign key (owner_id, content_package_id)
    references public.content_packages (owner_id, id)
    on delete no action,
  constraint chk_approval_logs_package_link check (
    (entity_type = 'content_package' and content_package_id is not null and content_package_id = entity_id)
    or
    (entity_type <> 'content_package' and content_package_id is null)
  )
);

-- 2.15 Idempotent YouTube publishing job records (approval-first workflow)
create table public.publish_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_package_id uuid not null,
  channel_connection_id uuid not null,
  approval_log_id uuid,
  published_video_id uuid,
  youtube_video_id text,
  idempotency_key text not null,
  scheduled_for timestamptz,
  approved_payload_sha256 text
    check (approved_payload_sha256 is null or approved_payload_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending_approval'
    check (status in ('pending_approval', 'approved', 'uploading', 'published', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_publish_jobs_owner_id unique (owner_id, id),
  constraint uq_publish_jobs_owner_idempotency unique (owner_id, idempotency_key),
  constraint fk_publish_jobs_content_package
    foreign key (owner_id, content_package_id)
    references public.content_packages (owner_id, id)
    on delete no action,
  constraint fk_publish_jobs_channel_connection
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete no action,
  constraint fk_publish_jobs_approval_log
    foreign key (owner_id, approval_log_id)
    references public.approval_logs (owner_id, id)
    on delete set null (approval_log_id),
  constraint fk_publish_jobs_published_video
    foreign key (owner_id, published_video_id)
    references public.videos (owner_id, id)
    on delete set null (published_video_id)
);

-- 2.16 Reusable creator learning notes (aligned to LearningNote)
create table public.learning_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  video_id uuid,
  title text not null,
  category text not null
    check (category in ('hook_patterns', 'pacing', 'thumbnails', 'titles')),
  observation text not null default '',
  evidence_context text not null default '',
  note_date date not null default current_date,
  is_local_draft boolean not null default false,
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_learning_notes_owner_id unique (owner_id, id),
  constraint fk_learning_notes_video
    foreign key (owner_id, video_id)
    references public.videos (owner_id, id)
    on delete set null (video_id)
);

-- 2.17 Packaging A/B experiments (aligned to PackagingExperiment)
create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  video_id uuid,
  content_idea_id uuid,
  video_title text not null,
  hypothesis text not null,
  variant_a text not null,
  variant_b text not null,
  result_label text not null default '',
  ctr_delta_label text not null default '',
  experiment_date date,
  status text not null default 'planned'
    check (status in ('planned', 'running', 'in_review', 'completed', 'cancelled')),
  is_demo boolean not null default false,
  legacy_local_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_experiments_owner_id unique (owner_id, id),
  constraint fk_experiments_video
    foreign key (owner_id, video_id)
    references public.videos (owner_id, id)
    on delete set null (video_id),
  constraint fk_experiments_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id)
);

-- 2.18 Auditable AI workflow agent tasks (aligned to AgentActivityItem & blueprints)
create table public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_idea_id uuid,
  research_brief_id uuid,
  video_id uuid,
  agent_id text not null,
  agent_name text not null,
  task_type text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled')),
  input_payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(input_payload) = 'object'),
  output_summary text not null default '',
  output_payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(output_payload) = 'object'),
  error_message text,
  requires_approval boolean not null default true,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_agent_tasks_owner_id unique (owner_id, id),
  constraint fk_agent_tasks_content_idea
    foreign key (owner_id, content_idea_id)
    references public.content_ideas (owner_id, id)
    on delete set null (content_idea_id),
  constraint fk_agent_tasks_research_brief
    foreign key (owner_id, research_brief_id)
    references public.research_briefs (owner_id, id)
    on delete set null (research_brief_id),
  constraint fk_agent_tasks_video
    foreign key (owner_id, video_id)
    references public.videos (owner_id, id)
    on delete set null (video_id)
);

-- 2.19 Server-written, client read-only sync audit log (NO updated_at)
create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  channel_connection_id uuid,
  sync_type text not null
    check (sync_type in (
      'channel_profile', 'videos_catalog', 'daily_video_analytics',
      'channel_analytics', 'retention_curves', 'oauth_refresh', 'backup_import'
    )),
  status text not null
    check (status in ('running', 'succeeded', 'partial', 'failed')),
  records_read integer not null default 0 check (records_read >= 0),
  records_written integer not null default 0 check (records_written >= 0),
  error_summary text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  constraint uq_sync_logs_owner_id unique (owner_id, id),
  constraint fk_sync_logs_channel_connection
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete set null (channel_connection_id)
);

-- ============================================================================
-- 3. PRIVATE OAUTH TOKEN VAULT (1 TABLE, NOT EXPOSED TO POSTGREST)
-- ============================================================================

create table private.channel_oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  channel_connection_id uuid not null,
  -- AES-256-GCM ciphertext blobs encrypted by Node.js backend; key stored
  -- strictly outside PostgreSQL in host secret manager. Distinct IV per token.
  encrypted_access_token bytea not null
    check (octet_length(encrypted_access_token) > 0),
  access_token_iv bytea not null check (octet_length(access_token_iv) = 12),
  access_token_auth_tag bytea not null check (octet_length(access_token_auth_tag) = 16),
  encrypted_refresh_token bytea,
  refresh_token_iv bytea,
  refresh_token_auth_tag bytea,
  key_version integer not null default 1 check (key_version >= 1),
  token_type text not null default 'Bearer',
  scope text,
  expires_at timestamptz,
  last_refreshed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_private_oauth_tokens_owner_channel unique (owner_id, channel_connection_id),
  constraint chk_private_oauth_refresh_parts check (
    (
      encrypted_refresh_token is null
      and refresh_token_iv is null
      and refresh_token_auth_tag is null
    )
    or
    (
      encrypted_refresh_token is not null
      and octet_length(encrypted_refresh_token) > 0
      and refresh_token_iv is not null
      and octet_length(refresh_token_iv) = 12
      and refresh_token_auth_tag is not null
      and octet_length(refresh_token_auth_tag) = 16
    )
  ),
  constraint fk_private_oauth_tokens_channel
    foreign key (owner_id, channel_connection_id)
    references public.channel_connections (owner_id, id)
    on delete cascade
);

-- ============================================================================
-- 4. INDEXES
-- ============================================================================

-- External YouTube identifiers (idempotent sync per owner)
create unique index idx_channel_connections_owner_yt_id
  on public.channel_connections (owner_id, youtube_channel_id)
  where youtube_channel_id is not null;

create unique index idx_videos_owner_yt_id
  on public.videos (owner_id, youtube_video_id)
  where youtube_video_id is not null;

-- Multi-channel daily analytics uniqueness (supports multiple channels per owner per date)
create unique index idx_channel_analytics_owner_channel_date
  on public.channel_analytics (owner_id, channel_connection_id, metric_date)
  where channel_connection_id is not null;

create unique index idx_channel_analytics_owner_overall_date
  on public.channel_analytics (owner_id, metric_date)
  where channel_connection_id is null;

-- One current script per owner + content idea
create unique index idx_scripts_one_current
  on public.scripts (owner_id, content_idea_id)
  where is_current = true;

-- Unique package version per owner + content idea
create unique index idx_content_packages_owner_idea_version
  on public.content_packages (owner_id, content_idea_id, package_version)
  where content_idea_id is not null;

-- Idempotent Phase 1.5 JSON import via legacy_local_id
create unique index idx_research_briefs_owner_legacy_id
  on public.research_briefs (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_content_ideas_owner_legacy_id
  on public.content_ideas (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_learning_notes_owner_legacy_id
  on public.learning_notes (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_videos_owner_legacy_id
  on public.videos (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_research_sources_owner_legacy_id
  on public.research_sources (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_recommendations_owner_legacy_id
  on public.recommendations (owner_id, legacy_local_id)
  where legacy_local_id is not null;

create unique index idx_experiments_owner_legacy_id
  on public.experiments (owner_id, legacy_local_id)
  where legacy_local_id is not null;

-- Query & foreign-key support indexes
create index idx_videos_owner_published_at
  on public.videos (owner_id, published_at desc);

create index idx_daily_video_analytics_owner_date
  on public.daily_video_analytics (owner_id, metric_date desc);

create index idx_channel_analytics_owner_date
  on public.channel_analytics (owner_id, metric_date desc);

create index idx_content_ideas_owner_stage_scheduled
  on public.content_ideas (owner_id, stage, scheduled_date);

create index idx_research_sources_owner_brief
  on public.research_sources (owner_id, research_brief_id);

create index idx_recommendations_owner_status
  on public.recommendations (owner_id, status);

create index idx_media_assets_owner_idea
  on public.media_assets (owner_id, content_idea_id);

create index idx_render_jobs_owner_status
  on public.render_jobs (owner_id, status, created_at desc);

create index idx_content_packages_owner_idea_status
  on public.content_packages (owner_id, content_idea_id, status);

create index idx_approval_logs_owner_entity
  on public.approval_logs (owner_id, entity_type, entity_id, decided_at desc);

create index idx_publish_jobs_owner_status_scheduled
  on public.publish_jobs (owner_id, status, scheduled_for);

create index idx_learning_notes_owner_date
  on public.learning_notes (owner_id, note_date desc);

create index idx_experiments_owner_status
  on public.experiments (owner_id, status, experiment_date desc);

create index idx_agent_tasks_owner_status
  on public.agent_tasks (owner_id, status, created_at desc);

create index idx_sync_logs_owner_started_at
  on public.sync_logs (owner_id, started_at desc);

-- ============================================================================
-- 5. TRIGGERS (18 updated_at + 1 approval_logs polymorphic owner validator)
-- ============================================================================

create function public.validate_approval_log_entity()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_exists boolean := false;
begin
  case new.entity_type
    when 'content_package' then
      if new.content_package_id is null or new.content_package_id <> new.entity_id then
        raise exception 'approval_logs: content_package_id must equal entity_id for content_package approvals';
      end if;
      select exists (
        select 1 from public.content_packages
        where owner_id = new.owner_id and id = new.entity_id
      ) into v_exists;

    when 'script' then
      if new.content_package_id is not null then
        raise exception 'approval_logs: content_package_id must be null for script approvals';
      end if;
      select exists (
        select 1 from public.scripts
        where owner_id = new.owner_id and id = new.entity_id
      ) into v_exists;

    when 'experiment' then
      if new.content_package_id is not null then
        raise exception 'approval_logs: content_package_id must be null for experiment approvals';
      end if;
      select exists (
        select 1 from public.experiments
        where owner_id = new.owner_id and id = new.entity_id
      ) into v_exists;

    when 'agent_task' then
      if new.content_package_id is not null then
        raise exception 'approval_logs: content_package_id must be null for agent_task approvals';
      end if;
      select exists (
        select 1 from public.agent_tasks
        where owner_id = new.owner_id and id = new.entity_id
      ) into v_exists;

    else
      raise exception 'approval_logs: unsupported entity_type %', new.entity_type;
  end case;

  if not v_exists then
    raise exception 'approval_logs: referenced % (%) not found for owner', new.entity_type, new.entity_id;
  end if;

  return new;
end;
$$;

create trigger trg_approval_logs_validate_entity
  before insert on public.approval_logs
  for each row execute function public.validate_approval_log_entity();

create trigger trg_creator_profiles_updated_at
  before update on public.creator_profiles
  for each row execute function public.set_updated_at();

create trigger trg_channel_connections_updated_at
  before update on public.channel_connections
  for each row execute function public.set_updated_at();

create trigger trg_videos_updated_at
  before update on public.videos
  for each row execute function public.set_updated_at();

create trigger trg_daily_video_analytics_updated_at
  before update on public.daily_video_analytics
  for each row execute function public.set_updated_at();

create trigger trg_channel_analytics_updated_at
  before update on public.channel_analytics
  for each row execute function public.set_updated_at();

create trigger trg_research_briefs_updated_at
  before update on public.research_briefs
  for each row execute function public.set_updated_at();

create trigger trg_research_sources_updated_at
  before update on public.research_sources
  for each row execute function public.set_updated_at();

create trigger trg_content_ideas_updated_at
  before update on public.content_ideas
  for each row execute function public.set_updated_at();

create trigger trg_recommendations_updated_at
  before update on public.recommendations
  for each row execute function public.set_updated_at();

create trigger trg_scripts_updated_at
  before update on public.scripts
  for each row execute function public.set_updated_at();

create trigger trg_media_assets_updated_at
  before update on public.media_assets
  for each row execute function public.set_updated_at();

create trigger trg_render_jobs_updated_at
  before update on public.render_jobs
  for each row execute function public.set_updated_at();

create trigger trg_content_packages_updated_at
  before update on public.content_packages
  for each row execute function public.set_updated_at();

create trigger trg_publish_jobs_updated_at
  before update on public.publish_jobs
  for each row execute function public.set_updated_at();

create trigger trg_learning_notes_updated_at
  before update on public.learning_notes
  for each row execute function public.set_updated_at();

create trigger trg_experiments_updated_at
  before update on public.experiments
  for each row execute function public.set_updated_at();

create trigger trg_agent_tasks_updated_at
  before update on public.agent_tasks
  for each row execute function public.set_updated_at();

create trigger trg_private_channel_oauth_tokens_updated_at
  before update on private.channel_oauth_tokens
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. EXPLICIT PRIVILEGE REVOCATIONS & TARGETED ALLOWLIST GRANTS
-- ============================================================================

-- Lock down private schema and token vault completely from API/service roles
revoke all privileges on schema private
  from public, anon, authenticated, service_role;

revoke all privileges on table private.channel_oauth_tokens
  from public, anon, authenticated, service_role;

-- Explicit clean-slate revoke on all 19 public application tables
revoke all privileges on table
  public.creator_profiles,
  public.channel_connections,
  public.videos,
  public.daily_video_analytics,
  public.channel_analytics,
  public.research_briefs,
  public.research_sources,
  public.content_ideas,
  public.recommendations,
  public.scripts,
  public.media_assets,
  public.render_jobs,
  public.content_packages,
  public.approval_logs,
  public.publish_jobs,
  public.learning_notes,
  public.experiments,
  public.agent_tasks,
  public.sync_logs
from public, anon, authenticated;

-- Revoke direct execution of trigger functions from all client/API roles
revoke execute on function public.set_updated_at()
  from public, anon, authenticated, service_role;

revoke execute on function public.validate_approval_log_entity()
  from public, anon, authenticated, service_role;

-- Targeted allowlist for authenticated users (17 CRUD tables)
grant select, insert, update, delete on table
  public.creator_profiles,
  public.channel_connections,
  public.videos,
  public.daily_video_analytics,
  public.channel_analytics,
  public.research_briefs,
  public.research_sources,
  public.content_ideas,
  public.recommendations,
  public.scripts,
  public.media_assets,
  public.render_jobs,
  public.content_packages,
  public.publish_jobs,
  public.learning_notes,
  public.experiments,
  public.agent_tasks
to authenticated;

-- Append-only approval log for authenticated clients (SELECT, INSERT only)
grant select, insert on table public.approval_logs to authenticated;

-- Server-written, client read-only sync log (SELECT only)
grant select on table public.sync_logs to authenticated;

-- Least-privilege access for dedicated direct-TLS OAuth backend role
grant usage on schema private to yt_oauth_backend;
grant select, insert, update, delete on table private.channel_oauth_tokens
  to yt_oauth_backend;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (ALL 20 TABLES; 71 PUBLIC + 1 PRIVATE = 72 POLICIES)
-- ============================================================================

alter table public.creator_profiles enable row level security;
alter table public.channel_connections enable row level security;
alter table public.videos enable row level security;
alter table public.daily_video_analytics enable row level security;
alter table public.channel_analytics enable row level security;
alter table public.research_briefs enable row level security;
alter table public.research_sources enable row level security;
alter table public.content_ideas enable row level security;
alter table public.recommendations enable row level security;
alter table public.scripts enable row level security;
alter table public.media_assets enable row level security;
alter table public.render_jobs enable row level security;
alter table public.content_packages enable row level security;
alter table public.approval_logs enable row level security;
alter table public.publish_jobs enable row level security;
alter table public.learning_notes enable row level security;
alter table public.experiments enable row level security;
alter table public.agent_tasks enable row level security;
alter table public.sync_logs enable row level security;
alter table private.channel_oauth_tokens enable row level security;

-- 7.1 creator_profiles
create policy creator_profiles_select_own on public.creator_profiles
  for select to authenticated using (auth.uid() = owner_id);
create policy creator_profiles_insert_own on public.creator_profiles
  for insert to authenticated with check (auth.uid() = owner_id);
create policy creator_profiles_update_own on public.creator_profiles
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy creator_profiles_delete_own on public.creator_profiles
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.2 channel_connections
create policy channel_connections_select_own on public.channel_connections
  for select to authenticated using (auth.uid() = owner_id);
create policy channel_connections_insert_own on public.channel_connections
  for insert to authenticated with check (auth.uid() = owner_id);
create policy channel_connections_update_own on public.channel_connections
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy channel_connections_delete_own on public.channel_connections
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.3 videos
create policy videos_select_own on public.videos
  for select to authenticated using (auth.uid() = owner_id);
create policy videos_insert_own on public.videos
  for insert to authenticated with check (auth.uid() = owner_id);
create policy videos_update_own on public.videos
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy videos_delete_own on public.videos
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.4 daily_video_analytics
create policy daily_video_analytics_select_own on public.daily_video_analytics
  for select to authenticated using (auth.uid() = owner_id);
create policy daily_video_analytics_insert_own on public.daily_video_analytics
  for insert to authenticated with check (auth.uid() = owner_id);
create policy daily_video_analytics_update_own on public.daily_video_analytics
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy daily_video_analytics_delete_own on public.daily_video_analytics
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.5 channel_analytics
create policy channel_analytics_select_own on public.channel_analytics
  for select to authenticated using (auth.uid() = owner_id);
create policy channel_analytics_insert_own on public.channel_analytics
  for insert to authenticated with check (auth.uid() = owner_id);
create policy channel_analytics_update_own on public.channel_analytics
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy channel_analytics_delete_own on public.channel_analytics
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.6 research_briefs
create policy research_briefs_select_own on public.research_briefs
  for select to authenticated using (auth.uid() = owner_id);
create policy research_briefs_insert_own on public.research_briefs
  for insert to authenticated with check (auth.uid() = owner_id);
create policy research_briefs_update_own on public.research_briefs
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy research_briefs_delete_own on public.research_briefs
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.7 research_sources
create policy research_sources_select_own on public.research_sources
  for select to authenticated using (auth.uid() = owner_id);
create policy research_sources_insert_own on public.research_sources
  for insert to authenticated with check (auth.uid() = owner_id);
create policy research_sources_update_own on public.research_sources
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy research_sources_delete_own on public.research_sources
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.8 content_ideas
create policy content_ideas_select_own on public.content_ideas
  for select to authenticated using (auth.uid() = owner_id);
create policy content_ideas_insert_own on public.content_ideas
  for insert to authenticated with check (auth.uid() = owner_id);
create policy content_ideas_update_own on public.content_ideas
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy content_ideas_delete_own on public.content_ideas
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.9 recommendations
create policy recommendations_select_own on public.recommendations
  for select to authenticated using (auth.uid() = owner_id);
create policy recommendations_insert_own on public.recommendations
  for insert to authenticated with check (auth.uid() = owner_id);
create policy recommendations_update_own on public.recommendations
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy recommendations_delete_own on public.recommendations
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.10 scripts
create policy scripts_select_own on public.scripts
  for select to authenticated using (auth.uid() = owner_id);
create policy scripts_insert_own on public.scripts
  for insert to authenticated with check (auth.uid() = owner_id);
create policy scripts_update_own on public.scripts
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy scripts_delete_own on public.scripts
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.11 media_assets
create policy media_assets_select_own on public.media_assets
  for select to authenticated using (auth.uid() = owner_id);
create policy media_assets_insert_own on public.media_assets
  for insert to authenticated with check (auth.uid() = owner_id);
create policy media_assets_update_own on public.media_assets
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy media_assets_delete_own on public.media_assets
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.12 render_jobs
create policy render_jobs_select_own on public.render_jobs
  for select to authenticated using (auth.uid() = owner_id);
create policy render_jobs_insert_own on public.render_jobs
  for insert to authenticated with check (auth.uid() = owner_id);
create policy render_jobs_update_own on public.render_jobs
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy render_jobs_delete_own on public.render_jobs
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.13 content_packages
create policy content_packages_select_own on public.content_packages
  for select to authenticated using (auth.uid() = owner_id);
create policy content_packages_insert_own on public.content_packages
  for insert to authenticated with check (auth.uid() = owner_id);
create policy content_packages_update_own on public.content_packages
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy content_packages_delete_own on public.content_packages
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.14 approval_logs (append-only; client cannot spoof backend_verified)
create policy approval_logs_select_own on public.approval_logs
  for select to authenticated using (auth.uid() = owner_id);
create policy approval_logs_insert_own on public.approval_logs
  for insert to authenticated
  with check (auth.uid() = owner_id and approval_source = 'client');

-- 7.15 publish_jobs
create policy publish_jobs_select_own on public.publish_jobs
  for select to authenticated using (auth.uid() = owner_id);
create policy publish_jobs_insert_own on public.publish_jobs
  for insert to authenticated with check (auth.uid() = owner_id);
create policy publish_jobs_update_own on public.publish_jobs
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy publish_jobs_delete_own on public.publish_jobs
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.16 learning_notes
create policy learning_notes_select_own on public.learning_notes
  for select to authenticated using (auth.uid() = owner_id);
create policy learning_notes_insert_own on public.learning_notes
  for insert to authenticated with check (auth.uid() = owner_id);
create policy learning_notes_update_own on public.learning_notes
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy learning_notes_delete_own on public.learning_notes
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.17 experiments
create policy experiments_select_own on public.experiments
  for select to authenticated using (auth.uid() = owner_id);
create policy experiments_insert_own on public.experiments
  for insert to authenticated with check (auth.uid() = owner_id);
create policy experiments_update_own on public.experiments
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy experiments_delete_own on public.experiments
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.18 agent_tasks
create policy agent_tasks_select_own on public.agent_tasks
  for select to authenticated using (auth.uid() = owner_id);
create policy agent_tasks_insert_own on public.agent_tasks
  for insert to authenticated with check (auth.uid() = owner_id);
create policy agent_tasks_update_own on public.agent_tasks
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy agent_tasks_delete_own on public.agent_tasks
  for delete to authenticated using (auth.uid() = owner_id);

-- 7.19 sync_logs (server-written, client read-only)
create policy sync_logs_select_own on public.sync_logs
  for select to authenticated using (auth.uid() = owner_id);

-- 7.20 private.channel_oauth_tokens (defense-in-depth for direct-TLS backend)
create policy private_oauth_tokens_backend_owner on private.channel_oauth_tokens
  for all
  to yt_oauth_backend
  using (owner_id::text = nullif(current_setting('app.current_owner_id', true), ''))
  with check (owner_id::text = nullif(current_setting('app.current_owner_id', true), ''));

commit;
