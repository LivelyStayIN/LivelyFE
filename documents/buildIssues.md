# Build Issues

This file records every query or issue handled in this chat.

## Format

Each entry contains:
- Root cause
- Solution
- Implementation
- Validation

---

## 2026-11-26 - Create the build issue log

### Root Cause
No single tracking document existed, so issue details could become fragmented across chat turns.

### Solution
Create a buildIssues.md file at the workspace root and use it to record each subsequent issue together with the root-cause analysis, solution, implementation details, and validation.

### Implementation
Created buildIssues.md with a reusable entry format.

### Validation
File created successfully at the workspace root.

## 2026-11-26 - RNGoogleMobileAdsModule missing at runtime on Android

### Root Cause
`react-native-google-mobile-ads` is installed, configured by the Expo config plugin, and discovered by Expo Android autolinking. The generated Android `PackageList.java` includes `ReactNativeGoogleMobileAdsPackage`. The reported `TurboModuleRegistry` invariant therefore indicates the app is running a native binary that does not contain the module (for example, Expo Go or a development APK built before the native dependency/configuration was added); reloading JavaScript cannot add a native module to an existing binary.

### Solution
Build and install a fresh custom Android development binary, then launch that binary rather than Expo Go. Use `npx expo run:android` or build/install the equivalent development build. Rebuild again whenever native dependencies or native app configuration change.

### Implementation
No application source changes were needed: Expo config already registers the ads plugin and Android autolinking registers the package. Updated this issue log with the diagnosis and rebuild steps.

### Validation
`npx expo config --type prebuild --json` showed the ads config plugin and Android test App ID. `npx expo-modules-autolinking react-native-config --platform android` discovered `react-native-google-mobile-ads`, and Gradle generated a `PackageList.java` containing `ReactNativeGoogleMobileAdsPackage`. A fresh debug APK build was attempted, but a separate Windows `ninja` failure stopped it: a generated Keyboard Controller C++ object path exceeded 260 characters. The APK could not be produced or installed in this environment.
