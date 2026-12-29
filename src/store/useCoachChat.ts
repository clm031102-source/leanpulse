import { create } from 'zustand';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { mealTime, splitReportedMeal } from '@/lib/reportedMeal';
import { resolveMealIntent } from '@/lib/mealIntent';
import { parseQuickMealText } from '@/lib/smartMealParser';
import { sendAiCoachChatTurn, type AiChatMessage, type HealthContextSnapshot } from '@/lib/aiCoachChat';
import type { AiVisionConfig } from '@/lib/aiScreenshotImport';
import { minutesOfDay } from '@/lib/clock';
import { formatBeijingTime } from '@/lib/date';
import { guessMealType } from '@/lib/dayClock';
import { useHealthStore } from './useHealthStore';

const CHAT_STORAGE_KEY = 'leanpulse-ai-chat-history-v1';

function loadHistory(): AiChatMessage[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CHAT_STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(-24).map((m) =>
      typeof m.eatenAt === 'number' && Number.isFinite(m.eatenAt)
        ? { ...m, eatenAt: formatBeijingTime(m.eatenAt) } : m,
    );
  } catch {
    return [];
  }
}

interface ChatState {
  messages: AiChatMessage[];
  sending: boolean;
  setMessages: (next: AiChatMessage[] | ((prev: AiChatMessage[]) => AiChatMessage[])) => void;
}

// Keep a single outstanding request even if the user switches tabs mid-response.
export const useCoachChat = create<ChatState>((set) => ({
  messages: loadHistory(),
  sending: false,
  setMessages: (next) => set((prev) => ({
    messages: (typeof next === 'function' ? next(prev.messages) : next).slice(-24),
  })),
}));

useCoachChat.subscribe(({ messages }, prev) => {
  if (messages === prev.messages) return;
  try {
    const compact = messages.map((m) => ({
      ...m, images: m.images?.map(({ id, label }) => ({ id, label, dataUrl: '' })),
    }));
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // The health diary is persisted separately.
  }
});

export async function answerCoachMessage(
  msg: AiChatMessage, config: AiVisionConfig, healthContext: HealthContextSnapshot,
  questionOnly = false,
): Promise<void> {
  const { messages, sending, setMessages } = useCoachChat.getState();
  if (sending || messages.some((m) => m.id === msg.id)) return;
  useCoachChat.setState({ sending: true });
  setMessages([...messages, msg]);
  const state = useHealthStore.getState();
  const say = (zh: string, en: string) => (state.preferences.locale === 'en' ? en : zh);
  const reply: AiChatMessage = {
    id: 'reply-' + msg.id, role: 'assistant', timestamp: msg.timestamp,
    text: '',
  };
  try {
    const intent = resolveMealIntent(msg.text, healthContext.dateIso, msg.timestamp, Boolean(msg.images?.length));
    if (questionOnly) intent.kind = 'skip';
    const eatenAt = mealTime(intent, msg.timestamp);
    const meal = intent.mealType ?? guessMealType(minutesOfDay(new Date(intent.at)));
    reply.recordDate = intent.date;
    reply.eatenAt = eatenAt;
    const local = intent.kind !== 'skip' && !msg.images?.length
      ? parseQuickMealText(msg.text, [...state.customFoods, ...BUILTIN_FOODS]) : [];
    if (local.length && (intent.kind === 'log' ||
        (intent.kind === 'review' && local.length === 1 && local[0].food.isCustom && local[0].food.name === msg.text && intent.at <= msg.timestamp))) {
      reply.mealIds = state.addFoodBatch(local.map((line) => ({
        name: line.food.name, foodId: line.food.id, date: intent.date, eatenAt,
        mealType: meal, grams: line.grams, servingLabel: line.servingLabel, ...line.macros,
      })));
      reply.text = say('按食物库估算，没说份量的按常用一份计算。', 'Estimated from your food list. Where no amount was given, one usual serving is used.');
    } else {
      const { displayText, actions } = await sendAiCoachChatTurn({
        config, history: messages, newUserText: msg.text, newImages: msg.images ?? [],
        healthContext, defaultMeal: meal, sentAt: msg.timestamp, locale: state.preferences.locale,
      });
      // Clearing a conversation should also discard any response still in flight.
      if (!useCoachChat.getState().messages.includes(msg)) return;
      reply.text = displayText;
      if (actions) {
        const current = useHealthStore.getState();
        const sameProfile = current.profile.startDate === state.profile.startDate &&
          current.profile.name === state.profile.name &&
          current.preferences.showDemoBanner === state.preferences.showDemoBanner;
        if (!sameProfile) {
          reply.text = say('记录本已经换了一份，这次识别的结果没有写进去。', 'The diary was replaced in the meantime, so this result was not saved.');
          return;
        }
        const { foods, pending } = splitReportedMeal(actions, intent, msg.timestamp);
        if (foods.length) reply.mealIds = current.addFoodBatch(foods);
        reply.actions = pending;
      }
      if (intent.kind === 'log' && !reply.mealIds && !reply.actions) {
        reply.text += say('\n\n这次没有认出可以记的食物，补一下食物名和份量就行。', '\n\nNo food could be read from that. Add the name and the amount.');
      }
    }
  } catch (error) {
    reply.isError = true;
    reply.text = !config.apiKey.trim()
      ? say(
          '这条要靠 AI 来认，还没有记上。填上 API Key，或者直接说食物库里有的食物和份量。',
          'This one needs the AI and has not been logged. Add an API key, or name a food from the food list with its amount.',
        )
      : error instanceof Error && error.message ? error.message : say('没成功，没有记上。稍后再试。', 'That did not work and nothing was logged. Try again later.');
  } finally {
    reply.timestamp = Date.now();
    if (useCoachChat.getState().messages.includes(msg)) setMessages((prev) => [...prev, reply]);
    useCoachChat.setState({ sending: false });
  }
}
