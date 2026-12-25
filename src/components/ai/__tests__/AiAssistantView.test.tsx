import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AiAssistantView } from '@/components/ai/AiAssistantView';
import { parseAiExtractionJson } from '@/lib/aiScreenshotImport';
import { useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { takePhotos, useAsk } from '@/store/useAsk';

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
    expect(useAsk.getState().waiting).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(useCoachChat.getState().messages).toEqual([]);
  });

  describe('the key', () => {
    const answer = (body: object, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
    const enter = async (key: string) => {
      fireEvent.click(screen.getByRole('button', { name: '填 API Key' }));
      fireEvent.change(screen.getByLabelText('API Key'), { target: { value: key } });
      fireEvent.click(screen.getByRole('button', { name: '保存' }));
    };
    afterEach(() => localStorage.removeItem('leanpulse-ai-vision-config-v1'));

    it('is saved and tried with one button, and the settings are gone when it works', async () => {
      answer({ choices: [{ message: { content: 'OK' } }], data: [] });
      render(<AiAssistantView />);
      await enter('sk-good');
      await waitFor(() => expect(screen.queryByLabelText('API Key')).toBeNull());
      expect(JSON.parse(localStorage.getItem('leanpulse-ai-vision-config-v1')!)).toMatchObject({ apiKey: 'sk-good', providerId: 'deepseek' });
      expect(useHealthStore.getState().toast?.message).toBe('连上了，可以拍照和提问了');
    });

    it('is kept when it does not work, and the reason is said right there', async () => {
      answer({ error: { message: 'no' } }, 401);
      render(<AiAssistantView />);
      await enter('sk-bad');
      expect(await screen.findByRole('alert')).toHaveTextContent('存下了，但没连上。密钥无效或已过期 (401)');
      expect(JSON.parse(localStorage.getItem('leanpulse-ai-vision-config-v1')!).apiKey).toBe('sk-bad');
    });

    it('is all that has to be entered, unless the provider is one of their own', () => {
      render(<AiAssistantView />);
      fireEvent.click(screen.getByRole('button', { name: '填 API Key' }));
      expect(screen.getByLabelText('接口地址')).not.toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: /自定义/ }));
      expect(screen.getByLabelText('接口地址')).toBeVisible();
    });
  });
});
