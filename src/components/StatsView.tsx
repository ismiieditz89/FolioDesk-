import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Flame,
  Clock,
  BookOpenCheck,
  Target,
  Plus,
  Moon,
  BookMarked,
  Layers,
  Headphones,
  FileUp,
} from 'lucide-react';
import type { AchievementCategory, BookMeta, ReadingStats } from '../types/ebook';
import { ACHIEVEMENTS } from '../types/ebook';
import { getTodayKey } from '../services/storage';
import { formatDuration } from '../services/exportUtils';
import { getAchievementProgress } from '../services/achievements';

interface StatsViewProps {
  stats: ReadingStats;
  books: BookMeta[];
  highlightCount: number;
  onUpdateDailyGoal: (minutes: number) => void;
  onLogManualSession: (minutes: number) => void;
}

type StatusFilter = 'all' | 'unlocked' | 'in_progress';

const CATEGORY_LABELS: Record<AchievementCategory | 'all', string> = {
  all: 'All categories',
  habit: 'Streaks & Habits',
  time: 'Reading Time',
  library: 'Library',
  engagement: 'Engagement',
};

function getBadgeIcon(id: string) {
  if (id.startsWith('streak')) return Flame;
  if (id === 'night-owl') return Moon;
  if (id.startsWith('time') || id === 'dedicated-reader') return Clock;
  if (id === 'book-finisher' || id === 'shelf-3-finished') return BookOpenCheck;
  if (id === 'format-explorer') return Layers;
  if (id === 'importer') return FileUp;
  if (id === 'audio-listener') return Headphones;
  if (id === 'first-highlight' || id === 'annotator') return BookMarked;
  return Award;
}

export function StatsView({
  stats,
  books,
  highlightCount,
  onUpdateDailyGoal,
  onLogManualSession,
}: StatsViewProps) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(stats.dailyGoalMinutes));
  const [customMinutes, setCustomMinutes] = useState('15');
  const [showLogger, setShowLogger] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<AchievementCategory | 'all'>('all');

  const today = getTodayKey();
  const todayMinutes = stats.dailyHistory[today]?.minutes ?? 0;
  const goalPct = Math.min(
    100,
    Math.round((todayMinutes / Math.max(1, stats.dailyGoalMinutes)) * 100)
  );

  const finishedCount = books.filter((b) => b.status === 'finished').length;
  const readingCount = books.filter((b) => b.status === 'reading').length;

  // Build 7-day bar chart data
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const dt = new Date();
        dt.setDate(dt.getDate() - (6 - i));
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const label = dt.toLocaleDateString(undefined, { weekday: 'short' });
        const mins = stats.dailyHistory[key]?.minutes ?? 0;
        return { key, label, minutes: mins, isToday: key === today };
      }),
    [stats.dailyHistory, today]
  );

  // Build 30-day reading journal heatmap data
  const heatmapDays = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const dt = new Date();
        dt.setDate(dt.getDate() - (29 - i));
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const mins = stats.dailyHistory[key]?.minutes ?? 0;
        const label = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        return { key, label, minutes: mins, isToday: key === today };
      }),
    [stats.dailyHistory, today]
  );

  const activeDaysLast30 = heatmapDays.filter((d) => d.minutes > 0).length;
  const maxWeekMin = Math.max(stats.dailyGoalMinutes, ...weekDays.map((d) => d.minutes), 15);

  const achievementEntries = useMemo(
    () =>
      ACHIEVEMENTS.map((def) => ({
        def,
        progress: getAchievementProgress(def, stats, books, highlightCount),
      })),
    [stats, books, highlightCount]
  );

  const unlockedCount = achievementEntries.filter((e) => e.progress.unlocked).length;

  const filteredAchievements = useMemo(
    () =>
      achievementEntries.filter(({ def, progress }) => {
        if (categoryFilter !== 'all' && def.category !== categoryFilter) return false;
        if (statusFilter === 'unlocked' && !progress.unlocked) return false;
        if (statusFilter === 'in_progress' && progress.unlocked) return false;
        return true;
      }),
    [achievementEntries, categoryFilter, statusFilter]
  );

  const nextMilestone = useMemo(
    () =>
      achievementEntries
        .filter((e) => !e.progress.unlocked)
        .sort((a, b) => b.progress.pct - a.progress.pct)[0] ?? null,
    [achievementEntries]
  );

  const saveGoal = () => {
    const parsed = Math.max(5, Math.min(240, Math.round(Number(goalDraft) || 20)));
    onUpdateDailyGoal(parsed);
    setGoalDraft(String(parsed));
    setEditingGoal(false);
  };

  const handleCustomLog = () => {
    const parsed = Math.max(1, Math.min(360, Math.round(Number(customMinutes) || 15)));
    onLogManualSession(parsed);
    setShowLogger(false);
  };

  const getHeatCellClass = (mins: number) => {
    if (mins <= 0) return 'bg-[#ECEAE3] dark:bg-[#22262D]';
    if (mins < stats.dailyGoalMinutes * 0.5) return 'bg-[#B9D3DA] dark:bg-[#1E4552]';
    if (mins < stats.dailyGoalMinutes) return 'bg-[#6FA4B4] dark:bg-[#2B6D82]';
    return 'bg-[#1D4E5F] dark:bg-[#4FA3B8]';
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 md:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DC] pb-6 dark:border-[#24282E]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1C2127] dark:text-[#ECEEF0]">
            Reading Engagement & Badges
          </h1>
          <p className="mt-1.5 text-sm text-[#5E6670] dark:text-[#98A0AA]">
            Track daily reading streaks, cumulative time, and unlock milestone badges as you read.
          </p>
        </div>

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => onLogManualSession(10)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D5CC] bg-white px-3 py-2 text-xs font-medium text-[#1C2127] transition-colors hover:bg-[#F3F2ED] whitespace-nowrap shrink-0 dark:border-[#2E343C] dark:bg-[#191C21] dark:text-[#ECEEF0] dark:hover:bg-[#232830]"
          >
            <Plus className="h-3.5 w-3.5" />
            Log 10m
          </button>
          <button
            type="button"
            onClick={() => setShowLogger((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E5F] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#153b48] whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" />
            Log session
          </button>

          {showLogger && (
            <div className="absolute top-11 right-0 z-20 w-64 rounded-xl border border-[#DCDAD2] bg-white p-4 shadow-xl dark:border-[#2E343C] dark:bg-[#191C21]">
              <div className="text-xs font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
                Log offline reading time
              </div>
              <p className="mt-1 text-[11px] text-[#68707A] dark:text-[#929AA5]">
                Add minutes from print books or offline reading to update your streak and badges.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCustomLog();
                    if (e.key === 'Escape') setShowLogger(false);
                  }}
                  aria-label="Minutes to log"
                  className="w-20 rounded-lg border border-[#D4D2C8] bg-[#F7F6F3] px-2.5 py-1.5 text-xs tabular-nums dark:border-[#323842] dark:bg-[#21252C]"
                />
                <span className="text-xs text-[#646C76] dark:text-[#929AA5]">minutes</span>
                <button
                  type="button"
                  onClick={handleCustomLog}
                  className="ml-auto rounded-lg bg-[#1D4E5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153b48]"
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top 4 KPIs */}
      <div className="mt-8 grid grid-cols-2 gap-6 border-b border-[#E5E3DC] pb-8 md:grid-cols-4 dark:border-[#24282E]">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#646C76] dark:text-[#929AA5]">
            <Flame className="h-3.5 w-3.5 text-[#C06C2F]" />
            Daily streak
          </div>
          <div className="mt-2 font-display text-3xl font-semibold text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
            {stats.streakDays} {stats.streakDays === 1 ? 'day' : 'days'}
          </div>
          <div className="mt-1 text-xs text-[#6E7680] tabular-nums dark:text-[#8A929D]">
            Longest: {stats.longestStreak} {stats.longestStreak === 1 ? 'day' : 'days'}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#646C76] dark:text-[#929AA5]">
            <Clock className="h-3.5 w-3.5 text-[#1D4E5F] dark:text-[#5FB2C7]" />
            Total reading time
          </div>
          <div className="mt-2 font-display text-3xl font-semibold text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
            {formatDuration(stats.totalMinutes)}
          </div>
          <div className="mt-1 text-xs text-[#6E7680] tabular-nums dark:text-[#8A929D]">
            {stats.totalWordsRead.toLocaleString()} words read
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#646C76] dark:text-[#929AA5]">
            <BookOpenCheck className="h-3.5 w-3.5 text-[#3A7D5B]" />
            Books finished
          </div>
          <div className="mt-2 font-display text-3xl font-semibold text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
            {finishedCount}
          </div>
          <div className="mt-1 text-xs text-[#6E7680] tabular-nums dark:text-[#8A929D]">
            {readingCount} currently reading
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#646C76] dark:text-[#929AA5]">
            <Award className="h-3.5 w-3.5 text-[#1D4E5F] dark:text-[#5FB2C7]" />
            Badges unlocked
          </div>
          <div className="mt-2 font-display text-3xl font-semibold text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
            {unlockedCount} / {ACHIEVEMENTS.length}
          </div>
          <div className="mt-1 text-xs text-[#6E7680] tabular-nums dark:text-[#8A929D]">
            {highlightCount} highlights saved
          </div>
        </div>
      </div>

      {/* Daily goal + 7-day chart */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E5E3DC] bg-white p-6 lg:col-span-5 dark:border-[#262A30] dark:bg-[#171A1F]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
              <Target className="h-4 w-4 text-[#1D4E5F] dark:text-[#5FB2C7]" />
              Daily reading goal
            </div>
            {editingGoal ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  aria-label="Daily goal minutes"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveGoal();
                    if (e.key === 'Escape') setEditingGoal(false);
                  }}
                  className="w-16 rounded border border-[#D4D2C8] bg-[#F7F6F3] px-2 py-0.5 text-xs tabular-nums dark:border-[#323842] dark:bg-[#21252C]"
                />
                <button
                  type="button"
                  onClick={saveGoal}
                  className="inline-flex items-center gap-1 rounded bg-[#1D4E5F] px-2 py-1 text-xs font-medium text-white"
                >
                  <Check className="h-3 w-3" />
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(String(stats.dailyGoalMinutes));
                  setEditingGoal(true);
                }}
                className="text-xs font-medium text-[#1D4E5F] hover:underline dark:text-[#66BDD1]"
              >
                Edit target
              </button>
            )}
          </div>

          <div className="mt-5 flex items-baseline justify-between">
            <span className="font-display text-4xl font-semibold text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
              {Math.round(todayMinutes)}m
            </span>
            <span className="text-sm text-[#646C76] tabular-nums dark:text-[#929AA5]">
              of {stats.dailyGoalMinutes}m today ({goalPct}%)
            </span>
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#EAE8E1] dark:bg-[#262B33]">
            <div
              className="h-full rounded-full bg-[#1D4E5F] transition-all duration-300 dark:bg-[#4FA3B8]"
              style={{ width: `${goalPct}%` }}
            />
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#646C76] dark:text-[#929AA5]">
            {goalPct >= 100
              ? 'Daily target complete. Your streak is secured for today.'
              : `${Math.max(1, Math.round(stats.dailyGoalMinutes - todayMinutes))} more minutes of reading reaches today's goal.`}
          </p>

          {nextMilestone && (
            <div className="mt-5 border-t border-[#ECEAE3] pt-4 dark:border-[#24282E]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#646C76] dark:text-[#929AA5]">
                  Next milestone: <strong className="font-semibold text-[#1C2127] dark:text-[#ECEEF0]">{nextMilestone.def.title}</strong>
                </span>
                <span className="font-mono text-[11px] text-[#1D4E5F] tabular-nums dark:text-[#66BDD1]">
                  {nextMilestone.progress.current}/{nextMilestone.progress.target} {nextMilestone.def.unit}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE8E1] dark:bg-[#262B33]">
                <div
                  className="h-full rounded-full bg-[#3A7D5B] transition-all duration-300"
                  style={{ width: `${nextMilestone.progress.pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5E3DC] bg-white p-6 lg:col-span-7 dark:border-[#262A30] dark:bg-[#171A1F]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
              Past 7 days
            </h2>
            <span className="text-xs text-[#6E7680] tabular-nums dark:text-[#929AA5]">
              Goal line: {stats.dailyGoalMinutes}m
            </span>
          </div>

          <div className="relative mt-5 flex h-44 items-end gap-3 pt-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#1D4E5F]/35 dark:border-[#4FA3B8]/40"
              style={{
                bottom: `${Math.min(100, (stats.dailyGoalMinutes / maxWeekMin) * 100) * 0.78 + 18}%`,
              }}
            />

            {weekDays.map((day) => {
              const barPct = Math.max(day.minutes > 0 ? 6 : 2, (day.minutes / maxWeekMin) * 100);
              return (
                <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                  <div className="text-[11px] font-medium text-[#646C76] tabular-nums dark:text-[#929AA5]">
                    {day.minutes > 0 ? `${Math.round(day.minutes)}m` : '0m'}
                  </div>
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      title={`${day.label}: ${Math.round(day.minutes)} minutes`}
                      className={`w-full max-w-[38px] rounded-t-md transition-all duration-300 ${
                        day.isToday
                          ? 'bg-[#1D4E5F] dark:bg-[#4FA3B8]'
                          : day.minutes >= stats.dailyGoalMinutes
                          ? 'bg-[#3A7D5B]'
                          : 'bg-[#D3D1C8] dark:bg-[#2F3540]'
                      }`}
                      style={{ height: `${Math.min(100, barPct)}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs ${
                      day.isToday
                        ? 'font-semibold text-[#1C2127] dark:text-white'
                        : 'text-[#6E7680] dark:text-[#929AA5]'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 30-Day Activity Journal Heatmap */}
      <section className="mt-6 rounded-xl border border-[#E5E3DC] bg-white p-6 dark:border-[#262A30] dark:bg-[#171A1F]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
              30-day reading consistency
            </h2>
            <p className="mt-0.5 text-xs text-[#646C76] tabular-nums dark:text-[#929AA5]">
              {activeDaysLast30} active reading day{activeDaysLast30 === 1 ? '' : 's'} in the last 30 days
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#6E7680] dark:text-[#929AA5]">
            <span>Less</span>
            <span className="h-3 w-3 rounded-sm bg-[#ECEAE3] dark:bg-[#22262D]" aria-hidden="true" />
            <span className="h-3 w-3 rounded-sm bg-[#B9D3DA] dark:bg-[#1E4552]" aria-hidden="true" />
            <span className="h-3 w-3 rounded-sm bg-[#6FA4B4] dark:bg-[#2B6D82]" aria-hidden="true" />
            <span className="h-3 w-3 rounded-sm bg-[#1D4E5F] dark:bg-[#4FA3B8]" aria-hidden="true" />
            <span>Goal+</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-10 gap-1.5 sm:grid-cols-[repeat(15,minmax(0,1fr))]">
          {heatmapDays.map((d) => (
            <div
              key={d.key}
              title={`${d.label}: ${Math.round(d.minutes)} min`}
              className={`aspect-square rounded-sm transition-colors ${getHeatCellClass(d.minutes)} ${
                d.isToday ? 'ring-1 ring-[#1D4E5F] ring-offset-1 ring-offset-white dark:ring-[#4FA3B8] dark:ring-offset-[#171A1F]' : ''
              }`}
            />
          ))}
        </div>
      </section>

      {/* Achievements / Badges Section */}
      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
              Achievements & badges
            </h2>
            <p className="mt-1 text-xs text-[#646C76] tabular-nums dark:text-[#929AA5]">
              {unlockedCount} of {ACHIEVEMENTS.length} milestones earned
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AchievementCategory | 'all')}
              aria-label="Filter badges by category"
              className="rounded-lg border border-[#D8D6CD] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2127] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2C3138] dark:bg-[#191C21] dark:text-[#ECEEF0]"
            >
              {(Object.keys(CATEGORY_LABELS) as (AchievementCategory | 'all')[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-lg bg-[#EBEAE4] p-1 dark:bg-[#1D2127]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'unlocked', label: 'Unlocked' },
                  { id: 'in_progress', label: 'In progress' },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#1C2127] shadow-xs dark:bg-[#2C323B] dark:text-white'
                      : 'text-[#5E6670] hover:text-[#1C2127] dark:text-[#98A0AA] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredAchievements.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#D6D4CB] px-6 py-10 text-center text-sm text-[#646C76] dark:border-[#2D323A] dark:text-[#929AA5]">
            No badges match this filter yet.
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAchievements.map(({ def, progress }) => {
              const Icon = getBadgeIcon(def.id);
              return (
                <article
                  key={def.id}
                  className={`flex flex-col rounded-xl border p-5 transition-colors ${
                    progress.unlocked
                      ? 'border-[#1D4E5F]/35 bg-white dark:border-[#4FA3B8]/40 dark:bg-[#181C22]'
                      : 'border-[#E6E4DC] bg-[#F2F1EC]/60 dark:border-[#23272D] dark:bg-[#15181C]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        progress.unlocked
                          ? 'bg-[#1D4E5F] text-white dark:bg-[#4FA3B8] dark:text-[#0E1418]'
                          : 'bg-[#E5E3DC] text-[#7A828C] dark:bg-[#232830] dark:text-[#6D7682]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        progress.unlocked
                          ? 'text-[#2D6E4E] dark:text-[#66C794]'
                          : 'text-[#737B85] dark:text-[#868E98]'
                      }`}
                    >
                      {progress.unlocked ? 'Unlocked' : `${progress.pct}%`}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-lg font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
                    {def.title}
                  </h3>
                  <p className="mt-1 flex-1 text-xs leading-relaxed text-[#5E6670] dark:text-[#98A0AA]">
                    {def.description}
                  </p>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#646C76] tabular-nums dark:text-[#8E96A2]">
                      <span>{def.requirement}</span>
                      <span>
                        {progress.current}/{progress.target} {def.unit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E3E1D8] dark:bg-[#242932]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          progress.unlocked
                            ? 'bg-[#2D6E4E] dark:bg-[#52B886]'
                            : 'bg-[#1D4E5F]/75 dark:bg-[#4FA3B8]/80'
                        }`}
                        style={{ width: `${progress.pct}%` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
