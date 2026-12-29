const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles, withDangerousMod,
} = require('expo/config-plugins');

/** A `primary` e a `surface` de src/theme/colors.ts, em cada tema. */
const COLORS = {
  light: { picker_accent: '#2563EB', picker_background: '#FFFFFF' },
  dark: { picker_accent: '#60A5FA', picker_background: '#172033' },
};
const STYLE = { name: 'PickerDialog', parent: 'Theme.AppCompat.DayNight.Dialog.Alert' };
const BACKGROUND = `<?xml version="1.0" encoding="utf-8"?>
<inset xmlns:android="http://schemas.android.com/apk/res/android" android:inset="16dp">
  <shape>
    <solid android:color="@color/picker_background" />
    <corners android:radius="4dp" />
  </shape>
</inset>
`;

const withColors = (withTheme, values) => (config) =>
  withTheme(config, (mod) => {
    for (const [name, value] of Object.entries(values)) {
      mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, { name, value });
    }
    return mod;
  });

/** O fundo do estilo pai continua branco no tema escuro: os números ficavam brancos sobre branco (visto no Android 14). */
const withBackground = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      mkdirSync(folder, { recursive: true });
      writeFileSync(path.join(folder, 'picker_background.xml'), BACKGROUND);
      return mod;
    },
  ]);

const withStyle = (config) =>
  withAndroidStyles(config, (mod) => {
    const add = (parent, name, value) => {
      mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, { add: true, parent, name, value });
    };
    add(STYLE, 'colorAccent', '@color/picker_accent');
    add(STYLE, 'android:windowBackground', '@drawable/picker_background');
    for (const name of ['android:datePickerDialogTheme', 'android:timePickerDialogTheme']) {
      add(AndroidConfig.Styles.getAppThemeGroup(), name, `@style/${STYLE.name}`);
    }
    return mod;
  });

/**
 * Calendário e relógio do Android nas cores do app, em vez das de fábrica. O complemento que vem com o
 * @react-native-community/datetimepicker deixa os dois sempre no tema claro. Adaptado do Aferi.
 */
module.exports = (config) =>
  [withColors(withAndroidColors, COLORS.light), withColors(withAndroidColorsNight, COLORS.dark), withBackground, withStyle].reduce(
    (current, apply) => apply(current),
    config,
  );
module.exports.COLORS = COLORS;
