import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { getToken } from '@/lib/api';

let client: Echo<'reverb'> | null | undefined;

export function getEcho(): Echo<'reverb'> | null {
  if (client !== undefined) {
    return client;
  }

  const key = import.meta.env.VITE_REVERB_APP_KEY;

  if (!key) {
    client = null;
    return client;
  }

  const secure = (import.meta.env.VITE_REVERB_SCHEME ?? 'https') === 'https';

  client = new Echo<'reverb'>({
    broadcaster: 'reverb',
    key,
    Pusher,
    wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
    wsPort: Number(import.meta.env.VITE_REVERB_PORT ?? 8080),
    wssPort: Number(import.meta.env.VITE_REVERB_PORT ?? 443),
    forceTLS: secure,
    enabledTransports: secure ? ['wss'] : ['ws'],
    authEndpoint: '/broadcasting/auth',
    auth: {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${getToken() ?? ''}`,
      },
    },
  });

  return client;
}
