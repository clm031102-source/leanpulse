import { takePhotos } from '@/store/usePhotos';

/** The boxes that open the album and the camera, once for all pages */
export function PhotoPicker() {
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    takePhotos(e.target.files ?? []);
    e.target.value = '';
  };
  return (
    <>
      <input type="file" accept="image/*" multiple hidden data-photos="album" onChange={take} />
      <input type="file" accept="image/*" capture="environment" hidden data-photos="camera" onChange={take} />
    </>
  );
}
