import { create } from 'zustand';
import { hasAiKey } from '@/lib/aiKey';
import { useHealthStore } from './useHealthStore';

/** What is put to the assistant from anywhere in the app: photos of plates, packets, scales and watches, or a question */
interface Asking {
  /** Android offers either the camera or the album, so which one is asked first */
  choosing: boolean;
  /** Not sent yet. Answered on the first page, or kept in the assistant until there is a key */
  waiting: { files: File[]; text: string; at: 'home' | 'ai' } | null;
  /** The message it became, for as long as the first page shows what came of it */
  turn: { id: string; count: number; error?: string } | null;
}

const NOTHING: Asking = { choosing: false, waiting: null, turn: null };
export const useAsk = create<Asking>(() => NOTHING);
export const putAway = () => useAsk.setState(NOTHING);

const goTo = (tab: 'dashboard' | 'ai') => {
  const s = useHealthStore.getState();
  s.closeQuickLog();
  s.setQuickWeighOpen(false);
  s.setActiveTab(tab);
};

function put(files: File[], text: string) {
  const at = hasAiKey() ? 'home' : 'ai';
  useAsk.setState({ ...NOTHING, waiting: { files, text: text.trim(), at } });
  goTo(at === 'home' ? 'dashboard' : 'ai');
}

export const ask = (question: string) => put([], question);

/** Says whether there were any among the files */
export function takePhotos(files: ArrayLike<File>, text = ''): boolean {
  const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
  if (images.length === 0) return false;
  put(images, text);
  return true;
}

/** Cells and paragraphs copied from an office program bring a picture of themselves along; what is meant is the text */
export const pastedPhotos = (data: DataTransfer | null): ArrayLike<File> =>
  data && !Array.from(data.types).includes('text/plain') ? data.files : [];

export const pickPhotos = (from: 'album' | 'camera') => document.querySelector<HTMLInputElement>(`[data-photos=${from}]`)?.click();

/** Where the key is entered, opened at it */
export function openAiSettings() {
  useAsk.setState({ ...NOTHING, waiting: { files: [], text: '', at: 'ai' } });
  goTo('ai');
}

/** From any page: the picker of the device, or the settings when a key has to be entered first */
export function askForPhotos() {
  if (!hasAiKey()) return openAiSettings();
  if (!/android/i.test(navigator.userAgent)) return pickPhotos('album');
  goTo('dashboard');
  useAsk.setState({ ...NOTHING, choosing: true });
}
