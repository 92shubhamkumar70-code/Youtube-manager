import {
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  Clapperboard,
  Compass,
  LayoutDashboard,
  Send,
  Settings,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { PageId } from '../../types/domain';

export interface NavItem {
  id: PageId;
  label: string;
  shortLabel: string;
  group: 'Command' | 'Production' | 'System';
  description: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    group: 'Command',
    description: 'Channel snapshot, upcoming uploads, and priority actions',
    icon: LayoutDashboard,
  },
  {
    id: 'analytics',
    label: 'Channel Analytics',
    shortLabel: 'Analytics',
    group: 'Command',
    description: 'Views, watch time, retention curves, and traffic breakdown',
    icon: BarChart3,
  },
  {
    id: 'research',
    label: 'AI Research',
    shortLabel: 'Research',
    group: 'Command',
    description: 'Topic exploration, saved briefs, and outlier references',
    icon: Compass,
  },
  {
    id: 'strategy',
    label: 'Growth Strategy',
    shortLabel: 'Strategy',
    group: 'Command',
    description: 'Content pillars, 90-day roadmap, and packaging tests',
    icon: Target,
  },
  {
    id: 'studio',
    label: 'AI Video Studio',
    shortLabel: 'Studio',
    group: 'Production',
    description: 'Production pipeline, hooks, outlines, and checklists',
    icon: Clapperboard,
  },
  {
    id: 'calendar',
    label: 'Content Calendar',
    shortLabel: 'Calendar',
    group: 'Production',
    description: 'Monthly release schedule and unscheduled backlog',
    icon: CalendarDays,
  },
  {
    id: 'publishing',
    label: 'Publishing Center',
    shortLabel: 'Publish',
    group: 'Production',
    description: 'Pre-flight checklists, metadata preview, and release queue',
    icon: Send,
  },
  {
    id: 'agents',
    label: 'AI Agents',
    shortLabel: 'Agents',
    group: 'System',
    description: 'Planned studio agent roles and sample workflow outputs',
    icon: Bot,
  },
  {
    id: 'learning',
    label: 'Learning Center',
    shortLabel: 'Learning',
    group: 'System',
    description: 'Post-publish retrospectives and reusable pattern library',
    icon: BookOpen,
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    group: 'System',
    description: 'Workspace profile, view state previews, and backend plan',
    icon: Settings,
  },
];

export const NAV_GROUPS: Array<'Command' | 'Production' | 'System'> = [
  'Command',
  'Production',
  'System',
];

export const MOBILE_PRIMARY_TABS: PageId[] = [
  'overview',
  'analytics',
  'studio',
  'calendar',
];

export function getNavItem(pageId: PageId): NavItem {
  return NAV_ITEMS.find((item) => item.id === pageId) ?? NAV_ITEMS[0];
}
