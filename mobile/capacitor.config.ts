import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The app is a native shell around the deployed Mi Dokta site: every screen, for every role, comes
 * from the server, so a web deploy updates the apps too. Only the offline page in www/ ships inside
 * the app. Point a build at another server (a preview, or your machine on the same Wi-Fi) with
 *   MIDOKTA_URL=http://192.168.1.20:3000 npx cap sync
 */
const serverUrl = (process.env.MIDOKTA_URL || "https://midokta-nine.vercel.app").replace(/\/+$/, "");

const config: CapacitorConfig = {
  // The store identity. It can't be changed once the app is published.
  appId: "org.techhealthafrica.midokta",
  appName: "Mi Dokta",
  webDir: "www",
  // Lets the server tell app traffic apart from browsers if it ever needs to.
  appendUserAgent: "MiDoktaApp",
  backgroundColor: "#ffffff",
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith("http://"),
    // Shown when the site can't be reached (no signal, server down).
    errorPath: "offline.html",
    // Video calls, payments and maps open inside pages of these hosts and must stay in the app.
    allowNavigation: [new URL(serverUrl).host, "*.daily.co", "*.monime.io", "*.tenkipay.com"],
  },
  android: {
    // Lets you inspect the WebView from chrome://inspect in debug builds only.
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: "automatic",
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: "#ffffff",
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
