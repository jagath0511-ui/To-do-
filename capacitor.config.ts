// Capacitor configuration for optional App Store (iOS) & Google Play (Android) native packaging.
// Usage: npx cap init && npx cap add ios && npx cap add android && npm run build && npx cap sync
const config = {
  appId: 'app.myday.planner',
  appName: 'My Day',
  webDir: 'dist',
  bundledWebRuntime: false,
  ios: {
    contentInset: 'always',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_launcher',
      iconColor: '#2563EB',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
