import { toLocalIsoDate } from '@/lib/date';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { WeighForm } from '@/components/log/WeighForm';
import { Modal } from '@/components/ui/Primitives';

export function QuickWeighModal() {
  const locale = useLocale();
  const setOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const date = useHealthStore((s) => s.selectedDate);
  return (
    <Modal open onClose={() => setOpen(false)} title={tr(locale, '记体重', 'Weigh-in')} subtitle={formatDisplayDateLocalized(date, toLocalIsoDate(), locale)} maxWidth="max-w-md">
      <WeighForm focus onSaved={() => setOpen(false)} />
    </Modal>
  );
}
