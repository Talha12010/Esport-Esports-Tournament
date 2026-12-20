import { useEffect, useRef } from 'react';
import { getEcho } from '@/lib/echo';

export function useRealtimeChannels(
  channels: string[],
  events: string[],
  onEvent: (event: string, payload: unknown) => void,
) {
  const handler = useRef(onEvent);
  handler.current = onEvent;

  const channelKey = channels.join('|');
  const eventKey = events.join('|');

  useEffect(() => {
    const echo = getEcho();

    if (!echo) {
      return;
    }

    const names = channelKey.split('|').filter(Boolean);
    const eventNames = eventKey.split('|').filter(Boolean);

    for (const channel of names) {
      const instance = channel.startsWith('private-')
        ? echo.private(channel.slice('private-'.length))
        : echo.channel(channel);
      for (const event of eventNames) {
        instance.listen(`.${event}`, (payload: unknown) => handler.current(event, payload));
      }
    }

    return () => {
      for (const channel of names) {
        echo.leave(channel);
      }
    };
  }, [channelKey, eventKey]);
}
