import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import type { AppTab } from '@/types/health';
import { useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { arrived, back, forgetsDinner, gaining, holding, newcomer, tooLight, twoYears } from '@/lib/__tests__/fixtures/people';

vi.mock('@/components/shell/CloudSyncManager', () => ({ CloudSyncManager: () => null }));

const CJK = /[一-鿿]/;
/** The language switch and the app's own name stay as they are */
const OWN = /^(中文|轻律|轻律 LeanPulse)$/;
const SPOKEN = ['aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'title', 'alt'];

/** Every Chinese text a person could read or hear on the page */
function chinese(root: ParentNode = document.body): string[] {
  const found = new Set<string>();
  const check = (text: string | null) => {
    const t = (text ?? '').replace(/\s+/g, ' ').trim();
    if (CJK.test(t) && !OWN.test(t)) found.add(t);
  };
  const walk = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) check(walk.currentNode.textContent);
  for (const el of root.querySelectorAll('*')) for (const a of SPOKEN) check(el.getAttribute(a));
  return [...found];
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

/** Opens every sub-page behind the first row of tabs on the page and collects the Chinese on each */
async function sweep(): Promise<string[]> {
  await waitFor(() => expect(document.querySelector('main [aria-busy="true"]')).toBeNull(), { timeout: 5000 });
  const found = chinese();
  const tabs = () => [...(document.querySelector('main [role=group]')?.querySelectorAll('button') ?? [])];
  for (let i = 1; i < tabs().length; i++) {
    fireEvent.click(tabs()[i]);
    await settle();
    found.push(...chinese());
  }
  return [...new Set(found)];
}

const store = () => useHealthStore.getState();

describe('the whole app in English', () => {
  beforeAll(() => {
    Element.prototype.scrollTo ??= () => {};
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    useCoachChat.setState({ messages: [], sending: false });
    store().setLocale('en');
    store().loadDemoData();
    // A name is the person's own text
    store().updateProfile({ name: 'Sam' });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  afterAll(() => {
    store().setLocale('zh');
    store().resetToFreshProfile();
  });

  it.each<AppTab>(['dashboard', 'diary', 'ai', 'trends', 'habits', 'plan'])('shows no Chinese on %s with a full diary', async (tab) => {
    store().setActiveTab(tab);
    render(<App />);
    expect(await sweep()).toEqual([]);
  });

  it.each<AppTab>(['dashboard', 'diary', 'ai', 'trends', 'habits', 'plan'])('shows no Chinese on %s on the first day', async (tab) => {
    store().resetToFreshProfile({ name: 'Sam' });
    store().setOnboardingOpen(false);
    store().setActiveTab(tab);
    render(<App />);
    expect(await sweep()).toEqual([]);
  });

  // Their pages say things the sample journey never gets to see
  it.each([
    ['holding their weight', holding], ['gaining on purpose', gaining], ['forgetting dinner', forgetsDinner], ['back after a break', back], ['on their third day', newcomer],
    ['at their goal', arrived], ['light enough already', tooLight], ['two years in', twoYears],
  ] as const)('shows no Chinese to someone %s', async (_, who) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:20:00Z') });
    try {
      for (const tab of ['dashboard', 'trends', 'habits', 'plan'] as const) {
        cleanup();
        const state = who();
        act(() => useHealthStore.setState({ ...state, preferences: { ...state.preferences, locale: 'en' }, profile: { ...state.profile, name: 'Sam' }, selectedDate: '2026-12-24', activeTab: tab }));
        render(<App />);
        expect(await sweep(), tab).toEqual([]);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['after midnight', '2026-12-23T16:30:00Z', '2026-12-24'],
    ['at noon with nothing logged', '2026-12-24T04:00:00Z', '2026-12-24'],
    ['at ten in the evening with nothing logged', '2026-12-24T14:00:00Z', '2026-12-24'],
    ['on the day before', '2026-12-24T09:20:00Z', '2026-12-23'],
    ['on a day still ahead', '2026-12-24T09:20:00Z', '2026-12-25'],
  ])('shows no Chinese %s', async (_, now, selectedDate) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    try {
      const state = holding();
      act(() => useHealthStore.setState({
        ...state, preferences: { ...state.preferences, locale: 'en' }, profile: { ...state.profile, name: 'Sam' }, selectedDate, activeTab: 'dashboard',
        foodLogs: state.foodLogs.filter((f) => f.date < '2026-12-24'), waterLogs: state.waterLogs.filter((w) => w.date < '2026-12-24'),
      }));
      render(<App />);
      expect(await sweep()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each<[string, () => void]>([
    ['the log sheet', () => store().openQuickLog({ text: '2 eggs, 30 min run, bench press 60kg 5x8, blorp' })],
    ['the food list', () => store().setQuickFoodMeal('lunch')],
    ['the weigh-in', () => store().setQuickWeighOpen(true)],
    ['the phone guide', () => store().setIphoneGuideOpen(true)],
    ['what is new', () => store().setNewsOpen(true)],
    ['the command list', () => store().setCommandPaletteOpen(true)],
    ['the food editor', () => store().setEditing({ kind: 'food', id: store().foodLogs.at(-1)!.id })],
    ['the workout editor', () => store().setEditing({ kind: 'exercise', id: store().exerciseLogs.at(-1)!.id })],
  ])('shows no Chinese in %s', async (_, open) => {
    // The first page logs and weighs in place, every other page in a window
    store().setActiveTab('diary');
    render(<App />);
    act(open);
    const dialog = await waitFor(() => {
      const el = document.querySelector('[role=dialog]');
      expect(el).not.toBeNull();
      return el!;
    }, { timeout: 5000 });
    await settle();
    const found = chinese(dialog);
    for (const group of dialog.querySelectorAll('[role=group], [role=tablist]')) {
      for (const button of [...group.querySelectorAll('button')].slice(1)) {
        if (!button.isConnected) continue;
        fireEvent.click(button);
        await settle();
        found.push(...chinese(document.querySelector('[role=dialog]') ?? document.body));
      }
    }
    expect([...new Set(found)]).toEqual([]);
  });

  it.each<[string, () => void]>([
    ['a sentence', () => store().openQuickLog({ text: '2 eggs, 30 min run, bench press 60kg 5x8, blorp' })],
    ['a question', () => store().openQuickLog({ text: 'what should I eat tonight?' })],
    ['an empty box', () => store().openQuickLog()],
    ['the weigh-in', () => store().setQuickWeighOpen(true)],
    ['the steps', () => fireEvent.click(screen.getByRole('button', { name: /steps.* Goal/ }))],
    ['the sleep', () => fireEvent.click(screen.getByRole('button', { name: /hours slept/ }))],
    ['a meal', () => fireEvent.click(screen.getAllByRole('button', { name: /Arrow keys change the time/ })[0])],
    ['the next small thing', () => { const more = screen.queryByRole('button', { name: /^\d more$/ }); if (more) fireEvent.click(more); }],
  ])('shows no Chinese on the first page with %s', async (_, open) => {
    store().setActiveTab('dashboard');
    render(<App />);
    act(open);
    await settle();
    await settle();
    expect(chinese()).toEqual([]);
  });

  it.each([['losing', '110'], ['staying', '150'], ['gaining', '165'], ['too young to be asked', '']])('shows no Chinese in the first minute of someone %s', async (_, goal) => {
    const unit = store().preferences.weightUnit;
    store().loadDemoData();
    store().setLocale('en');
    store().setWeightUnit('lbs');
    render(<App />);
    act(() => store().setOnboardingOpen(true));
    const found: string[] = [];
    const sweepStep = async () => { await settle(); found.push(...chinese()); };
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('button', { name: 'Next' }, { timeout: 8000 });
    if (!goal) fireEvent.change(screen.getByRole('textbox', { name: 'Age' }), { target: { value: '15' } });
    await sweepStep();
    next();
    fireEvent.change(screen.getByRole('textbox', { name: /^Weight/ }), { target: { value: '150' } });
    await sweepStep();
    next();
    if (goal) {
      fireEvent.change(screen.getByRole('textbox', { name: /^Goal/ }), { target: { value: goal } });
      await sweepStep();
      next();
    }
    await sweepStep();
    fireEvent.click(screen.getByRole('button', { name: /Lightly Active/ }));
    await screen.findByRole('button', { name: 'Start' });
    await sweepStep();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await sweepStep();
    expect(found).toEqual([]);
    cleanup();
    store().setWeightUnit(unit ?? 'kg');
  });

  it.each<[AppTab, string[]]>([
    ['dashboard', ['Where .* kcal comes from']],
    ['diary', ['^My foods$', '^Shopping list']],
    ['diary', ['^My foods$', '^Eating out']],
    ['ai', ['See a demo, no key needed']],
    ['ai', ['^Add API key$']],
    ['trends', ['^30-day report$']],
    ['habits', ['Add or remove habits']],
    ['habits', ['[Pp]oster']],
    ['plan', ['[Ss]ync']],
  ])('shows no Chinese on %s after pressing %j', async (tab, buttons) => {
    store().setActiveTab(tab);
    const { findAllByRole } = render(<App />);
    for (const name of buttons) {
      fireEvent.click((await findAllByRole('button', { name: new RegExp(name) }))[0]);
      await settle();
    }
    if (buttons[0].includes('report')) await waitFor(() => expect(document.body.textContent).toContain('Resting burn'));
    expect(chinese()).toEqual([]);
  });
});
