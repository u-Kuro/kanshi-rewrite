import solid from '@solidjs/vite-plugin';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { replace_application_name_token } from './src/app/application_name_token.ts';
import { APPLICATION_NAME } from './src/app/constants.ts';

function application_name_html_plugin(): Plugin {
  return {
    name: 'application-name-html',
    transformIndexHtml: {
      order: 'pre',
      handler: (page_html) => replace_application_name_token(page_html, APPLICATION_NAME),
    },
  };
}

/** The XGBoost loader imports it, and a browser build cannot resolve it. */
const SOCKET_PACKAGE_OF_NODE = 'ws';

export default defineConfig({
  plugins: [solid(), application_name_html_plugin()],
  build: { target: 'es2023', sourcemap: true },
  resolve: { alias: { [SOCKET_PACKAGE_OF_NODE]: '/build_stubs/empty_module.js' } },
  worker: { format: 'es' },
  test: {
    projects: [
      { extends: true, test: { name: 'node', environment: 'node', include: ['src/**/*.test.ts'] } },
      { extends: true, test: { name: 'dom', environment: 'jsdom', include: ['src/**/*.test.tsx'] } },
    ],
  },
});
