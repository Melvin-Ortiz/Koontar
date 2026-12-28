// Monorepo: Expo detecta los workspaces de npm solo (SDK 52+).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
