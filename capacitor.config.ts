const config = {
  appId: 'io.github.clm031102.leanpulse',
  appName: 'LeanPulse 轻律',
  webDir: 'dist',
  // Installed next to Capacitor by the build workflows. The app hands files to the share sheet with them.
  includePlugins: ['@capacitor/filesystem', '@capacitor/share'],
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#1f1120',
    preferredContentMode: 'mobile',
  },
};

export default config;
