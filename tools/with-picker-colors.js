const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins');

/** A `primary` de src/theme/colors.ts, em cada tema. */
const ACCENT = { light: '#2563EB', dark: '#60A5FA' };
const COLOR = 'picker_accent';
const STYLE = { name: 'PickerDialog', parent: 'Theme.AppCompat.DayNight.Dialog.Alert' };

/**
 * Calendário e relógio do Android no azul do app, em vez do verde de fábrica. O complemento que vem com o
 * @react-native-community/datetimepicker deixa os dois sempre no tema claro. Adaptado do Aferi.
 */
function withPickerColors(config) {
  const colored = (withColors, value) => (mod) =>
    withColors(mod, (colors) => {
      colors.modResults = AndroidConfig.Colors.assignColorValue(colors.modResults, { name: COLOR, value });
      return colors;
    });
  const both = colored(withAndroidColorsNight, ACCENT.dark)(colored(withAndroidColors, ACCENT.light)(config));
  return withAndroidStyles(both, (mod) => {
    const add = (parent, name, value) => {
      mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, { add: true, parent, name, value });
    };
    add(STYLE, 'colorAccent', `@color/${COLOR}`);
    for (const name of ['android:datePickerDialogTheme', 'android:timePickerDialogTheme']) {
      add(AndroidConfig.Styles.getAppThemeGroup(), name, `@style/${STYLE.name}`);
    }
    return mod;
  });
}

module.exports = withPickerColors;
module.exports.ACCENT = ACCENT;
