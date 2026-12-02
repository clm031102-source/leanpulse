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
  };
}
