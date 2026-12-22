import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { CALL_DESIGNER_QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'call-designer',
  App,
  queryKey: CALL_DESIGNER_QUERY_KEY,
  requireSession: true,
});
