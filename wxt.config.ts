import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Respite',
    version: '0.1',
    permissions: ['storage', 'tabs', 'activeTab', 'scripting', 'sidePanel'],
  },
});
