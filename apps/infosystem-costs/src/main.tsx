import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'infosystem-costs',
  App,
  // Every page needs a signed-in user: someone signed out goes to sign-in.
  requireSession: true,
});
