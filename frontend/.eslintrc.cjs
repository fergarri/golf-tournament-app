module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', 'node_modules', '.eslintrc.cjs'],
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    // Usar components/Modal.tsx en lugar de alert() y confirm()
    'no-alert': 'error',
    // Hay muchos `any` heredados: activar cuando se hayan ido corrigiendo
    '@typescript-eslint/no-explicit-any': 'off',
  },
};
