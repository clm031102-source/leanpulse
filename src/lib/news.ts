/** The version the news is about. Raise it together with the text in WhatsNewModal. */
export const NEWS_VERSION = '3.1';

const SEEN_KEY = 'leanpulse-news-seen';

/**
 * Sentences the news quotes: sets, a shared dish, their own calories, two days at once.
 * A test reads every one of them, so the page cannot promise what the log does not understand.
 */
export const SAYINGS = {
  zh: ['卧推60公斤 5组8个', '和老婆分了一个披萨', '火锅1500大卡', '昨天体重70.8，今天70.5'],
  en: ['bench 60kg 5x8', 'split a pizza with my wife', 'hot pot 1500 kcal', 'yesterday 156.1 lb, today 155.4 lb'],
} as const;

export function newsSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === NEWS_VERSION;
  } catch {
    // Nowhere to remember it, so it would come back every time
    return true;
  }
}

export function markNewsSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, NEWS_VERSION);
  } catch {
    // Storage is full: it may show once more
  }
}
