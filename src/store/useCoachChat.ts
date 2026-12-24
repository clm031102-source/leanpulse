import { create } from 'zustand';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { mealTime, splitReportedMeal } from '@/lib/reportedMeal';
import { resolveMealIntent } from '@/lib/mealIntent';
import { parseQuickMealText } from '@/lib/smartMealParser';
import { sendAiCoachChatTurn, type AiChatMessage, type HealthContextSnapshot } from '@/lib/aiCoachChat';
import type { AiVisionConfig } from '@/lib/aiScreenshotImport';
import { minutesOfDay } from '@/lib/clock';
import { formatTime } from '@/lib/date';
import { guessMealType } from '@/lib/dayClock';
import { useHealthStore } from './useHealthStore';
import { say } from '@/lib/say';

const CHAT_STORAGE_KEY = 'leanpulse-ai-chat-history-v1';

function loadHistory(): AiChatMessage[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CHAT_STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(-24).map((m) =>
      typeof m.eatenAt === 'number' && Number.isFinite(m.eatenAt)
        ? { ...m, eatenAt: formatTime(m.eatenAt) } : m,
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
        name: line.name, foodId: line.food.id, date: intent.date, eatenAt,
        mealType: meal, grams: line.grams, servingLabel: line.servingLabel, ...line.macros,
      })));
      reply.text = say('按食物库估算，没说份量的按常用一份计算。', 'Estimated from your food library. Unspecified portions use one serving.');
    } else {
      const { displayText, actions } = await sendAiCoachChatTurn({
        config, history: messages, newUserText: msg.text, newImages: msg.images ?? [],
        healthContext, defaultMeal: meal, sentAt: msg.timestamp,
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
          reply.text = say('档案已切换，本次识别结果没有写入。', 'The profile changed, so this result was not logged.');
          return;
        }
        const { foods, pending } = splitReportedMeal(actions, intent, msg.timestamp);
        if (foods.length) reply.mealIds = current.addFoodBatch(foods);
        reply.actions = pending;
      }
      if (intent.kind === 'log' && !reply.mealIds && !reply.actions) {
        reply.text += `\n\n${say('本次未获得可入账的食物明细，请补充食物名和份量。', 'No food to log came back. Add names and amounts.')}`;
      }
    }
  } catch (error) {
    reply.isError = true;
    reply.text = !config.apiKey.trim()
      ? say(
        '这条消息需要 AI 识别，尚未入账。请填写 API Key，或输入食物库里的常见食物和份量。',
        'This needs AI, so nothing was logged. Add an API key, or name a common food and its amount.',
      )
      : error instanceof Error ? error.message : say('请求失败，未入账。请稍后重试。', 'The request failed and nothing was logged. Try again later.');
  } finally {
    reply.timestamp = Date.now();
    if (useCoachChat.getState().messages.includes(msg)) setMessages((prev) => [...prev, reply]);
    useCoachChat.setState({ sending: false });
  }
}
