/**
 * Adds the iPhone widgets (a WidgetKit extension) to the native project.
 *
 * The Swift sources, the pal pictures and the privacy manifest live in targets/widgets.
 * On prebuild this copies them into ios/DiaryWidgets, writes the extension's Info.plist
 * and entitlements, adds the extension target to the Xcode project, and gives the app and
 * the extension one App Group so they can share the widget snapshot.
 *
 * The widgets need a development or EAS build. They don't run in Expo Go or on the web.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withEntitlementsPlist, withInfoPlist, withXcodeProject } = require('expo/config-plugins');

const TARGET = 'DiaryWidgets';
const SOURCE_DIR = path.join(__dirname, '..', 'targets', 'widgets');
const RESOURCES = ['WidgetAssets.xcassets', 'PrivacyInfo.xcprivacy'];
const DEPLOYMENT_TARGET = '17.0';

function widgetIds(config) {
  const appId = config.ios && config.ios.bundleIdentifier;
  if (!appId) throw new Error('withDiaryWidgets: set ios.bundleIdentifier in app.json');
  return { appId, bundleId: `${appId}.widgets`, group: `group.${appId}` };
}

function swiftFiles() {
  return fs
    .readdirSync(SOURCE_DIR)
    .filter((file) => file.endsWith('.swift'))
    .sort();
}

function infoPlist(name, group) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDevelopmentRegion</key>
	<string>en</string>
	<key>CFBundleDisplayName</key>
	<string>${name}</string>
	<key>CFBundleExecutable</key>
	<string>$(EXECUTABLE_NAME)</string>
	<key>CFBundleIdentifier</key>
	<string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
	<key>CFBundleInfoDictionaryVersion</key>
	<string>6.0</string>
	<key>CFBundleName</key>
	<string>$(PRODUCT_NAME)</string>
	<key>CFBundlePackageType</key>
	<string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
	<key>CFBundleShortVersionString</key>
	<string>$(MARKETING_VERSION)</string>
	<key>CFBundleVersion</key>
	<string>$(CURRENT_PROJECT_VERSION)</string>
	<key>DiaryAppGroup</key>
	<string>${group}</string>
	<key>NSExtension</key>
	<dict>
		<key>NSExtensionPointIdentifier</key>
		<string>com.apple.widgetkit-extension</string>
	</dict>
</dict>
</plist>
`;
}

function entitlements(group) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.security.application-groups</key>
	<array>
		<string>${group}</string>
	</array>
</dict>
</plist>
`;
}

function quoted(value) {
  return `"${String(value).replace(/^"|"$/g, '')}"`;
}

/** The app target's Release build settings, so the extension can match its version and team. */
function appBuildSettings(project) {
  const { firstTarget } = project.getFirstTarget();
  const lists = project.pbxXCConfigurationList();
  const configurations = project.pbxXCBuildConfigurationSection();
  const list = lists[firstTarget.buildConfigurationList];
  const release = (list ? list.buildConfigurations : [])
    .map((ref) => configurations[ref.value])
    .find((item) => item && item.name === 'Release');
  return (release && release.buildSettings) || {};
}

function addWidgetTarget(project, { bundleId, version, buildNumber }) {
  if (project.pbxTargetByName(TARGET)) return;

  // The xcode library only links the extension to the app when these sections exist.
  const objects = project.hash.project.objects;
  objects.PBXTargetDependency = objects.PBXTargetDependency || {};
  objects.PBXContainerItemProxy = objects.PBXContainerItemProxy || {};

  const sources = swiftFiles();
  const group = project.addPbxGroup([...sources, ...RESOURCES, 'Info.plist', `${TARGET}.entitlements`], TARGET, TARGET);
  project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);

  const appSettings = appBuildSettings(project);
  const target = project.addTarget(TARGET, 'app_extension', TARGET, bundleId);
  project.addBuildPhase(sources, 'PBXSourcesBuildPhase', 'Sources', target.uuid);
  project.addBuildPhase(RESOURCES, 'PBXResourcesBuildPhase', 'Resources', target.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);

  const configurations = project.pbxXCBuildConfigurationSection();
  const list = project.pbxXCConfigurationList()[target.pbxNativeTarget.buildConfigurationList];
  for (const ref of list.buildConfigurations) {
    const settings = configurations[ref.value].buildSettings;
    Object.assign(settings, {
      CODE_SIGN_ENTITLEMENTS: quoted(`${TARGET}/${TARGET}.entitlements`),
      CURRENT_PROJECT_VERSION: appSettings.CURRENT_PROJECT_VERSION || quoted(buildNumber),
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: quoted(`${TARGET}/Info.plist`),
      IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
      MARKETING_VERSION: appSettings.MARKETING_VERSION || quoted(version),
      PRODUCT_BUNDLE_IDENTIFIER: quoted(bundleId),
      PRODUCT_NAME: quoted('$(TARGET_NAME)'),
      SKIP_INSTALL: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: quoted('1'),
    });
    if (appSettings.DEVELOPMENT_TEAM) settings.DEVELOPMENT_TEAM = appSettings.DEVELOPMENT_TEAM;
  }
}

module.exports = function withDiaryWidgets(config) {
  const { bundleId, group } = widgetIds(config);
  config.extra = { ...(config.extra || {}), diaryWidgets: { target: TARGET, bundleIdentifier: bundleId, appGroup: group } };

  config = withEntitlementsPlist(config, (mod) => {
    const key = 'com.apple.security.application-groups';
    mod.modResults[key] = Array.from(new Set([...(mod.modResults[key] || []), group]));
    return mod;
  });

  config = withInfoPlist(config, (mod) => {
    mod.modResults.DiaryAppGroup = group;
    return mod;
  });

  config = withDangerousMod(config, [
    'ios',
    async (mod) => {
      const dest = path.join(mod.modRequest.platformProjectRoot, TARGET);
      fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(dest, { recursive: true });
      fs.cpSync(SOURCE_DIR, dest, { recursive: true });
      fs.writeFileSync(path.join(dest, 'Info.plist'), infoPlist(mod.name || 'Diary App', group));
      fs.writeFileSync(path.join(dest, `${TARGET}.entitlements`), entitlements(group));
      return mod;
    },
  ]);

  config = withXcodeProject(config, (mod) => {
    addWidgetTarget(mod.modResults, {
      bundleId,
      version: mod.version || '1.0.0',
      buildNumber: (mod.ios && mod.ios.buildNumber) || '1',
    });
    return mod;
  });

  return config;
};
