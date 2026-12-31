import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { APPLICANT_WORKSPACE_QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'applicant-workspace',
  App,
  queryKey: APPLICANT_WORKSPACE_QUERY_KEY,
  requireSession: true,
});
