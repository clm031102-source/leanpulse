/** Where the key of the person's own AI account is kept. On its own, so a page can ask for it without loading the reader */
export const AI_CONFIG_STORAGE_KEY = 'leanpulse-ai-vision-config-v1';
export const AI_SESSION_KEY_STORAGE_KEY = 'leanpulse-ai-session-key-v1';

export function hasAiKey(): boolean {
  try {
    const kept = JSON.parse(window.localStorage.getItem(AI_CONFIG_STORAGE_KEY) ?? '{}') as { apiKey?: string; sessionOnly?: boolean };
    const now = window.sessionStorage.getItem(AI_SESSION_KEY_STORAGE_KEY) ?? '';
    return Boolean((kept.sessionOnly ? now : kept.apiKey || now).trim());
  } catch {
    return false;
  }
}
