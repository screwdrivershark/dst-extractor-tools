import globals from "globals";
import pluginJs from "@eslint/js";
import stylisticJs from '@stylistic/eslint-plugin-js';


export default [
  { ignores: ["**/fengari-web.js"] },
  {
    files: ["**/*.js"],
    languageOptions: { sourceType: "script" },
    plugins: { '@stylistic/js': stylisticJs },
    rules: {
      '@stylistic/js/indent': ['error', 4],
      '@stylistic/js/no-trailing-spaces': 'error',
      '@stylistic/js/semi': 'error',
    }
  },
  { languageOptions: { globals: globals.browser } },
  pluginJs.configs.recommended,
];