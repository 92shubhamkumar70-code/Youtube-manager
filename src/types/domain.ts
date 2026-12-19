export type PageId =
  | 'overview'
  | 'analytics'
  | 'research'
  | 'strategy'
  | 'studio'
  | 'calendar'
  | 'publishing'
  | 'agents'
  | 'learning'
  | 'settings';

export type DataViewState = 'populated' | 'loading' | 'empty' | 'error';

export type VideoFormat = 'Long-form' | 'Short' | 'Live';

export type ProductionStage =
  | 'Idea'
  | 'Scripting'
  | 'Recording'
  | 'Editing'
  | 'Packaging'
  | 'Ready';

export interface CreatorProfile {
  displayName: string;
  handle: string;
  niche: string;
  weeklyTarget: string;
  audienceGoal: string;
  avatarUrl: string;
}

export interface VideoRecord {
  id: string;
  title: string;
  format: VideoFormat;
  publishedAt: string; // ISO date
  durationSec: number;
  views: number;
  watchHours: number;
  ctr: number; // percentage
  avgViewDurationSec: number;
  avgPercentageViewed: number;
  subscribersGained: number;
  likes: number;
  comments: number;
  thumbnailUrl?: string;
  thumbTone: 'slate' | 'amber' | 'crimson' | 'steel';
  summary: string;
  retentionCurve: { secondLabel: string; pct: number; baseline: number }[];
}

export interface DailyMetricPoint {
  date: string; // e.g. 'Dec 01'
  isoDate: string;
  views: number;
  watchHours: number;
  subscribersDelta: number;
  impressions: number;
}

export interface TrafficSource {
  source: string;
  sharePct: number;
  views: number;
  avgViewDurationSec: number;
}

export interface ResearchBrief {
  id: string;
  title: string;
  category: 'Tutorials' | 'Breakdowns' | 'Case Studies' | 'Shorts';
  demandLabel: 'High' | 'Medium' | 'Emerging';
  competitionLabel: 'Low' | 'Moderate' | 'Competitive';
  targetAudience: string;
  angle: string;
  keywordHints: string[];
  notes: string;
  savedAt: string;
  isLocalDraft?: boolean;
}

export interface ReferenceChannelItem {
  id: string;
  channelName: string;
  videoConcept: string;
  format: VideoFormat;
  hookObservation: string;
  demoViewsLabel: string;
  ratioNote: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ContentProject {
  id: string;
  title: string;
  alternateTitle: string;
  format: VideoFormat;
  stage: ProductionStage;
  pillar: string;
  scheduledDate: string | null; // ISO date string YYYY-MM-DD
  targetDuration: string;
  thumbnailUrl?: string;
  thumbTone: 'slate' | 'amber' | 'crimson' | 'steel';
  hookDraft: string;
  outline: string[];
  thumbnailConcept: string;
  descriptionDraft: string;
  chaptersDraft: string[];
  tags: string[];
  productionChecklist: ChecklistItem[];
  publishChecklist: ChecklistItem[];
  isLocalDraft?: boolean;
}

export interface StrategyPillar {
  id: string;
  name: string;
  targetSharePct: number;
  currentSharePct: number;
  objective: string;
  exampleSeries: string;
}

export interface GrowthMilestone {
  id: string;
  phase: string;
  title: string;
  targetDate: string;
  metricTarget: string;
  done: boolean;
}

export interface PackagingExperiment {
  id: string;
  videoTitle: string;
  hypothesis: string;
  variantA: string;
  variantB: string;
  resultLabel: string;
  ctrDelta: string;
  date: string;
}

export interface RecommendationItem {
  id: string;
  title: string;
  category: 'Packaging' | 'Retention' | 'Topic Gap' | 'Cadence';
  rationale: string;
  suggestedAction: string;
  targetPage: PageId;
  demoSource: string;
}

export interface AgentActivityItem {
  id: string;
  agentName: string;
  actionSummary: string;
  timestampLabel: string;
  statusLabel: 'Draft ready' | 'Queued concept' | 'Note saved';
  detail: string;
}

export interface AgentBlueprint {
  id: string;
  name: string;
  role: string;
  enabledInPlan: boolean;
  cadence: string;
  futureDataSources: string[];
  responsibilities: string[];
  sampleOutputs: string[];
}

export interface Retrospective {
  id: string;
  videoTitle: string;
  publishedDate: string;
  hypothesis: string;
  outcome: string;
  takeaway: string;
  outcomeDirection: 'Exceeded' | 'On target' | 'Below target';
}

export interface LearningNote {
  id: string;
  title: string;
  category: 'Hook Patterns' | 'Pacing' | 'Thumbnails' | 'Titles';
  observation: string;
  evidenceContext: string;
  createdAt: string;
  isLocalDraft?: boolean;
}

export interface WorkspaceState {
  profile: CreatorProfile;
  projects: ContentProject[];
  researchBriefs: ResearchBrief[];
  milestones: GrowthMilestone[];
  learningNotes: LearningNote[];
  agentPlans: Record<string, boolean>;
}
