/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  carbonElementTagPlugin,
  internalMembersPlugin,
  readPrefixSetting,
} from '../ai-chat-components/tasks/cem-plugins.js';
import { createFlattenedConfigPlugin } from './tasks/cem-flattened-config.js';

const tablePath = 'src/web-components/shared/flattenedPublicConfig.ts';
const publicConfigPath = 'src/types/config/PublicConfig.ts';
const configBases = [
  { name: 'ChatSDKConfig', source: 'src/types/config/ChatSDKConfig.ts' },
];
const basePath = 'src/web-components/shared/FlattenedConfigElement.ts';
const prefix = readPrefixSetting();
const hosts = [
  {
    name: 'ChatContainer',
    source: 'src/web-components/cds-aichat-container/cds-aichat-container.ts',
    module: 'es/web-components/cds-aichat-container/cds-aichat-container.js',
    barrel: {
      source: 'src/web-components/cds-aichat-container/index.ts',
      module: 'es/web-components/cds-aichat-container/index.js',
    },
    registrationSource: 'src/web-components/cds-aichat-container/register.ts',
    attributesInterface: {
      name: 'CdsAiChatContainerAttributes',
      source: 'src/web-components/cds-aichat-container/cds-aichat-container.ts',
    },
  },
  {
    name: 'ChatElement',
    source: 'src/web-components/cds-aichat/cds-aichat.ts',
    module: 'es/web-components/cds-aichat/cds-aichat.js',
    barrel: {
      source: 'src/web-components/cds-aichat/index.ts',
      module: 'es/web-components/cds-aichat/index.js',
    },
    registrationSource: 'src/web-components/cds-aichat/register.ts',
    attributesInterface: {
      name: 'CdsAiChatAttributes',
      source: 'src/web-components/cds-aichat/types.ts',
    },
  },
  {
    // The deprecated tag. Its 1.x class, a subclass of `ChatElement` that only
    // changes `is`, registers it, so its declaration is a copy of
    // `ChatElement`'s under the old name, tag, and module.
    name: 'ChatCustomElement',
    aliasOf: 'ChatElement',
    registeredClass: {
      name: 'ChatCustomElement',
      source:
        'src/web-components/cds-aichat-custom-element/cds-aichat-custom-element.ts',
    },
    tagName: `${prefix}-aichat-custom-element`,
    deprecated: `Use \`${prefix}-aichat\`.`,
    source: 'src/web-components/cds-aichat/cds-aichat.ts',
    module:
      'es/web-components/cds-aichat-custom-element/cds-aichat-custom-element.js',
    barrel: {
      source: 'src/web-components/cds-aichat-custom-element/index.ts',
      module: 'es/web-components/cds-aichat-custom-element/index.js',
    },
    registrationSource: 'src/web-components/cds-aichat/register.ts',
    attributesInterface: {
      name: 'CdsAiChatAttributes',
      source: 'src/web-components/cds-aichat/types.ts',
    },
  },
];

export default {
  globs: [
    tablePath,
    publicConfigPath,
    ...configBases.map(({ source }) => source),
    basePath,
    ...hosts.map(({ source }) => source),
    ...hosts.flatMap(({ barrel, registrationSource, registeredClass }) =>
      [barrel?.source, registrationSource, registeredClass?.source].filter(
        Boolean
      )
    ),
    ...hosts.map(({ attributesInterface }) => attributesInterface.source),
  ],
  outdir: '.',
  litelement: true,
  packagejson: false,
  plugins: [
    carbonElementTagPlugin({ prefix }),
    internalMembersPlugin(),
    // Keep last: it replaces the module list that earlier plugins look up by source path.
    createFlattenedConfigPlugin({
      tablePath,
      publicConfigPath,
      configBases,
      basePath,
      hosts,
      typeModule: 'es/aiChatEntry.d.ts',
    }),
  ],
};
