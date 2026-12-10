# CTI Guard — Native React Native & Expo Mobile Application

This is the standalone native mobile application for **CTI Guard**, connecting to the deployed Cyber Threat Intelligence API on Render.

---

## 🚀 Running the App Locally

### 1. Start Development Server
```bash
cd mobile
npx expo start
```

* **Physical Android Phone**: Install the **Expo Go** app from the Google Play Store, open it, and scan the QR code displayed in the terminal.
* **Android Emulator**: Ensure your Android Virtual Device (AVD) is running and press `a` in the terminal.

---

## 🔐 Environment Configuration

The app is pre-configured in `.env` to communicate with the live Render API:
```env
EXPO_PUBLIC_API_URL=https://cyber-threat-system-2.onrender.com/api
```

---

## 📦 Building Standalone Android APK

### Using EAS Build (Cloud / EAS CLI)
1. Install EAS CLI globally (if not already installed):
   ```bash
   npm install -g eas-cli
   ```
2. Log in to your Expo account:
   ```bash
   eas login
   ```
3. Build the standalone preview APK:
   ```bash
   eas build -p android --profile preview
   ```
4. Once completed, EAS will output a direct download link for `app-preview.apk` to install on any Android phone.

### Local Gradle Build (Optional)
```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```
The compiled APK will be generated at:
`mobile/android/app/build/outputs/apk/release/app-release.apk`
