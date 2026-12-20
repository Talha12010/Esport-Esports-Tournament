import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRealtimeChannels } from '@/hooks/useRealtimeChannels';

const realtime = vi.hoisted(() => {
  const listeners = new Map<string, (payload: unknown) => void>();
  const channel = {
    listen: vi.fn((event: string, callback: (payload: unknown) => void) => {
      listeners.set(event, callback);
      return channel;
    }),
    stopListening: vi.fn(),
  };
  return {
    listeners,
    channel,
    echo: {
      channel: vi.fn(() => channel),
      private: vi.fn(() => channel),
      leave: vi.fn(),
    },
  };
});

vi.mock('@/lib/echo', () => ({
  getEcho: () => realtime.echo,
}));

function LiveScore() {
  const [score, setScore] = useState({ home: 0, away: 0 });

  useRealtimeChannels(['match.42'], ['match.updated'], (_event, payload) => {
    const event = payload as { score: { home: number; away: number } };
    setScore(event.score);
  });

  return <div data-testid="score">{score.home}–{score.away}</div>;
}

describe('useRealtimeChannels', () => {
  it('subscribes to public channels and updates components from events', () => {
    render(<LiveScore />);

    expect(realtime.echo.channel).toHaveBeenCalledWith('match.42');
    expect(realtime.listeners.has('.match.updated')).toBe(true);

    act(() => {
      realtime.listeners.get('.match.updated')?.({ score: { home: 2, away: 1 } });
    });

    expect(screen.getByTestId('score')).toHaveTextContent('2–1');
  });

  it('uses private channels when requested', () => {
    function PrivateAlert() {
      useRealtimeChannels(['private-App.Models.User.1'], ['user.alert'], () => undefined);
      return <div>Alerts</div>;
    }

    render(<PrivateAlert />);

    expect(realtime.echo.private).toHaveBeenCalledWith('App.Models.User.1');
  });

  it('leaves channels on unmount', () => {
    const { unmount } = render(<LiveScore />);
    unmount();

    expect(realtime.echo.leave).toHaveBeenCalledWith('match.42');
  });
});
