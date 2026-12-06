// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'public/*', 'supabase/functions/*', 'android/*', 'ios/*', 'scripts/*', 'plugins/*', 'jest.global-setup.js'] },
  // Textes en français : les apostrophes dans le JSX sont voulues.
  { rules: { 'react/no-unescaped-entities': 'off' } },
]);
