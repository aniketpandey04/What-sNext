import { EnergyLevel, Priority, TimeSlot } from '../types/models';

export interface BuiltinRoutineSeed {
  id: string;
  name: string;
  slot: TimeSlot;
  description: string;
  tasks: {
    title: string;
    estimated_min: number;
    priority: Priority;
    energy_level: EnergyLevel;
    scheduled_time: string;
    is_habit: boolean;
    fallback_title: string;
    fallback_min: number;
  }[];
}

export const BUILTIN_ROUTINES: BuiltinRoutineSeed[] = [
  {
    id: 'routine-morning',
    name: 'Morning Reset',
    slot: 'morning',
    description: 'Hydrate, move, and set your top intention.',
    tasks: [
      {
        title: 'Drink water & sunlight',
        estimated_min: 5,
        priority: 'medium',
        energy_level: 'low',
        scheduled_time: '07:00',
        is_habit: true,
        fallback_title: 'One glass of water',
        fallback_min: 1,
      },
      {
        title: 'Morning movement or workout',
        estimated_min: 30,
        priority: 'high',
        energy_level: 'high',
        scheduled_time: '07:15',
        is_habit: true,
        fallback_title: '5-minute stretch',
        fallback_min: 5,
      },
      {
        title: 'Pick top 3 priorities',
        estimated_min: 5,
        priority: 'high',
        energy_level: 'medium',
        scheduled_time: '08:00',
        is_habit: true,
        fallback_title: 'Pick 1 must-do task',
        fallback_min: 2,
      },
    ],
  },
  {
    id: 'routine-work',
    name: 'Deep Work Block',
    slot: 'work',
    description: 'Protected craft practice without distractions.',
    tasks: [
      {
        title: 'Skill-building deep focus session',
        estimated_min: 50,
        priority: 'high',
        energy_level: 'high',
        scheduled_time: '09:30',
        is_habit: true,
        fallback_title: '10-minute focused sprint',
        fallback_min: 10,
      },
      {
        title: 'Clear inbox & quick messages',
        estimated_min: 20,
        priority: 'low',
        energy_level: 'low',
        scheduled_time: '14:00',
        is_habit: false,
        fallback_title: 'Reply to 1 urgent message',
        fallback_min: 2,
      },
    ],
  },
  {
    id: 'routine-evening',
    name: 'Evening Wind-Down',
    slot: 'evening',
    description: 'Reflect calmly and prepare tomorrow.',
    tasks: [
      {
        title: 'Read or study quietly',
        estimated_min: 20,
        priority: 'medium',
        energy_level: 'low',
        scheduled_time: '20:30',
        is_habit: true,
        fallback_title: 'Read 2 pages',
        fallback_min: 2,
      },
      {
        title: 'Evening reflection & tomorrow plan',
        estimated_min: 5,
        priority: 'medium',
        energy_level: 'low',
        scheduled_time: '21:15',
        is_habit: true,
        fallback_title: 'Write one sentence',
        fallback_min: 2,
      },
    ],
  },
];
