import { mountMicroApp } from 'waldur-shell/mount';

import { App } from './App';
import { QUERY_KEY } from './queries';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'my-infrastructure',
  App,
  queryKey: QUERY_KEY,
});
