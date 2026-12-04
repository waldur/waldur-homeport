import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { PROVIDER_CALLS_QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'provider-calls',
  App,
  queryKey: PROVIDER_CALLS_QUERY_KEY,
  // Every page needs a signed-in user: someone signed out goes to sign-in.
  requireSession: true,
});
