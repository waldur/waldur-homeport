import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';

export const states: StateDeclaration[] = [
  // Chat mail's settings link.
  {
    name: 'chat-notification-settings',
    url: '/chat/notifications/',
    data: {
      auth: true,
      // The mail's link has to survive the login on a catalogue-only portal.
      keepThroughLogin: true,
    },
    component: lazyComponent(() =>
      import('./ChatNotificationSettingsRedirect').then((module) => ({
        default: module.ChatNotificationSettingsRedirect,
      })),
    ),
  },
  // No auth: the chat mail's unsubscribe link must work signed out.
  {
    name: 'chat-email-unsubscribe',
    url: '/chat-email/unsubscribe/:token/',
    component: lazyComponent(() =>
      import('./ChatEmailUnsubscribe').then((module) => ({
        default: module.ChatEmailUnsubscribe,
      })),
    ),
  },
];
