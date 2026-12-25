import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createDemoHealthState } from '@/data/demoSeed';
import { useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { useAsk } from '@/store/useAsk';

vi.mock('@/lib/aiScreenshotImport', async (load) => ({
  ...(await load<typeof import('@/lib/aiScreenshotImport')>()),
  compressImageToDataUrl: async () => 'data:image/jpeg;base64,AA',
}));

const TODAY = '2026-12-24';
const s = useHealthStore.getState;
const text = () => document.body.textContent ?? '';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => fireEvent.click(button(name));
const figure = () => document.querySelector('[data-figure]')!.textContent;
const noWindow = () => expect(document.querySelector('[role=dialog]')).toBeNull();
const kcalToday = () => s().foodLogs.filter((f) => f.date === TODAY).reduce((n, f) => n + f.calories, 0);

/** 17:20 in Beijing, breakfast, lunch and a snack on record */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
  const demo = createDemoHealthState(TODAY);
  act(() => useHealthStore.setState({ ...demo, preferences: { ...demo.preferences, showDemoBanner: false, locale: 'zh' }, selectedDate: TODAY, activeTab: 'dashboard', quickLog: { open: false }, quickWeighOpen: false, toast: null }));
  render(<App />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('everything a day needs, on the first page and in place', () => {
  it('logs a usual food with one tap, into the meal of this hour', () => {
    const before = kcalToday();
    const first = within(screen.getByRole('group', { name: '点一下就记上' })).getAllByRole('button', { name: /^记上/ })[0];
    const kcal = Number(first.textContent!.match(/([\d,]+) 千卡$/)![1]);
    fireEvent.click(first);
    expect(kcalToday()).toBe(before + kcal);
    expect(s().foodLogs[0]).toMatchObject({ date: TODAY, mealType: 'dinner' });
    noWindow();
    act(() => s().toast!.undo!());
    expect(kcalToday()).toBe(before);
  });

  it('shows what a sentence would leave before it is saved, and saves it with Enter', async () => {
    const before = Number(figure());
    const box = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '两个鸡蛋，走了8000步' } });
    await waitFor(() => expect(document.querySelector('[data-label]')!.textContent).toBe('吃完还能吃'), { timeout: 5000 });
    const eggs = before - Number(figure());
    expect(eggs).toBeGreaterThan(100);
    noWindow();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(s().dailySteps[TODAY]).toBe(8000);
    expect(s().quickLog.open).toBe(false);
    expect(document.querySelector('[data-label]')!.textContent).toBe('还能吃');
    expect(Number(figure())).toBe(before - eggs);
    expect(box).toHaveValue('');
  });

  it('keeps in the box what it did not understand', async () => {
    const box = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '一个鸡蛋，咕噜咕噜饼' } });
    await screen.findByText('食物库里没有，填一次以后就认识了', {}, { timeout: 5000 });
    fireEvent.click(button('先记这 1 条'));
    expect(box).toHaveValue('咕噜咕噜饼');
    expect(s().quickLog.open).toBe(true);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(s().quickLog.open).toBe(false);
    expect(box).toHaveValue('');
  });

  it('hands a question to the assistant', async () => {
    const box = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '今晚火锅怎么点' } });
    fireEvent.click(await screen.findByRole('button', { name: /交给 AI 助手/ }, { timeout: 5000 }));
    expect(s().activeTab).toBe('ai');
    await waitFor(() => expect(screen.getByLabelText('报餐或提问')).toHaveValue('今晚火锅怎么点'), { timeout: 5000 });
  });

  it('adds a glass with a tap on the glass', () => {
    const before = s().waterLogs.length;
    tap(/按住一直倒$/);
    expect(s().waterLogs).toHaveLength(before + 1);
    expect(s().waterLogs.at(-1)!.amountMl).toBeGreaterThanOrEqual(200);
    noWindow();
  });

  it('weighs in place, and the scale in the corner follows the hand', () => {
    tap(/点一下记体重$/);
    noWindow();
    const field = screen.getByRole('textbox', { name: /^体重，单位/ });
    fireEvent.change(field, { target: { value: '74.2' } });
    expect(button(/^74\.2 kg 体重/)).toBeInTheDocument();
    tap('记下来');
    expect(s().weightLogs.at(-1)).toMatchObject({ date: TODAY, weightKg: 74.2 });
    expect(screen.queryByRole('textbox', { name: /^体重，单位/ })).toBeNull();
    expect(button(/点一下记体重$/)).not.toHaveAccessibleName(/74\.2/);
  });

  it('sets steps and sleep in place', () => {
    tap(/^[\d,]+ 步 目标/);
    fireEvent.change(screen.getByRole('textbox', { name: '这天的步数' }), { target: { value: '9100' } });
    expect(button(/^9,100 步/)).toBeInTheDocument();
    tap('记下来');
    expect(s().dailySteps[TODAY]).toBe(9100);
    tap(/小时 昨晚睡了 点一下改$/);
    fireEvent.keyDown(screen.getByRole('slider', { name: '滑动选睡了多久' }), { key: 'Home' });
    tap('昨晚吃得咸？');
    tap('记下来');
    expect(s().sleepLogs.find((x) => x.date === TODAY)).toMatchObject({ hours: 2, highSodium: true });
  });

  it('opens a meal of the ring under the egg', () => {
    tap(/^12:37 午餐/);
    const box = document.querySelector('.console')!;
    expect(box.querySelectorAll('li')).toHaveLength(3);
    fireEvent.click(within(box as HTMLElement).getByRole('button', { name: '再加一样' }));
    expect(s().quickLog).toMatchObject({ open: true, mealType: 'lunch' });
    // Back to the meal, and from there back to the day
    fireEvent.click(within(box as HTMLElement).getByRole('button', { name: '不记了' }));
    expect(within(box as HTMLElement).getByRole('button', { name: '再加一样' })).toBeInTheDocument();
    tap('收起');
    expect(screen.getByRole('region', { name: '现在做什么' })).toBeInTheDocument();
  });

  it('turns the egg over to the label and back', () => {
    const back = document.querySelector('.stage-back')!;
    expect(back).toHaveAttribute('inert');
    fireEvent.click(screen.getAllByRole('button', { name: '看成分表' })[0]);
    expect(back).not.toHaveAttribute('inert');
    fireEvent.click(within(back as HTMLElement).getByRole('button', { name: '翻回去' }));
    expect(back).toHaveAttribute('inert');
  });

  it('goes back over the day with the sun', () => {
    const now = Number(figure());
    const sun = screen.getByRole('slider', { name: '拖动太阳，回看这一天' });
    for (let i = 0; i < 2; i++) fireEvent.keyDown(sun, { key: 'PageDown' });
    expect(document.querySelector('[data-label]')!.textContent).toBe('13:20 还能吃');
    expect(Number(figure()!.replace(',', ''))).toBeGreaterThan(now);
    fireEvent.keyDown(sun, { key: 'Home' });
    expect(Number(figure()!.replace(',', ''))).toBeGreaterThan(1400);
    fireEvent.keyDown(sun, { key: 'Escape' });
    expect(Number(figure())).toBe(now);
    expect(document.querySelector('[data-label]')!.textContent).toBe('还能吃');
  });

  it('puts away what was open when the day or the page changes', () => {
    tap(/^[\d,]+ 步 目标/);
    act(() => s().setSelectedDate('2026-12-23'));
    expect(screen.queryByRole('textbox', { name: '这天的步数' })).toBeNull();
    act(() => s().openQuickLog());
    act(() => s().setActiveTab('habits'));
    expect(s().quickLog.open).toBe(false);
    noWindow();
  });

  it('says the same in a window on the other pages', async () => {
    act(() => s().setActiveTab('habits'));
    act(() => s().openQuickLog());
    expect(await screen.findByRole('dialog', { name: '记一笔' }, { timeout: 5000 })).toBeInTheDocument();
    act(() => s().closeQuickLog());
    act(() => s().setQuickWeighOpen(true));
    expect(await screen.findByRole('dialog', { name: '记体重' }, { timeout: 5000 })).toBeInTheDocument();
    act(() => s().setQuickWeighOpen(false));
  });

  it('walks through the small things one at a time', () => {
    act(() => useHealthStore.setState({ waterLogs: s().waterLogs.filter((w) => w.date !== TODAY) }));
    const more = button(/^还有 \d 件小事$/);
    const first = screen.getByRole('region', { name: '现在做什么' }).textContent;
    fireEvent.click(more);
    expect(screen.getByRole('region', { name: '现在做什么' }).textContent).not.toBe(first);
    expect(text()).toMatch(/第 2 件，共 \d 件/);
  });
});

describe('the weight line on the first page', () => {
  it('can be read on any day, behind and ahead', () => {
    const map = document.querySelector('.weight-scene')!;
    const yolk = screen.getByRole('slider', { name: '拖动蛋黄，看哪天多重' });
    const said = () => yolk.getAttribute('aria-valuetext')!;
    expect(said()).toMatch(/^今天 75\.\d kg$/);
    fireEvent.keyDown(yolk, { key: 'Home' });
    expect(said()).toMatch(/^10月1日 8\d\.\d kg$/);
    fireEvent.keyDown(yolk, { key: 'End' });
    expect(said()).toMatch(/^3 月.旬 70\.0 kg$/);
    expect(map.textContent).toContain('大约会是这个数');
    fireEvent.blur(yolk);
    expect(said()).toMatch(/^今天/);
  });

  it('bends when they would walk more', () => {
    expect(text()).toMatch(/照这个速度，2027 年 3 月.旬到目标/);
    tap('每天多走 2,000 步');
    expect(text()).toMatch(/这样走，2027 年 \d 月.旬就能到目标，早 \d+ 天/);
    tap('每天多走 2,000 步');
    expect(text()).toContain('照这个速度');
  });
});

describe('the wall on the first page', () => {
  it('opens a day and goes back up to it', () => {
    const cell = document.querySelector<HTMLElement>('[data-cell="2026-12-20"]')!;
    expect(cell).toHaveAccessibleName(/^2026-12-20 吃了/);
    fireEvent.click(cell);
    expect(s().selectedDate).toBe('2026-12-20');
  });
});

describe('the moment today counts', () => {
  const pill = () => document.querySelector('.streak-up')?.textContent ?? null;
  it('says how many days in a row it makes, once', () => {
    expect(s().waterLogs.some((w) => w.date === TODAY)).toBe(true);
    act(() => useHealthStore.setState({ waterLogs: s().waterLogs.filter((w) => w.date !== TODAY), habitCheckIns: {} }));
    expect(pill()).toBeNull();
    tap(/按住一直倒$/);
    expect(pill()).toMatch(/^连续 \d+ 天$/);
    act(() => s().clearToast());
    expect(pill()).toBeNull();
    tap(/按住一直倒$/);
    expect(pill()).toBeNull();
  });
  it('is not mistaken for records that arrive from elsewhere', () => {
    act(() => useHealthStore.setState({ waterLogs: s().waterLogs.filter((w) => w.date !== TODAY), habitCheckIns: {}, toast: null }));
    act(() => useHealthStore.setState({ waterLogs: [...s().waterLogs, { id: 'w', date: TODAY, amountMl: 250, timestamp: 0 }] }));
    expect(pill()).toBeNull();
  });
});

describe('turning the day with a finger', () => {
  const egg = () => document.querySelector('.egg-slide')!;
  const swipe = (by: [number, number], on: Element = egg(), pointerType = 'touch') => {
    const at = { pointerId: 1, pointerType, isPrimary: true };
    fireEvent.pointerDown(on, { ...at, clientX: 200, clientY: 300 });
    for (let i = 1; i <= 6; i++) fireEvent.pointerMove(on, { ...at, clientX: 200 + (by[0] * i) / 6, clientY: 300 + (by[1] * i) / 6 });
    fireEvent.pointerUp(on, { ...at, clientX: 200 + by[0], clientY: 300 + by[1] });
  };

  it('goes a day back to the right and a day on to the left', () => {
    swipe([120, 6]);
    expect(s().selectedDate).toBe('2026-12-23');
    swipe([-120, -4]);
    swipe([-120, 10]);
    expect(s().selectedDate).toBe('2026-12-25');
  });

  it('stays for a small push, for scrolling, and for a mouse', () => {
    swipe([30, 2]);
    swipe([50, 140]);
    swipe([120, 6], egg(), 'mouse');
    expect(s().selectedDate).toBe(TODAY);
  });

  it('leaves alone what is moved by hand on the ring', () => {
    swipe([120, 6], screen.getByRole('slider', { name: '拖动太阳，回看这一天' }));
    swipe([120, 6], button(/点一下记体重$/));
    expect(s().selectedDate).toBe(TODAY);
  });

  it('is off while something is being set', () => {
    tap(/点一下记体重$/);
    swipe([120, 6]);
    expect(s().selectedDate).toBe(TODAY);
  });
});

describe('what the sun is for', () => {
  beforeEach(() => {
    cleanup();
    localStorage.removeItem('leanpulse-knows');
    render(<App />);
  });
  const hint = () => document.querySelector('.stage-hint')?.textContent ?? null;

  it('is written along the way ahead until someone has dragged it', () => {
    expect(hint()).toBe('拖动太阳，回看这一天');
    const sun = screen.getByRole('slider', { name: '拖动太阳，回看这一天' });
    fireEvent.keyDown(sun, { key: 'ArrowLeft' });
    fireEvent.keyDown(sun, { key: 'Escape' });
    expect(hint()).toBeNull();
    cleanup();
    render(<App />);
    expect(hint()).toBeNull();
  });
});

describe('the assistant, on the first page', () => {
  const KEY = 'leanpulse-ai-vision-config-v1';
  const dish = () => new File(['x'], 'dish.jpg', { type: 'image/jpeg' });
  const files = () => ({ types: ['Files'], files: [dish()], items: [{ kind: 'file', type: 'image/jpeg', getAsFile: dish }] });
  const titled = (name: string) => screen.findByRole('heading', { name }, { timeout: 5000 });
  const picker = () => document.querySelector<HTMLInputElement>('[data-photos=album]')!;
  const pick = () => fireEvent.change(picker(), { target: { files: [dish()] } });
  const noodles = { name: '牛肉面', mealType: 'dinner', grams: 500, servingLabel: '1碗', calories: 540, protein: 25, carbs: 80, fat: 12 };
  const answers = (content: string, status = 200) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status })));
  const found = (foods: object[]) => `一碗牛肉面。\n\`\`\`leanpulse-actions\n${JSON.stringify({ foods })}\n\`\`\``;
  const asked = () => JSON.parse(String((vi.mocked(fetch).mock.calls.at(-1)![1] as RequestInit).body)).messages.at(-1).content;

  beforeEach(() => {
    localStorage.setItem(KEY, JSON.stringify({ providerId: 'custom', baseUrl: 'https://ai.test/v1', model: 'm', apiKey: 'sk-test' }));
    answers(found([noodles]));
  });
  afterEach(() => {
    localStorage.removeItem(KEY);
    vi.unstubAllGlobals();
    act(() => {
      useAsk.setState({ waiting: null, turn: null });
      useCoachChat.setState({ messages: [], sending: false });
    });
  });

  it('answers a question where it was asked', async () => {
    answers('先点一盘牛肉，再点两份蔬菜。');
    const line = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(line);
    fireEvent.change(line, { target: { value: '今晚火锅怎么点' } });
    await screen.findByRole('button', { name: /交给 AI 助手/ }, { timeout: 5000 });
    // A question is not a dish that is missing from the list
    expect(screen.queryByText('食物库里没有，填一次以后就认识了')).toBeNull();
    expect(screen.queryByRole('button', { name: '记下来' })).toBeNull();
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(await screen.findByText('先点一盘牛肉，再点两份蔬菜。')).toBeInTheDocument();
    expect(screen.getByText('今晚火锅怎么点')).toBeInTheDocument();
    expect(asked()).toBe('今晚火锅怎么点');
    expect(s().activeTab).toBe('dashboard');
    tap('接着聊');
    expect(s().activeTab).toBe('ai');
    expect(document.querySelector('.home')).toBeNull();
  });

  it('asks a question that names a food, and does not log the food', async () => {
    answers('不多。');
    const before = s().foodLogs.length;
    const line = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(line);
    fireEvent.change(line, { target: { value: '晚饭再来两个鸡蛋？' } });
    // What they come to is worth seeing all the same
    expect(await screen.findByRole('button', { name: '记下来' }, { timeout: 5000 })).toBeEnabled();
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(await screen.findByText('不多。')).toBeInTheDocument();
    expect(s().foodLogs).toHaveLength(before);
  });

  it('works out a dish that is not in the list, right in its row', async () => {
    answers(found([{ ...noodles, name: '咕噜咕噜饼', calories: 320, protein: 9 }]));
    const left = Number(figure());
    const line = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(line);
    fireEvent.change(line, { target: { value: '咕噜咕噜饼' } });
    fireEvent.click(await screen.findByRole('button', { name: '问 AI' }, { timeout: 5000 }));
    await waitFor(() => expect(screen.getByLabelText('咕噜咕噜饼 的热量')).toHaveValue(320));
    expect(screen.getByLabelText('咕噜咕噜饼 的蛋白质')).toHaveValue(9);
    expect(screen.getByText('AI 估的，不对就改')).toBeInTheDocument();
    expect(screen.queryByText('是不是')).toBeNull();
    await waitFor(() => expect(Number(figure())).toBe(left - 320));
    fireEvent.keyDown(line, { key: 'Enter' });
    expect(s().foodLogs[0]).toMatchObject({ name: '咕噜咕噜饼', calories: 320, protein: 9, carbs: 80, fat: 12 });
  });

  it('is shown a photo, and what it finds is checked and logged without leaving the page', async () => {
    const opened = vi.spyOn(picker(), 'click').mockImplementation(() => {});
    tap('拍照识别');
    expect(opened).toHaveBeenCalledTimes(1);
    const before = kcalToday();
    const left = Number(figure());
    let answer = () => {};
    const reply = await fetch('');
    vi.mocked(fetch).mockImplementation(() => new Promise((done) => { answer = () => done(reply); }));
    pick();
    expect(await titled('正在看这张照片')).toBeInTheDocument();
    expect(await screen.findByAltText('图1')).toBeInTheDocument();
    expect(Number(figure())).toBe(left);
    act(answer);
    expect(await titled('看出来 1 样')).toBeInTheDocument();
    await waitFor(() => expect(Number(figure())).toBe(left - 540));
    expect(document.querySelector('[data-label]')!.textContent).toBe('吃完还能吃');
    expect(kcalToday()).toBe(before);
    fireEvent.click(within(document.querySelector('.console')!).getByRole('button', { name: '记上' }));
    expect(kcalToday()).toBe(before + 540);
    expect(s()).toMatchObject({ activeTab: 'dashboard' });
    expect(document.querySelector('.home')).toHaveAttribute('data-mode', 'idle');
    noWindow();
    act(() => s().toast!.undo!());
    expect(kcalToday()).toBe(before);
  });

  it('takes photos dropped anywhere on the day, or pasted into the line with the words already there', async () => {
    const plate = document.querySelector('.home-first')!;
    fireEvent.dragEnter(plate, { dataTransfer: files() });
    expect(screen.getByText('放下来，我来认')).toBeInTheDocument();
    fireEvent.drop(plate, { dataTransfer: files() });
    expect(screen.queryByText('放下来，我来认')).toBeNull();
    expect(await titled('看出来 1 样')).toBeInTheDocument();
    tap('收起');
    const line = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(line);
    fireEvent.change(line, { target: { value: '只吃了一半' } });
    fireEvent.paste(line, { clipboardData: files() });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(asked().at(-1).text).toContain('只吃了一半');
  });

  it('promises nothing for a file that is not a photo, and keeps the browser from opening it', () => {
    const sheet = { types: ['Files'], files: [new File(['{}'], 'backup.json', { type: 'application/json' })], items: [{ kind: 'file', type: 'application/json' }] };
    fireEvent.dragEnter(document.body, { dataTransfer: sheet });
    expect(screen.queryByText('放下来，我来认')).toBeNull();
    expect(fireEvent.drop(document.body, { dataTransfer: sheet })).toBe(false);
    expect(useAsk.getState().waiting).toBeNull();
  });

  it('leaves copied cells alone, though they bring a picture of themselves along', () => {
    const cells = { ...files(), types: ['text/plain', 'text/html', 'Files'] };
    const line = screen.getByRole('textbox', { name: '用一句话记录' });
    fireEvent.focus(line);
    expect(fireEvent.paste(line, { clipboardData: cells })).toBe(true);
    expect(fireEvent.paste(document.body, { clipboardData: cells })).toBe(true);
    expect(useAsk.getState().waiting).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says what went wrong, and looks again', async () => {
    answers('', 500);
    pick();
    expect(await titled('这次没看成')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('500');
    expect(screen.getByRole('button', { name: '看看 AI 设置' })).toBeInTheDocument();
    answers(found([noodles, { ...noodles, name: '卤蛋', calories: 80 }]));
    tap('再看一次');
    expect(await titled('看出来 2 样')).toBeInTheDocument();
    expect(asked().filter((p: { type: string }) => p.type === 'image_url')).toHaveLength(1);
  });

  it('keeps what it found until one is back from another page', async () => {
    pick();
    act(() => s().setActiveTab('trends'));
    await waitFor(() => expect(useCoachChat.getState().messages).toHaveLength(2));
    act(() => s().setActiveTab('dashboard'));
    expect(await titled('看出来 1 样')).toBeInTheDocument();
  });

  it('takes a photo dropped on any other page, and shows it on the first', async () => {
    act(() => s().setActiveTab('trends'));
    await waitFor(() => expect(document.querySelector('.home')).toBeNull(), { timeout: 5000 });
    fireEvent.dragEnter(document.body, { dataTransfer: files() });
    expect(screen.getByText('放下来，我来认')).toBeInTheDocument();
    fireEvent.drop(document.body, { dataTransfer: files() });
    expect(await titled('看出来 1 样')).toBeInTheDocument();
    expect(s().activeTab).toBe('dashboard');
  });

  it('goes on with what had to wait for a key, as soon as there is one', async () => {
    localStorage.removeItem(KEY);
    pick();
    fireEvent.change(await screen.findByLabelText('API Key', {}, { timeout: 5000 }), { target: { value: 'sk-new' } });
    await screen.findByAltText('图1');
    expect(fetch).not.toHaveBeenCalled();
    tap('保存');
    expect(await titled('看出来 1 样')).toBeInTheDocument();
    expect(s().activeTab).toBe('dashboard');
  });

  it('asks for a key where one is entered, when there is none yet', async () => {
    localStorage.removeItem(KEY);
    tap('拍照识别');
    expect(await screen.findByText(/识图用的是你自己的 AI 账号/)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
