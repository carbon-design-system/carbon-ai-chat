/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vite';

export default defineConfig({
  // Compiles the Angular components. An Angular CLI app gets the same
  // compilation from `ng build` and needs no Vite config.
  plugins: [angular({ tsconfig: 'tsconfig.json' })],
  server: {
    port: Number(process.env.PORT) || 3000,
    open: true,
  },
});
