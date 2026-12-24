/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface Window {
  __LEANPULSE_DESKTOP__?: {
    platform: 'windows-exe';
    version: string;
    openExternal?: (url: string) => void;
  };
  Capacitor?: {
    getPlatform?: () => string;
    isNativePlatform?: () => boolean;
    /** Put there by the native side for every plugin named in capacitor.config.ts */
    Plugins?: {
      Filesystem?: {
        writeFile: (o: { path: string; data: string; directory: 'CACHE'; encoding?: 'utf8' }) => Promise<{ uri: string }>;
      };
      Share?: { share: (o: { files: string[]; title?: string; dialogTitle?: string }) => Promise<unknown> };
    };
  };
}
