import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AiAssistantView } from '@/components/ai/AiAssistantView';
import { parseAiExtractionJson } from '@/lib/aiScreenshotImport';
import { useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { takePhotos, usePhotos } from '@/store/usePhotos';

vi.mock('@/lib/aiScreenshotImport', async (load) => ({
  ...(await load<typeof import('@/lib/aiScreenshotImport')>()),
  compressImageToDataUrl: async () => 'data:image/jpeg;base64,AA',
}));

describe('AI meal receipts and confirmation', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    useHealthStore.getState().resetToFreshProfile({ name: 'Test' });
    useCoachChat.setState({ messages: [], sending: false });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the local receipt without a Key and can undo the meal after returning to chat', async () => {
    const { unmount } = render(<AiAssistantView />);
    fireEvent.change(screen.getByLabelText('报餐或提问'), { target: { value: '我刚吃了两个鸡蛋，喝了 250ml 牛奶' } });
    fireEvent.click(screen.getByLabelText('发送'));
    expect(await screen.findByLabelText('入账明细')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    expect(useHealthStore.getState().foodLogs).toHaveLength(2);
    unmount();
    render(<AiAssistantView />);
    fireEvent.click(screen.getByText('撤销这餐'));
    expect(screen.getByText('这餐已撤销或移除')).toBeVisible();
    expect(useHealthStore.getState().foodLogs).toHaveLength(0);
  });

  it('keeps the original date and selected portion when a pending photo is confirmed later', () => {
    const actions = parseAiExtractionJson(JSON.stringify({
      foods: [{ name: '测试面包', mealType: 'breakfast', grams: 100, calories: 250 }],
    }));
    useCoachChat.getState().setMessages([{
      id: 'photo', role: 'assistant', timestamp: Date.now(), recordDate: '2026-12-01', text: '核对份量', actions,
    }]);
    useHealthStore.getState().setSelectedDate('2026-12-02');
    render(<AiAssistantView />);
    expect(useHealthStore.getState().foodLogs).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('测试面包 克重'), { target: { value: '50' } });
    fireEvent.click(screen.getByText('记上'));
    expect(screen.queryByText('记上')).toBeNull();
    expect(useHealthStore.getState().foodLogs).toMatchObject([{ grams: 50, calories: 125, date: '2026-12-01' }]);
    expect(screen.getByLabelText('入账明细')).toBeVisible();
  });

  it('keeps photos from the first page in the box until there is a key, and sends nothing', async () => {
    const dish = new File(['x'], 'dish.jpg', { type: 'image/jpeg' });
    expect(takePhotos([dish, dish], '吃了一半')).toBe(true);
    expect(useHealthStore.getState().activeTab).toBe('ai');
    render(<AiAssistantView />);
    expect(await screen.findByAltText('图2')).toBeInTheDocument();
    expect(screen.getByLabelText('报餐或提问')).toHaveValue('吃了一半');
    expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument();
    expect(usePhotos.getState().waiting).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(useCoachChat.getState().messages).toEqual([]);
  });
});
