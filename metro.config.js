const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

// Sem inlineRem: 16, o NativeWind usa 14 no Android, e textos e espaços ficam menores que na Web.
module.exports = withNativeWind(getDefaultConfig(__dirname), { input: './global.css', inlineRem: 16 });
