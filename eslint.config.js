import js from '@eslint/js';
import ts from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default ts.config(
  { ignores: ['dist/**', 'node_modules/**', '.wrangler/**'] },

  js.configs.recommended,
  ...ts.configs.strictTypeChecked,
  ...ts.configs.stylisticTypeChecked,

  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser, ...globals.worker },
    },
    rules: {
      // Diese Anwendung rechnet mit Zahlenfeldern. Ein Index ist hier immer
      // belegt, und eine Prüfung je Zugriff im heißen Pfad kostet Bildrate.
      '@typescript-eslint/no-non-null-assertion': 'off',

      // Zahlen dürfen in Textbausteine. Die Regel schützt vor `[object Object]`
      // in der Ausgabe — bei einer Zahl gibt es diese Gefahr nicht, und die
      // gesamte Oberfläche dieser Anwendung besteht aus Messwerten.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],

      // Absicht sichtbar machen statt stillschweigend wegwerfen.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],

      // Grenzen, die wir uns selbst setzen: wächst eine Datei darüber hinaus,
      // ist sie zu groß, um sie am Stück zu verstehen.
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      complexity: ['warn', 14],

      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },

  // Skripte und Werkzeuge laufen in Node und dürfen ausgeben.
  {
    files: ['scripts/**/*.mjs', 'tools/**/*.mjs', 'test/fixtures/**/*.mjs'],
    languageOptions: { globals: globals.node },
    extends: [ts.configs.disableTypeChecked],
    rules: { 'no-console': 'off' },
  },

  // Dasselbe für Werkzeuge in TypeScript — die Typprüfung bleibt hier an,
  // nur die Ausgabe ist erlaubt: ein Werkzeug ohne Ausgabe ist keines.
  {
    files: ['tools/**/*.mts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },

  // Konfigurationsdateien liegen außerhalb des Typprogramms.
  {
    files: ['*.config.js', '*.config.ts'],
    extends: [ts.configs.disableTypeChecked],
  },

  // In Tests sind lange Dateien und Wiederholungen in Ordnung.
  {
    files: ['test/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'max-lines': 'off' },
  },

  prettier,
);
