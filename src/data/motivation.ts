export interface DailyQuote {
  text: string;
  author: string;
}

export const DAILY_QUOTES: DailyQuote[] = [
  { text: 'Small disciplines repeated with consistency every day lead to great achievements.', author: 'John C. Maxwell' },
  { text: 'You do not rise to the level of your goals. You fall to the level of your systems.', author: 'James Clear' },
  { text: 'Success is nothing more than a few simple disciplines, practiced every day.', author: 'Jim Rohn' },
  { text: 'A bad day with a two-minute effort still protects the person you are becoming.', author: "What'sNext" },
  { text: 'Focus on the step in front of you, not the entire staircase.', author: 'Martin Luther King Jr.' },
  { text: 'Calm focus beats frantic intensity over the long run.', author: "What'sNext" },
  { text: 'Long-term consistency trumps short-term intensity.', author: 'Bruce Lee' },
  { text: 'Start where you are. Use what you have. Do what you can.', author: 'Arthur Ashe' },
  { text: 'Amateurs sit and wait for inspiration; the rest of us just get up and go to work.', author: 'Stephen King' },
  { text: 'What you do every day matters more than what you do once in a while.', author: 'Gretchen Rubin' },
  { text: 'Energy follows rhythm. Build a day you actually want to repeat.', author: "What'sNext" },
  { text: 'Never miss twice is the quiet superpower of steady growers.', author: "What'sNext" },
];

export function getQuoteForDate(dateKey: string): DailyQuote {
  const num = dateKey
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DAILY_QUOTES[num % DAILY_QUOTES.length];
}

export interface BadgeDef {
  code: string;
  title: string;
  description: string;
  icon: string;
}

export const BADGE_DEFS: BadgeDef[] = [
  { code: 'first_step', title: 'First Step', description: 'Complete your very first task.', icon: 'footsteps-outline' },
  { code: 'streak_7', title: '7-Day Rhythm', description: 'Reach a 7-day consistency streak.', icon: 'flame-outline' },
  { code: 'streak_30', title: '30-Day Builder', description: 'Stay consistent for 30 days.', icon: 'ribbon-outline' },
  { code: 'streak_100', title: '100-Day Craft', description: 'A hundred days of steady growth.', icon: 'trophy-outline' },
  { code: 'focus_60', title: 'Deep Hour', description: 'Log 60 minutes in the Focus Timer.', icon: 'timer-outline' },
  { code: 'fallback_hero', title: 'Gentle Momentum', description: 'Use 3 minimum-viable fallbacks instead of quitting.', icon: 'sparkles-outline' },
  { code: 'reflection_7', title: 'Clear Mind', description: 'Write 7 daily reflections.', icon: 'journal-outline' },
];

export const MISSED_DAY_ENCOURAGEMENTS = [
  'Yesterday slipped — that happens to every steady builder. One small win today gets the rhythm back.',
  'Progress is not a straight line. Pick a low-energy task or use a Streak Freeze and keep going kindly.',
  'Missing one day never erases what you built. Show up lightly today.',
];

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Australia/Sydney',
];
