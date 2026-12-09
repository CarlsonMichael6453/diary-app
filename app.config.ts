import type { ExpoConfig } from 'expo/config';

type ExpoJson = { expo: ExpoConfig };

const app = require('./app.json') as ExpoJson;

const appId = app.expo.ios?.bundleIdentifier ?? 'com.diaryapp.michael';
/** Shared by the app and its widgets (plugins/withDiaryWidgets.js). */
const appGroup = `group.${appId}`;
const groups = { 'com.apple.security.application-groups': [appGroup] };

const config: ExpoConfig = {
  ...app.expo,
  name: 'Diary App',
  slug: 'diary-app',
  scheme: 'diaryapp',
  ios: {
    ...app.expo.ios,
    entitlements: { ...app.expo.ios?.entitlements, ...groups },
    privacyManifests: {
      ...app.expo.ios?.privacyManifests,
      NSPrivacyAccessedAPITypes: [
        ...(app.expo.ios?.privacyManifests?.NSPrivacyAccessedAPITypes ?? []),
        {
          // The app and its widgets share a snapshot through the App Group's UserDefaults.
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1', '1C8F.1'],
        },
      ],
    },
  },
  web: {
    ...app.expo.web,
    output: 'single',
  },
  plugins: [...(app.expo.plugins ?? []), 'expo-sharing', './plugins/withDiaryWidgets'],
  experiments: {
    ...app.expo.experiments,
    typedRoutes: true,
    ...(process.env.GITHUB_PAGES === '1' ? { baseUrl: '/diary-app' } : {}),
  },
  extra: {
    ...app.expo.extra,
    eas: {
      ...app.expo.extra?.eas,
      // Tells EAS to sign the widget extension too, with the same App Group.
      build: {
        experimental: {
          ios: {
            appExtensions: [{ targetName: 'DiaryWidgets', bundleIdentifier: `${appId}.widgets`, entitlements: groups }],
          },
        },
      },
    },
  },
};

export default config;
