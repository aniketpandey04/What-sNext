# What'sNext

A calm, cross-platform (**Android, iOS, and Web**) consistency & to-do app built with **Expo (SDK 57) + TypeScript + Expo Router + Supabase**.

## Features Included

- **Core Tasks:** Add, edit, delete, complete, notes, category, priority, **energy level (`low` / `medium` / `high`)**, estimated duration, sub-tasks/checklists, **quick-capture bar**, and global **Undo toast**.
- **Time Management:** Specific wall-clock times (`HH:mm`), daily routine slots (`Morning`, `Work`, `Evening`, `Anytime`), one-tap routine templates, **Pomodoro / Sprint / Deep Focus / Stopwatch** timer with time logging.
- **Recurrence & Carryover:** Daily, weekly (choose days), monthly (clamped safely for short months like Feb 28), custom interval (`every N days`), and unfinished task carryover / skip controls.
- **Reminders & Quiet Hours:** Task reminders, morning *"Today's plan"*, evening check-in, weekly review, monthly planning, **snooze**, deterministic deduplication keys, and overnight **Quiet Hours (DND)** shifting.
- **Planners & Goals:** **Day / Week / Month** calendar planner with density dots, plus **long-term goals** broken into linked tasks with progress bars.
- **Consistency Tracking:** Current & longest streaks, **91-day SVG heatmap calendar**, category & habit completion percentages, **minimum-viable 2-minute fallback**, and **Skip Day / Streak Freeze** grace days.
- **Reports & Motivation:** Auto Daily / Weekly / Monthly reports with SVG trend bar charts, best/worst days, rule-based smart suggestions, optional AI summary hook, daily quotes, encouraging copy, 7 milestone badges, and **evening check-in reflection journal**.
- **Settings & Privacy:** Timezone selector, light/dark/system theme, JSON backup export & import, offline-first local storage with Supabase outbox sync, and **one-tap account & data deletion**.

## Local Setup

```bash
npm.cmd install --legacy-peer-deps
```

### Optional: Connect Supabase Cloud Sync
1. Create a free Supabase project at https://supabase.com.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in **SQL Editor**.
3. Copy `.env.example` to `.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. Leave `.env` blank to use **offline guest mode** immediately.

### Optional: Deploy the AI Weekly Coach Edge Function
The **Ask AI Weekly Coach** button on the **Progress** tab works offline immediately with a calm local summary. To enable live AI coaching (keeping API keys safely on the server):

```bash
supabase functions deploy weekly-coach
# Set either Gemini OR OpenAI key as a server-side secret:
supabase secrets set GEMINI_API_KEY=your_key_here
# or:
supabase secrets set OPENAI_API_KEY=your_key_here
```

## Running the App

- **Web:** `npm.cmd run web`
- **Mobile (Expo Go):** `npm.cmd start` (scan QR code with Expo Go)
- **Type Check:** `npm.cmd run typecheck`
- **Unit Tests:** `npm.cmd test`

## Deployment

### Web (Static Export)
```bash
npx.cmd expo export --platform web
```
Deploy the generated `dist/` folder to **Vercel**, **Netlify**, **Cloudflare Pages**, or **Expo Hosting**.

### Android & iOS (EAS Build)
```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview
eas build --platform ios --profile preview
```
For store releases, use `--profile production` and submit with `eas submit`.

> **Node note:** Expo SDK 57 was selected for compatibility with Node `v22.12.0`. Optional native peer warnings during install come from `react-native-reanimated` (not required by this app), so `--legacy-peer-deps` is safe.
