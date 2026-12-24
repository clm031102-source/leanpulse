/** The Android and iPhone apps, as against a browser or a home-screen page */
export const inPhoneApp = () => window.Capacitor?.isNativePlatform?.() === true;

/** What became of the file. The person has it only after `saved` or `shared`. */
export type SaveOutcome = 'saved' | 'shared' | 'cancelled' | 'failed';

async function base64(blob: Blob): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(',') + 1);
}

/** Inside the phone apps a download link does nothing, so the file goes through the system share sheet */
async function saveInPhoneApp(content: string | Blob, name: string): Promise<SaveOutcome> {
  const { Filesystem, Share } = window.Capacitor?.Plugins ?? {};
  if (!Filesystem || !Share) return 'failed';
  try {
    const { uri } = await Filesystem.writeFile(
      typeof content === 'string'
        ? { path: name, data: content, directory: 'CACHE', encoding: 'utf8' }
        : { path: name, data: await base64(content), directory: 'CACHE' },
    );
    await Share.share({ files: [uri], title: name, dialogTitle: name });
    return 'shared';
  } catch (err) {
    return /cancel/i.test(String((err as Error)?.message ?? err)) ? 'cancelled' : 'failed';
  }
}

export async function saveFile(content: string | Blob, name: string, mime: string): Promise<SaveOutcome> {
  if (inPhoneApp()) return saveInPhoneApp(content, name);

  const blob = typeof content === 'string' ? new Blob([content], { type: mime }) : content;
  // An iPhone home-screen app opens a download in a page with no way back
  if ((navigator as { standalone?: boolean }).standalone) {
    const files = [new File([blob], name, { type: mime })];
    if (navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files });
        return 'shared';
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return 'cancelled';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Some browsers read the file after the click returns
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
