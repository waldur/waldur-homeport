// The way to look up a block component. Importing this module is what
// registers the blocks, so they (and markdown-to-jsx) load with whichever lazy
// chunk renders a reply rather than at app startup.
//
// Exception: ReasoningBlock reads uiRegistry directly. It is itself a
// registered block, so importing this module from it would be an import cycle,
// and it only ever renders after registration has run.
import './registerComponents';

import { FC } from 'react';

import { UIBlockProps } from '@/ai-assistant/lib/types';

import { uiRegistry } from './uiRegistry';

export const getBlockComponent = (key: string): FC<UIBlockProps> =>
  uiRegistry.getComponent(key);
