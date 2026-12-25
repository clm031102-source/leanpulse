import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { usePhotoDrop } from '@/lib/usePhotoDrop';
import { takePhotos } from '@/store/useAsk';
import { useHealthStore } from '@/store/useHealthStore';

/** Every way a photo gets into the app, once for all pages: the album, the camera, a drop and a paste */
export function PhotoPicker() {
  const locale = useLocale();
  // The assistant takes them into the talk itself
  const dropping = usePhotoDrop(useHealthStore((s) => s.activeTab === 'ai' || s.onboardingOpen));
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    takePhotos(e.target.files ?? []);
    e.target.value = '';
  };
  return (
    <>
      <input type="file" accept="image/*" multiple hidden data-photos="album" onChange={take} />
      <input type="file" accept="image/*" capture="environment" hidden data-photos="camera" onChange={take} />
      {dropping && (
        <div className="drop-veil"><h2 className="font-display">{tr(locale, '放下来，我来认', 'Drop it, I will look')}</h2></div>
      )}
    </>
  );
}
