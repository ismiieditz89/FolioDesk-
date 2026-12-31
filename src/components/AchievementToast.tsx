import { Award, X } from 'lucide-react';
import type { AchievementDef } from '../types/ebook';

interface AchievementToastProps {
  achievement: AchievementDef;
  onDismiss: () => void;
  onViewAll: () => void;
}

export function AchievementToast({
  achievement,
  onDismiss,
  onViewAll,
}: AchievementToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-5 bottom-5 z-50 w-full max-w-sm rounded-xl border border-[#1D4E5F]/30 bg-white p-4 shadow-[0_14px_38px_-10px_rgba(15,23,32,0.28)] transition-all duration-200 dark:border-[#4FA3B8]/40 dark:bg-[#191D23] dark:shadow-[0_16px_42px_-10px_rgba(0,0,0,0.65)]"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1D4E5F] text-white dark:bg-[#4FA3B8] dark:text-[#0E1418]">
          <Award className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-[#1D4E5F] dark:text-[#66BDD1]">
            Achievement unlocked
          </div>
          <h4 className="mt-0.5 font-display text-base font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
            {achievement.title}
          </h4>
          <p className="mt-0.5 text-xs leading-relaxed text-[#5E6670] dark:text-[#9AA2AC]">
            {achievement.description}
          </p>
          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onViewAll();
                onDismiss();
              }}
              className="text-xs font-medium text-[#1D4E5F] hover:underline dark:text-[#66BDD1]"
            >
              View badges
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs text-[#737B85] hover:text-[#1C2127] dark:hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close notification"
          className="rounded p-1 text-[#7A828C] hover:bg-[#F2F1EC] hover:text-[#1C2127] dark:hover:bg-[#252A32] dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
