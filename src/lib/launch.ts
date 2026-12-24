import type { AppTab } from '@/types/health';

export type Launch = { kind: 'log'; text: string } | { kind: 'weigh' } | { kind: 'tab'; tab: AppTab };

const TABS: AppTab[] = ['dashboard', 'diary', 'ai', 'trends', 'habits', 'plan'];

/**
 * What a home-screen shortcut, a share or a link asks for. A link can fill in the sentence
 * but never saves it: that takes a tap.
 */
export function readLaunch(search: string): Launch | null {
  const q = new URLSearchParams(search);
  if (q.has('log')) return { kind: 'log', text: (q.get('log') ?? '').slice(0, 500) };
  if (q.has('weigh')) return { kind: 'weigh' };
  const tab = q.get('tab') as AppTab | null;
  return tab && TABS.includes(tab) ? { kind: 'tab', tab } : null;
}
