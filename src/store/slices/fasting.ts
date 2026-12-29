import { checkFastWindow, nextFastUpdate } from '@/lib/mealFasting';
import { getProtocolHours } from '@/lib/nutrition';
import { removeWithUndo, tombstones, uid } from '../helpers';
import type { FastingSlice, SliceTools } from '../types';

export function createFastingSlice(tools: SliceTools): FastingSlice {
  const { set, get, say, toast } = tools;
  const goal = () => getProtocolHours(get().profile.fastingProtocol, get().profile.customFastingHours);

  return {
    startFasting: (customHours) =>
      set((s) => {
        const now = Date.now();
        const targetHours = customHours ?? goal();
        const closed = s.fastingSessions.map((fs) =>
          fs.endAt === null ? { ...fs, endAt: now, updatedAt: nextFastUpdate(fs, now) } : fs,
        );
        return {
          fastingSessions: [...closed, { id: uid('fast'), startAt: now, targetHours, endAt: null }],
          toast: toast(say(`开始计时，目标 ${targetHours} 小时`, `Fast started, ${targetHours} h goal`)),
        };
      }),

    stopFasting: () =>
      set((s) => {
        const now = Date.now();
        if (!s.fastingSessions.some((fs) => fs.endAt === null)) return {};
        return {
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null ? { ...fs, endAt: now, updatedAt: nextFastUpdate(fs, now) } : fs,
          ),
          toast: toast(say('断食结束了', 'Fast ended')),
        };
      }),

    adjustFastingStart: (hoursAgo) =>
      set((s) => {
        const now = Date.now();
        // A fast cannot start before the previous one ended
        const floor = Math.max(0, ...s.fastingSessions.map((fs) => fs.endAt ?? 0));
        return {
          fastingSessions: s.fastingSessions.map((fs) =>
            fs.endAt === null
              ? { ...fs, startAt: Math.max(floor, now - Math.max(0, hoursAgo) * 3_600_000), updatedAt: nextFastUpdate(fs, now) }
              : fs,
          ),
        };
      }),

    logCompletedFast: (durationHours, targetHours, endAtMs) => {
      const now = Date.now();
      const endAt = endAtMs ?? now;
      const error = checkFastWindow(get().fastingSessions, durationHours, endAt, now);
      if (error) {
        get().showToast(
          {
            duration: say('请输入 4 至 48 小时', 'Enter 4 to 48 hours'),
            time: say('请选择已过去的结束时间', 'Use a past end time'),
            overlap: say('与已有断食计时重叠', 'Overlaps another fast'),
          }[error],
        );
        return;
      }
      const created = {
        id: uid('fast'),
        startAt: Math.round(endAt - durationHours * 3_600_000),
        endAt,
        targetHours: targetHours ?? goal(),
      };
      set((curr) => ({
        fastingSessions: [...curr.fastingSessions, created],
        toast: toast(say(`补上了 ${durationHours.toFixed(1)} 小时`, `Added ${durationHours.toFixed(1)} h`), () =>
          set((prev) => ({
            fastingSessions: prev.fastingSessions.filter((f) => f.id !== created.id),
            deletedIds: tombstones(prev.deletedIds, [created.id]),
            toast: null,
          })),
        ),
      }));
    },

    deleteFastingSession: (id) => removeWithUndo(tools, 'fastingSessions', id, 'fast', say('这次断食删掉了', 'Fast removed')),
  };
}
