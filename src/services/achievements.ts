import type {
  AchievementDef,
  AchievementProgress,
  BookMeta,
  HighlightItem,
  ReadingStats,
} from '../types/ebook';
import { ACHIEVEMENTS } from '../types/ebook';

export function getAchievementProgress(
  achievement: AchievementDef,
  stats: ReadingStats,
  books: BookMeta[],
  highlightCount: number
): AchievementProgress {
  const finishedCount = books.filter((b) => b.status === 'finished').length;
  const alreadyUnlocked = stats.unlockedAchievements.includes(achievement.id);
  let current = 0;

  switch (achievement.id) {
    case 'first-open':
      current = stats.formatsOpened.length;
      break;
    case 'streak-3':
    case 'streak-7':
    case 'streak-30':
      current = Math.max(stats.streakDays, stats.longestStreak);
      break;
    case 'night-owl':
      current = stats.nightOwlSessions ?? 0;
      break;
    case 'dedicated-reader':
    case 'time-120':
    case 'time-600':
      current = Math.floor(stats.totalMinutes);
      break;
    case 'book-finisher':
    case 'shelf-3-finished':
      current = finishedCount;
      break;
    case 'format-explorer':
      current = stats.formatsOpened.length;
      break;
    case 'importer':
      current = stats.importedCount ?? books.filter((b) => !b.isSample).length;
      break;
    case 'first-highlight':
    case 'annotator':
      current = highlightCount;
      break;
    case 'audio-listener':
      current = stats.audioUsed ? 1 : 0;
      break;
    default:
      current = alreadyUnlocked ? achievement.target : 0;
  }

  const unlocked = alreadyUnlocked || current >= achievement.target;
  const pct = unlocked ? 100 : Math.min(99, Math.round((current / Math.max(1, achievement.target)) * 100));

  return {
    current: Math.min(current, achievement.target),
    target: achievement.target,
    pct,
    unlocked,
  };
}

export function evaluateAchievementsDiff(
  stats: ReadingStats,
  books: BookMeta[],
  highlights: HighlightItem[],
  extras?: { usedAudio?: boolean; importedFile?: boolean }
): { nextStats: ReadingStats; newlyUnlocked: AchievementDef[] } {
  const workingStats: ReadingStats = {
    ...stats,
    audioUsed: stats.audioUsed || extras?.usedAudio || false,
    importedCount: (stats.importedCount ?? 0) + (extras?.importedFile ? 1 : 0),
  };

  const prevSet = new Set(workingStats.unlockedAchievements);
  const newlyUnlocked: AchievementDef[] = [];

  for (const def of ACHIEVEMENTS) {
    const progress = getAchievementProgress(def, workingStats, books, highlights.length);
    if (progress.unlocked && !prevSet.has(def.id)) {
      prevSet.add(def.id);
      newlyUnlocked.push(def);
    }
  }

  return {
    nextStats: {
      ...workingStats,
      unlockedAchievements: Array.from(prevSet),
    },
    newlyUnlocked,
  };
}
