import type { ConfigContext, ExpoConfig } from "expo/config";

// The floor for the app version; scripts/resolve-version.mjs raises it past the
// App Store's before each release build.
import { version } from "./version.json";

/**
 * FreeMathCamp for iOS. Values that differ per machine or per release come from
 * the environment (see .env.example), so the same config serves local builds,
 * EAS builds and CI.
 */
const BUNDLE_ID = "com.freemathcamp.app";
/** The EAS project (expo.dev/@adamrichardturner/freemathcamp). */
const EAS_PROJECT_ID = "fda6a835-737f-4b26-a6bc-91e22d028fed";

/** The iOS OAuth client from Google Cloud, e.g. 1234-abc.apps.googleusercontent.com. */
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
/** Google calls back into the app on the reversed client id. */
const googleUrlScheme = googleIosClientId?.split(".").reverse().join(".");
// A release without it ships with no Google button, so stop the build instead.
if (!googleIosClientId && (process.env.EAS_BUILD_PROFILE === "production" || process.env.EAS_BUILD_PROFILE === "preview"))
  throw new Error("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is missing: Google sign-in would be left out of this build (see eas.json).");

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "FreeMathCamp",
  slug: "freemathcamp",
  owner: "adamrichardturner",
  version,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "freemathcamp",
  userInterfaceStyle: "automatic",
  backgroundColor: "#fbfcff",
  ios: {
    bundleIdentifier: BUNDLE_ID,
    // A full-bleed 1024 square with no transparency (the App Store icon), plus the
    // variants iOS shows when the home screen is set to dark or tinted icons.
    icon: { light: "./assets/images/icon.png", dark: "./assets/images/icon-dark.png", tinted: "./assets/images/icon-tinted.png" },
    supportsTablet: true,
    usesAppleSignIn: true,
    // Universal links: lesson and course links on the site (and in our emails) open in the app.
    // The site lists the matching paths in /.well-known/apple-app-site-association.
    associatedDomains: ["applinks:freemathcamp.app"],
    appleTeamId: process.env.APPLE_TEAM_ID || undefined,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      // The name under the icon on the home screen; the App Store name stays FreeMathCamp.
      CFBundleDisplayName: "Math",
      UIBackgroundModes: ["remote-notification"],
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        // UserDefaults: React Native and Expo modules keep small settings there.
        { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
      ],
    },
  },
  android: {
    package: BUNDLE_ID,
  },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 120,
        resizeMode: "contain",
        backgroundColor: "#5b4be0",
        dark: { image: "./assets/images/splash-icon.png", backgroundColor: "#0a0b15" },
      },
    ],
    [
      "expo-font",
      {
        fonts: [
          "./node_modules/@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf",
          "./node_modules/@expo-google-fonts/geist/500Medium/Geist_500Medium.ttf",
          "./node_modules/@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf",
          "./node_modules/@expo-google-fonts/geist/700Bold/Geist_700Bold.ttf",
          "./node_modules/@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf",
          "./node_modules/@expo-google-fonts/instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic.ttf",
        ],
      },
    ],
    "expo-secure-store",
    "expo-apple-authentication",
    ...(googleUrlScheme ? [["@react-native-google-signin/google-signin", { iosUrlScheme: googleUrlScheme }] as [string, unknown]] : []),
    ["expo-notifications", { mode: process.env.APS_ENVIRONMENT === "development" ? "development" : "production" }],
    ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: false }],
    "expo-localization",
    "expo-web-browser",
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: { projectId: EAS_PROJECT_ID },
  },
});
