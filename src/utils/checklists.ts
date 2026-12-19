import type { ChecklistItem } from '../types/domain';
import { generateId } from './id';

export function createDefaultProductionChecklist(
  labels: string[] = [
    'Finalize hook & core outline',
    'Record A-roll & B-roll selects',
  ],
): ChecklistItem[] {
  return labels.map((label) => ({
    id: generateId('prod'),
    label,
    done: false,
  }));
}

export function createDefaultPublishChecklist(
  labels: string[] = [
    'Primary & backup title written',
    'Thumbnail exported (1280×720)',
  ],
): ChecklistItem[] {
  return labels.map((label) => ({
    id: generateId('pub'),
    label,
    done: false,
  }));
}
