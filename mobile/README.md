# Mi Dokta mobile apps (Android and iOS)

One app for everyone: patients, doctors, nurses, pharmacists, Hospital Registration staff and
admins. Each person signs in and lands in their own portal, exactly as on the web.

The app is a [Capacitor](https://capacitorjs.com) shell around the deployed site
(`https://midokta-nine.vercel.app`). Every screen comes from the server, so **a web deploy updates
the apps immediately**. There's no new app-store release for each feature. The app adds what a
browser can't do well:

| Native feature | Used for |
| --- | --- |
| Push notifications | Incoming video calls (ring even when the app is closed), chat messages, and every bell notification (appointments, results, payments, low stock, malaria campaigns). Tapping one opens the right page. |
| Camera and microphone | Video calls with doctors, face/ID photos at sign-up, prescription scans, malaria tests |
| Location | Nearest hospital/pharmacy and directions |
| In-app browser | Maps and outside links open in an in-app browser, so people don't leave the app |
| Offline screen | Shown when there's no signal, with **Try again**. It reconnects on its own when the phone comes back online. |

## Layout

```
mobile/
  capacitor.config.ts   app id, server URL, plugins
  www/                  the only files bundled in the app: the offline page and logo
  assets/               icon and splash sources (regenerate with `npm run assets`)
  android/              Android Studio project
  ios/                  Xcode project
```

On the server side (in the main app):

- `src/components/mobile/NativeBridge.tsx`: runs only inside the app. It registers for push, handles notification taps and keeps links in the app.
- `src/app/api/mobile/push-token/route.ts`: stores each phone's push token against the signed-in user. Signing out removes it.
- `src/lib/push.ts`: sends pushes (FCM for Android, APNs for iOS). It's hooked into `src/lib/notifications.ts`, chat messages and incoming calls.
- `prisma/schema.prisma`: new `PushDevice` model.

## 1. Server setup (once)

1. **Create the table.** Against production, use the direct connection:
   ```bash
   npm run db:push
   ```
   Do this **before** deploying the new code, because the app now reads `PushDevice`.
2. **Deploy** the web app as usual. Without the push variables below, everything works as before
   and the app simply doesn't ask for notification permission.

## 2. Android

Needs [Android Studio](https://developer.android.com/studio) (it bundles the JDK and SDK).

```bash
cd mobile
npm install
npx cap sync android     # after any change to capacitor.config.ts or plugins
npx cap open android     # opens Android Studio → Run ▶ on a phone or emulator
```

**Push notifications (Firebase):**

1. Create a project at <https://console.firebase.google.com>, then **Add app → Android** with package
   name `org.techhealthafrica.midokta`.
2. Download `google-services.json` into `mobile/android/app/`. It's git-ignored.
3. In Firebase, go to **Project settings → Service accounts → Generate new private key**. Put the whole
   JSON file's contents in the Vercel env var `FCM_SERVICE_ACCOUNT` (base64 of it also works), then
   redeploy.

> Set `FCM_SERVICE_ACCOUNT` only once the app you ship includes `google-services.json`. The page
> uses that variable to decide whether to register for push, and an Android build without
> Firebase files crashes when it registers.

**Release build for Google Play:**

1. Create an upload key once, and keep it and its passwords safe. Losing it means you can't update the app:
   ```bash
   keytool -genkey -v -keystore mobile/android/midokta-upload.keystore -alias midokta -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `mobile/android/keystore.properties` (git-ignored):
   ```properties
   storeFile=midokta-upload.keystore
   storePassword=...
   keyAlias=midokta
   keyPassword=...
   ```
3. In Android Studio, go to **Build → Generate Signed App Bundle** (or `cd android && ./gradlew bundleRelease`)
   and upload `app/build/outputs/bundle/release/app-release.aab` to the Play Console.
4. Raise `versionCode` (and `versionName`) in `android/app/build.gradle` for every upload.

## 3. iOS

Needs a Mac with Xcode and an Apple Developer account.

```bash
cd mobile
npm install
npx cap sync ios         # finishes the Swift package setup (can't run on the FAT32 D: drive)
npx cap open ios         # Xcode → set your Team under Signing & Capabilities → Run
```

In Xcode, under **Signing & Capabilities**, add **Push Notifications** and **Background Modes →
Remote notifications**.

**Push notifications (APNs):** in the Apple Developer portal, go to **Keys → +** and enable Apple Push
Notifications service. Download the `.p8` file, then set these in Vercel:

| Variable | Value |
| --- | --- |
| `APNS_KEY_ID` | the key's ID |
| `APNS_TEAM_ID` | your team ID (top right of the developer portal) |
| `APNS_PRIVATE_KEY` | the full text of the `.p8` file |
| `APNS_BUNDLE_ID` | optional; defaults to `org.techhealthafrica.midokta` |
| `APNS_SANDBOX` | `true` only while testing builds run straight from Xcode |

Release: **Product → Archive → Distribute App → App Store Connect**.

## Pointing the app at another server

```bash
MIDOKTA_URL=http://192.168.1.20:3000 npx cap sync    # your PC on the same Wi-Fi, running npm run dev
```

Run `npx cap sync` again without the variable before making a release build.

## Notes and limits

- **Sign-in lasts 7 days** (the web session length). After that the app shows the sign-in page.
- **Printing invoices** (`window.print`) does nothing inside the Android WebView. Use the web
  portal on a computer to print.
- **Video calls** run inside the app. Android and iOS ask for camera and microphone permission the
  first time.
- **App id** `org.techhealthafrica.midokta` is permanent once published. Change it in
  `capacitor.config.ts`, `android/app/build.gradle` and Xcode before the first release, if needed.
- Store listings need a privacy policy URL. `https://midokta-nine.vercel.app/terms` covers this
  if it includes the privacy terms.
