import { sendAiCoachChatTurn, type HealthContextSnapshot } from './aiCoachChat';
import { loadAiConfig } from './aiScreenshotImport';
import { sumMacros } from './nutrition';
import { say } from './say';

/** What the person's own AI makes of a dish that is not in the food list */
export async function estimateFood(dish: string, healthContext: HealthContextSnapshot) {
  const { actions } = await sendAiCoachChatTurn({
    config: loadAiConfig(),
    history: [],
    newUserText: say(`帮我估一下「${dish}」的热量和蛋白质，并填好记录。`, `Estimate the calories and protein in "${dish}" and fill in the entry.`),
    newImages: [],
    healthContext,
  });
  const total = sumMacros(actions?.foods ?? []);
  if (total.calories <= 0) throw new Error(say('没估出来，自己填一个大概的数也行。', 'No estimate came back. A rough figure of your own will do.'));
  return total;
}
