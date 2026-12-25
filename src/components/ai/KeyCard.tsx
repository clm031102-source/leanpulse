import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { testAiConnection } from '@/lib/aiCoachChat';
import { AI_PROVIDER_PRESETS, clearStoredApiKey, maskApiKey, saveAiConfig, type AiVisionConfig } from '@/lib/aiScreenshotImport';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Card } from '@/components/ui/Primitives';

const FIELD = 'w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm';

/** The person's own AI account: who, and the key. Everything else has a good value already and stays folded away */
export function KeyCard({ config, setConfig, onDone }: {
  config: AiVisionConfig;
  setConfig: React.Dispatch<React.SetStateAction<AiVisionConfig>>;
  onDone: () => void;
}) {
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  const [trying, setTrying] = useState(false);
  const [wrong, setWrong] = useState<{ message: string; models?: string[] } | null>(null);
  const [more, setMore] = useState(false);
  const preset = AI_PROVIDER_PRESETS.find((p) => p.id === config.providerId) ?? AI_PROVIDER_PRESETS[0];
  const open = more || preset.id === 'custom' || Boolean(wrong?.models?.length);
  const change = (patch: Partial<AiVisionConfig>) => setConfig((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    saveAiConfig(config);
    setWrong(null);
    setTrying(true);
    const res = await testAiConnection(config);
    setTrying(false);
    if (!res.ok) return setWrong(res);
    showToast(tr(locale, '连上了，可以拍照和提问了', 'Connected. Photos and questions work now'));
    onDone();
  };

  return (
    <Card className="row-in mb-4 max-h-[72%] shrink-0 overflow-y-auto">
      <form
        className="space-y-3.5 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="max-w-[62ch] leading-relaxed text-ink-2">
          {tr(
            locale,
            '识图用的是你自己的 AI 账号。选一家，把它给你的 Key 粘进来就能用，费用由那家按用量收。',
            'Photos are read with your own AI account. Pick a provider and paste its key; it bills you by use.',
          )}{' '}
          {preset.docUrl && (
            <a href={preset.docUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-water-t hover:underline">
              {tr(locale, '去拿 Key', 'Get a key')} <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </p>

        <div className="flex flex-wrap gap-1.5">
          {AI_PROVIDER_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === preset.id}
              onClick={() => {
                setWrong(null);
                change({ providerId: p.id, baseUrl: p.baseUrl, model: p.model });
              }}
              className={cn(
                'press cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium',
                p.id === preset.id ? 'border-yolk bg-yolk/18 text-yolk-t' : 'border-line bg-panel text-ink-2',
              )}
            >
              {tr(locale, p.nameZh, p.nameEn)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="password"
            autoComplete="off"
            aria-label="API Key"
            value={config.apiKey}
            onChange={(e) => change({ apiKey: e.target.value })}
            placeholder={tr(locale, '把 Key 粘在这里', 'Paste the key here')}
            className={cn(FIELD, 'min-w-0 flex-1')}
          />
          <Button type="submit" className="shrink-0" disabled={trying || !config.apiKey.trim()}>
            {trying ? <span className="thinking is-small" role="status" aria-label={tr(locale, '正在连', 'Connecting')}><i /><i /><i /></span> : tr(locale, '保存', 'Save')}
          </Button>
        </div>

        {wrong && (
          <div role="alert" className="row-in space-y-2 rounded-xl border border-chili/30 bg-chili/13 px-3 py-2 text-xs leading-relaxed text-chili-t">
            <p>{tr(locale, '存下了，但没连上。', 'Saved, but it did not connect. ')}{wrong.message}</p>
            {wrong.models && wrong.models.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-ink-3">{tr(locale, '你的账号能用这些，点一下切换：', 'Your account can use these. Tap to switch:')}</span>
                {wrong.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => change({ model: m })}
                    className={cn('cursor-pointer rounded-md border px-2 py-0.5', config.model === m ? 'border-yolk bg-yolk font-bold text-on-yolk' : 'border-line bg-panel text-ink')}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <details open={open} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary className="w-fit cursor-pointer text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">{tr(locale, '更多设置', 'More settings')}</summary>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <label className="text-xs text-ink-2">
              <span className="mb-1 block">{tr(locale, '模型', 'Model')}</span>
              <input value={config.model} onChange={(e) => change({ model: e.target.value })} className={cn(FIELD, 'text-ink')} />
            </label>
            <label className="text-xs text-ink-2">
              <span className="mb-1 block">{tr(locale, '接口地址', 'Endpoint')}</span>
              <input value={config.baseUrl} onChange={(e) => change({ baseUrl: e.target.value })} className={cn(FIELD, 'text-ink')} />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={Boolean(config.sessionOnly)}
                onChange={(e) => {
                  const next = { ...config, sessionOnly: e.target.checked };
                  setConfig(next);
                  saveAiConfig(next);
                  showToast(
                    e.target.checked
                      ? tr(locale, '关掉应用后 Key 会被清除', 'The key is forgotten when the app closes')
                      : tr(locale, 'Key 会存在这台设备上，不会上传', 'The key stays on this device and is never uploaded'),
                  );
                }}
              />
              <span>
                {tr(locale, '关掉就忘记 Key', 'Forget the key on close')}
                <span className="ml-1.5 text-ink-3">{tr(locale, '在别人的电脑上用时勾选', 'for a computer that is not yours')}</span>
              </span>
            </label>
            {config.apiKey.trim() && (
              <span className="flex items-center gap-2 text-xs text-ink-3">
                {maskApiKey(config.apiKey)}
                <button
                  type="button"
                  onClick={() => {
                    clearStoredApiKey();
                    change({ apiKey: '' });
                    setWrong(null);
                    showToast(tr(locale, 'Key 已从这台设备删除', 'Key removed from this device'));
                  }}
                  className="cursor-pointer rounded-md border border-chili/30 bg-chili/13 px-2 py-0.5 font-medium text-chili-t transition hover:bg-chili/23"
                >
                  {tr(locale, '删除 Key', 'Remove key')}
                </button>
              </span>
            )}
          </div>
        </details>

        <p className="text-xs leading-relaxed text-ink-3">
          {tr(locale, 'Key 只存在这台设备，直接发给你选的那家，备份和同步都不会带上它。', 'The key stays here and goes straight to the provider you chose. Backups and sync leave it out.')}
        </p>
      </form>
    </Card>
  );
}
