const {
  AndroidConfig,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Testvarianten av appen. Med APP_VARIANT=staging får appen et eget navn og
// egen bundle-ID, så den installeres ved siden av den ekte appen i stedet for å
// erstatte den, og peker mot testserveren på Railway.
//
// Uten APP_VARIANT er konfigurasjonen fra app.json urørt, bortsett fra R8
// og blokkerte Android-tillatelser (se under). Det er viktig: produksjonsappens
// kjøretidsversjon er et fingeravtrykk av konfigurasjonen, og endrer den seg,
// når ikke lenger `eas update` de installerte appene. Av samme grunn ligger
// det INGEN «staging»-profil i eas.json på main – eas.json er med i
// fingeravtrykket. Se README («Testapp mot staging»).

const STAGING_API_URL = 'https://kongshaug-elevapp-staging.up.railway.app';

// R8 krymper, optimaliserer og obfuskerer Java-/Kotlin-koden i Android-appen.
// Google Play krever minst 25 % i hver kategori.
//
// Dette ligger her, og IKKE under «plugins» i app.json, med vilje: app.json er
// med i fingeravtrykket for BEGGE plattformer, så en endring der ville gitt
// iPhone-appen ny kjøretidsversjon og stanset `eas update` til den. Endringer
// gjort som her, er ikke med i fingeravtrykket. Det er trygt, fordi R8 ikke
// endrer hva JS-koden kan kalle på. Flyttes koden til en egen fil, blir filen
// derimot med i fingeravtrykket.
const R8_PROPERTIES = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
};

// Regelen er expo-notifications sin egen, men pakken sender den ikke med til
// appen. Uten den kan lagrede varsler, som leses tilbake med klassenavnet, gå
// tapt når navnene endres fra én utgave til den neste.
const R8_RULES = `
# Kongshaug: lagt til fra app.config.js
-keep class expo.modules.notifications.** { *; }
`;

function withR8(config) {
  config = withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => !(item.type === 'property' && item.key in R8_PROPERTIES)
    );
    for (const [key, value] of Object.entries(R8_PROPERTIES)) {
      config.modResults.push({ type: 'property', key, value });
    }
    return config;
  });

  // Expo-malen bruker «proguard-android.txt», som slår av optimaliseringen.
  config = withAppBuildGradle(config, (config) => {
    const { contents } = config.modResults;
    if (!contents.includes('proguard-android-optimize.txt')) {
      if (!contents.includes('"proguard-android.txt"')) {
        throw new Error('R8: fant ikke proguard-android.txt i build.gradle – Expo-malen er endret.');
      }
      config.modResults.contents = contents.replace(
        '"proguard-android.txt"',
        '"proguard-android-optimize.txt"'
      );
    }
    return config;
  });

  return withDangerousMod(config, [
    'android',
    (config) => {
      const file = path.join(config.modRequest.platformProjectRoot, 'app/proguard-rules.pro');
      const rules = fs.readFileSync(file, 'utf8');
      if (!rules.includes(R8_RULES)) fs.writeFileSync(file, rules + R8_RULES);
      return config;
    },
  ]);
}

// Tillatelser appen ikke bruker, men som expo-camera og Expo-malen legger til.
// `recordAudioAndroid: false` i app.json er ikke nok: expo-camera har mikrofonen
// i sitt eget manifest. Ligger her av samme grunn som R8.
const BLOCKED_PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

function withoutUnusedPermissions(config) {
  return withAndroidManifest(config, (config) => {
    AndroidConfig.Manifest.ensureToolsAvailable(config.modResults);
    AndroidConfig.Permissions.addBlockedPermissions(config.modResults, BLOCKED_PERMISSIONS);
    return config;
  });
}

module.exports = ({ config }) => {
  config = withoutUnusedPermissions(withR8(config));
  if (process.env.APP_VARIANT !== 'staging') return config;
  return {
    ...config,
    name: 'Kongshaug TEST',
    ios: { ...config.ios, bundleIdentifier: 'no.kongshaug.elevapp.staging' },
    android: { ...config.android, package: 'no.kongshaug.elevapp.staging' },
    extra: { ...config.extra, apiUrl: STAGING_API_URL },
  };
};
