/**
 * Messages made outside React (sync, storage, AI errors) in the language the app is set to.
 * Components use `tr(locale, …)` instead, so they redraw when the language changes.
 */
let english = false;

export function setSayLocale(locale: 'zh' | 'en' | string | undefined): void {
  english = locale === 'en';
}

export function say(zh: string, en: string): string {
  return english ? en : zh;
}
