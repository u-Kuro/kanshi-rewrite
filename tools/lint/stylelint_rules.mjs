import { fileURLToPath } from 'node:url';

const NAME_PATTERN = '^[a-z][a-z0-9]*(_[a-z0-9]+)*$';
const BASE_IGNORED_PATTERNS = ['**/node_modules/**'];
const BAD_SAMPLES_PATTERN = 'tools/lint/samples/**/bad/**';
const COLOR_PROPERTIES = '/^(color|background(-color)?|border(-[a-z]+)?-color|outline-color|fill|stroke)$/';
const SPACING_PROPERTIES = '/^(margin|padding|gap|row-gap|column-gap|top|right|bottom|left|inset|font-size|line-height|border-radius)(-.+)?$/';
const COLOR_LITERALS = ['/#[0-9a-f]{3,8}\\b/i', '/^(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\\(/i'];
const SIZE_LITERALS = ['/\\d(px|rem|em|vw|vh|%)/i'];
const LAYER_LITERALS = ['/^-?[1-9]\\d*$/'];
const scss_plugin_path = fileURLToPath(import.meta.resolve('stylelint-scss'));
const scss_syntax_path = fileURLToPath(import.meta.resolve('postcss-scss'));

export function create_stylelint_config({ lint_bad_samples = false } = {}) {
  const ignored_patterns = [
    ...BASE_IGNORED_PATTERNS,
    ...(lint_bad_samples ? [] : [BAD_SAMPLES_PATTERN]),
  ];
  return {
    plugins: [scss_plugin_path],
    overrides: [{ files: ['**/*.scss'], customSyntax: scss_syntax_path }],
    ignoreFiles: ignored_patterns,
    rules: {
      'at-rule-no-unknown': null,
      'scss/at-rule-no-unknown': true,
      'scss/at-extend-no-missing-placeholder': true,
      'scss/no-global-function-names': true,
      'scss/dollar-variable-pattern': NAME_PATTERN,
      'scss/at-mixin-pattern': NAME_PATTERN,
      'scss/at-function-pattern': NAME_PATTERN,
      'selector-class-pattern': NAME_PATTERN,
      'declaration-block-no-duplicate-properties': true,
      'no-duplicate-selectors': true,
      'color-no-invalid-hex': true,
      'declaration-property-value-disallowed-list': {
        [COLOR_PROPERTIES]: COLOR_LITERALS,
        [SPACING_PROPERTIES]: SIZE_LITERALS,
        'z-index': LAYER_LITERALS,
      },
    },
  };
}
