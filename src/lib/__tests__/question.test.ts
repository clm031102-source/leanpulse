import { describe, expect, it } from 'vitest';
import { asksSomething } from '../question';

describe('telling a question from something to log', () => {
  it.each(['今晚火锅怎么点', '能不能喝奶茶？', '为什么体重不动', '蛋白粉什么时候喝', '减脂可以吃水果吗', 'can I have pizza tonight?', 'what should I eat', 'how much protein is enough'])('asks: %s', (t) => {
    expect(asksSomething(t)).toBe(true);
  });
  it.each(['两个鸡蛋一杯豆浆', '火锅1500大卡', '昨天体重70.8，今天70.5', '卧推60公斤 5组8个', '2 eggs and toast', 'ran 5k', '', '什么都没吃', '随便吃了点什么'])('logs: %s', (t) => {
    expect(asksSomething(t)).toBe(false);
  });
});
