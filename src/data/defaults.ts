import { Category } from '@/types/models';
import { generateId } from '@/lib/ids';

export function buildDefaultCategories(userId: string): Category[] {
  const now = new Date().toISOString();
  const seeds = [
    { name: 'Focus', color: '#2F6F5E', icon: 'compass-outline' },
    { name: 'Health', color: '#4A8B6F', icon: 'fitness-outline' },
    { name: 'Learning', color: '#4F7CAC', icon: 'book-outline' },
    { name: 'Personal', color: '#A37B54', icon: 'home-outline' },
    { name: 'Mindful', color: '#7D6B91', icon: 'leaf-outline' },
  ];

  return seeds.map((seed, index) => ({
    id: generateId(),
    user_id: userId,
    name: seed.name,
    color: seed.color,
    icon: seed.icon,
    sort_order: index,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }));
}

export const DURATION_PRESETS = [5, 10, 15, 25, 45, 60, 90] as const;

export const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
} as const;

export const ENERGY_LABELS = {
  low: 'Low energy',
  medium: 'Steady',
  high: 'High focus',
} as const;

export const SLOT_LABELS = {
  morning: 'Morning',
  work: 'Work',
  evening: 'Evening',
  anytime: 'Anytime',
} as const;
