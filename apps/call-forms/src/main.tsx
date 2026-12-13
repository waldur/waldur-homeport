import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { CALL_FORMS_QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'call-forms',
  App,
  queryKey: CALL_FORMS_QUERY_KEY,
  requireSession: true,
});
