import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { testAiConnection } from '@/lib/aiCoachChat';
import { AI_PROVIDER_PRESETS, clearStoredApiKey, maskApiKey, saveAiConfig, type AiVisionConfig } from '@/lib/aiScreenshotImport';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui';

/** Which AI account reads the photos. The key stays on this device. */
export function KeySettings({
  config, onChange, onSaved,
}: {
  config: AiVisionConfig;
  onChange: (next: AiVisionConfig) => void;
  onSaved: () => void;
}) {
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; models?: string[] } | null>(null);
  const preset = AI_PROVIDER_PRESETS.find((p) => p.id === config.providerId) ?? AI_PROVIDER_PRESETS[0];
  const field = 'lp-field mt-1 h-11 w-full rounded-xl px-3 text-base';

  const test = async () => {
    saveAiConfig(config);
    setTesting(true);
    setResult(null);
    setResult(await testAiConnection(config, locale));
    setTesting(false);
  };

  return (
    <div className="rounded-3xl bg-panel p-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <p className="max-w-[60ch] leading-relaxed text-ink-2">
          {tr(
            locale,
            '识图用的是你自己的 AI 账号。选一家，把它给你的 Key 粘进来就能用，费用由那家按用量收。',
            'Photos are read by your own AI account. Pick a provider and paste the key it gives you. They bill you by usage.',
          )}
        </p>
        {preset.docUrl && (
          <a href={preset.docUrl} target="_blank" rel="noreferrer noopener" className="inline-flex shrink-0 items-center gap-1 text-water-t hover:underline">
            {tr(locale, '去拿 Key', 'Get a key')} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label={tr(locale, 'AI 服务商', 'AI provider')}>
        {AI_PROVIDER_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={config.providerId === p.id}
            onClick={() => onChange({ ...config, providerId: p.id, baseUrl: p.baseUrl, model: p.model })}
            className={cn('lp-press cursor-pointer rounded-full px-3.5 py-1.5 text-xs', config.providerId === p.id ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink-2 hover:text-ink')}
          >
            {p.nameZh}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block text-xs text-ink-2">
          API Key
          <input type="password" autoComplete="off" value={config.apiKey} onChange={(e) => onChange({ ...config, apiKey: e.target.value })} placeholder={preset.keyPlaceholder} className={field} />
        </label>
        <label className="block text-xs text-ink-2">
          {tr(locale, '模型', 'Model')}
          <input value={config.model} onChange={(e) => onChange({ ...config, model: e.target.value })} className={field} />
        </label>
        <label className="block text-xs text-ink-2">
          {tr(locale, '接口地址', 'Endpoint')}
          <input value={config.baseUrl} onChange={(e) => onChange({ ...config, baseUrl: e.target.value })} inputMode="url" className={field} />
        </label>
      </div>
      {/^http:\/\/(?!localhost|127\.)/i.test(config.baseUrl.trim()) && (
        <p className="mt-2 text-xs text-brine-t">{tr(locale, '这个地址不是 https，Key 会明文发出去。', 'This endpoint is not https, so the key would be sent unencrypted.')}</p>
      )}

      {result && (
        <div className={cn('mt-3 rounded-2xl px-4 py-3 text-xs leading-relaxed', result.ok ? 'bg-leaf/16 text-leaf-t' : 'bg-chili/12 text-chili-t')} role="status">
          {result.message}
          {result.models && result.models.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-ink-2">{tr(locale, '你的账号能用这些，点一下切换：', 'Your account can use these. Tap to switch:')}</span>
              {result.models.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={config.model === m}
                  onClick={() => onChange({ ...config, model: m })}
                  className={cn('cursor-pointer rounded-md px-2 py-0.5', config.model === m ? 'bg-ink font-semibold text-canvas' : 'bg-ink/8 text-ink')}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-ink">
        <input
          type="checkbox"
          checked={Boolean(config.sessionOnly)}
          onChange={(e) => {
            const next = { ...config, sessionOnly: e.target.checked };
            onChange(next);
            saveAiConfig(next);
            showToast(e.target.checked ? tr(locale, '关掉应用后 Key 会被清除', 'The key will be cleared when you close the app') : tr(locale, 'Key 会存在这台设备上，不会上传', 'The key stays on this device and is never uploaded'));
          }}
        />
        <span>
          {tr(locale, '关掉就忘记 Key', 'Forget the key on close')}
          <span className="ml-1.5 text-xs text-ink-3">{tr(locale, '在别人的电脑上用时勾选', 'Use this on a shared computer')}</span>
        </span>
      </label>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <span className="max-w-[46ch] text-xs leading-relaxed text-ink-3">
          {config.apiKey.trim() ? tr(locale, `现在用的是 ${maskApiKey(config.apiKey)}。`, `Using ${maskApiKey(config.apiKey)}. `) : ''}
          {tr(locale, 'Key 只存在这台设备，直接发给你选的那家，备份和同步都不会带上它。', 'The key lives on this device and goes straight to your provider. Backups and sync never include it.')}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {config.apiKey.trim() && (
            <Button
              size="sm"
              variant="ghost"
              className="text-chili-t hover:text-chili-t"
              onClick={() => {
                clearStoredApiKey();
                onChange({ ...config, apiKey: '' });
                setResult(null);
                showToast(tr(locale, 'Key 已从这台设备删除', 'Key removed from this device'));
              }}
            >
              {tr(locale, '删除 Key', 'Remove key')}
            </Button>
          )}
          <Button size="sm" variant="subtle" onClick={() => void test()} disabled={testing}>
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {tr(locale, '测试一下', 'Test')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              saveAiConfig(config);
              onSaved();
              showToast(tr(locale, '已保存，Key 只存在这台设备', 'Saved. The key stays on this device'));
            }}
          >
            {tr(locale, '保存', 'Save')}
          </Button>
        </div>
      </div>
    </div>
  );
}
