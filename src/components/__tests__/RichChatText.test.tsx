import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RichChatText } from '@/components/ai/RichChatText';

describe('RichChatText safe markdown renderer', () => {
  it('renders bold, inline code formulas, and bullet items cleanly without raw markdown tokens', () => {
    render(
      <RichChatText
        content={`1. **早餐 · 恰巴塔 ×2**\n   - 算式：\`1110 ÷ 4.184 = 265 kcal\`\n   - *提示：多喝水*`}
      />,
    );
    expect(screen.getByText('早餐 · 恰巴塔 ×2').tagName).toBe('STRONG');
    expect(screen.getByText('1110 ÷ 4.184 = 265 kcal').tagName).toBe('CODE');
    expect(screen.getByText('提示：多喝水').tagName).toBe('EM');
  });

  it('recursively renders inline code nested inside bold and italic spans with zero raw backticks', () => {
    const { container } = render(
      <RichChatText
        content={`**蛋白质 \`72.9g\`** 与 *整包约 \`593 kcal\` 钠 \`1932mg\`*`}
      />,
    );
    expect(container.textContent).not.toContain('`');
    expect(container.textContent).not.toContain('**');
    expect(screen.getByText('72.9g').tagName).toBe('CODE');
    expect(screen.getByText('593 kcal').tagName).toBe('CODE');
    expect(screen.getByText('1932mg').tagName).toBe('CODE');
  });
});
