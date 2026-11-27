import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sparktech.pdfeditor',
  appName: 'PDF Reader & Easy Editor',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#0b0f19',
    scrollEnabled: false,
  },
  android: {
    backgroundColor: '#0b0f19',
  },
  plugins: {
    Share: {},
    Filesystem: {},
  },
};

export default config;
