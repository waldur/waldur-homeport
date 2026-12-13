import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { EXPERT_WORKSPACE_QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'expert-workspace',
  App,
  queryKey: EXPERT_WORKSPACE_QUERY_KEY,
  requireSession: true,
});
