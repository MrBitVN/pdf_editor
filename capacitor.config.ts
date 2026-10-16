import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sparktech.pdfeditor',
  appName: 'PDF Reader & Easy Editor',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    Share: {},
    Filesystem: {},
  },
};

export default config;
