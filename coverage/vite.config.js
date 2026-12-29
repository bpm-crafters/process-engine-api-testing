import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: 'src/main/frontend',
  base: './',
  plugins: [preact(), tailwindcss(), viteSingleFile()],
  build: {
    outDir: '../../../target/generated-resources/META-INF/process-engine-api-testing/coverage',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
  },
});
