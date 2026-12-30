import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import a11y from 'eslint-plugin-jsx-a11y';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  {
    ignores: [
      'build/**',
      '**/dist/**',
      '**/dist-gallery/**',
      '**/dist-render/**',
      '**/node_modules/**',
      'docs/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['**/*.{ts,tsx}'],
    rules: { 'no-console': 'error', '@typescript-eslint/consistent-type-imports': 'error' },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}', 'packages/design-system/src/**/*.{ts,tsx}'],
    ...a11y.flatConfigs.recommended,
    languageOptions: {
      ...a11y.flatConfigs.recommended.languageOptions,
      globals: globals.browser,
    },
    plugins: { ...a11y.flatConfigs.recommended.plugins, 'react-hooks': hooks },
    rules: { ...a11y.flatConfigs.recommended.rules, ...hooks.configs.recommended.rules },
  },
  {
    files: ['apps/web/src/**/*.tsx', 'packages/design-system/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.*'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['Literal[value', 'TemplateElement[value.raw'].flatMap((node) => [
          {
            selector: `${node}=/(^|[\\s:])-?(m[lr]|p[lr]|left|right|border-[lr]|rounded-(l|r|tl|tr|bl|br)|scroll-[mp][lr])-[\\d[(]|(^|[\\s:])text-(left|right)\\b/]`,
            message: 'Use start and end instead of left and right, so Arabic works by itself.',
          },
          {
            selector: `${node}=/(bg|text|border|fill|stroke|ring|outline|from|to|via)-\\[(#|rgb|hsl|oklch)/]`,
            message: 'Use a colour from the design tokens.',
          },
        ]),
      ],
    },
  },
  prettier,
);
