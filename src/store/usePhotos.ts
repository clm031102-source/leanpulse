import { create } from 'zustand';
import { hasAiKey } from '@/lib/aiKey';
import { useHealthStore } from './useHealthStore';

/** Photos of plates, packets, scales and watches, from wherever they are picked to where they are read */
interface Photos {
  /** Android offers either the camera or the album, so which one is asked first */
  choosing: boolean;
  /** Picked and not looked at yet: read on the first page, or kept in the assistant until there is a key */
  waiting: { files: File[]; text: string; at: 'home' | 'ai' } | null;
  /** The message they went with, for as long as the first page shows what came of it */
  turn: { id: string; count: number; error?: string } | null;
}

const NOTHING: Photos = { choosing: false, waiting: null, turn: null };
export const usePhotos = create<Photos>(() => NOTHING);
export const putPhotosAway = () => usePhotos.setState(NOTHING);

const goTo = (tab: 'dashboard' | 'ai') => {
  const s = useHealthStore.getState();
  s.closeQuickLog();
  s.setQuickWeighOpen(false);
  s.setActiveTab(tab);
};

export function takePhotos(files: ArrayLike<File>, text = ''): boolean {
  const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
  if (images.length === 0) return false;
  const at = hasAiKey() ? 'home' : 'ai';
  usePhotos.setState({ ...NOTHING, waiting: { files: images, text: text.trim(), at } });
  goTo(at === 'home' ? 'dashboard' : 'ai');
  return true;
}

export const pickPhotos = (from: 'album' | 'camera') => document.querySelector<HTMLInputElement>(`[data-photos=${from}]`)?.click();

/** From any page: the picker of the device, or the assistant when a key has to be entered first */
export function askForPhotos() {
  if (!hasAiKey()) return goTo('ai');
  if (!/android/i.test(navigator.userAgent)) return pickPhotos('album');
  goTo('dashboard');
  usePhotos.setState({ ...NOTHING, choosing: true });
}
