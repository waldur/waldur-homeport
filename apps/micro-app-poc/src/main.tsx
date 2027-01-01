import { mountMicroApp } from 'waldur-shell/mount';

import { OrgDashboardMock } from './OrgDashboardMock';
import './tailwind.css';

// Same @font-face declarations src/vendor.ts bundles for the main app —
// see waldur-design-tokens/fonts.css's own comment for why both
// tenant-configurable FONT_FAMILY choices load unconditionally.
import 'waldur-design-tokens/fonts.css';

mountMicroApp({
  appName: 'micro-app-poc',
  App: OrgDashboardMock,
  // Every page shows the organization's own data: someone signed out goes to
  // sign-in and comes back here (docs/micro-apps.md, "Authentication gate").
  requireSession: true,
});
