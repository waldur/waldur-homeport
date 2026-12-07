import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'ai-inference',
  App,
  queryKey: QUERY_KEY,
  // Every page needs a signed-in user: someone signed out goes to sign-in.
  requireSession: true,
});
