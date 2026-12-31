import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useWallClockTimer } from '../../hooks/useWallClockTimer';
import { TimerRing, formatTimer } from '../../components/TimerRing';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useWallClockTimer', () => {
  it('starts paused and counts down using wall-clock Date.now()', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useWallClockTimer(90, { onTimeUp, playAlerts: false }),
    );

    expect(result.current.remainingSeconds).toBe(90);
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.start();
    });
    expect(result.current.isRunning).toBe(true);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current.remainingSeconds).toBe(80);

    // Simulate browser tab throttling: wall clock jumps 25s ahead without ticks running,
    // next interval tick must catch up to real elapsed wall time
    act(() => {
      vi.setSystemTime(Date.now() + 25_000);
      vi.advanceTimersByTime(200);
    });
    expect(result.current.remainingSeconds).toBe(55);
    expect(onTimeUp).not.toHaveBeenCalled();
  });

  it('pause freezes countdown and start resumes from remaining time', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useWallClockTimer(30, { onTimeUp, playAlerts: false }),
    );

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(result.current.remainingSeconds).toBe(25);

    act(() => {
      result.current.pause();
    });
    expect(result.current.isRunning).toBe(false);

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(result.current.remainingSeconds).toBe(25);
    expect(onTimeUp).not.toHaveBeenCalled();

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isRunning).toBe(false);
    expect(onTimeUp).toHaveBeenCalledTimes(1);

    // Timer never re-fires onTimeUp after finishing
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(onTimeUp).toHaveBeenCalledTimes(1);
  });

  it('addSeconds works while paused and running; negative delta clamps to zero and time-up while running', () => {
    const onTimeUp = vi.fn();
    const { result } = renderHook(() =>
      useWallClockTimer(20, { onTimeUp, playAlerts: false }),
    );

    act(() => {
      result.current.addSeconds(30);
    });
    expect(result.current.remainingSeconds).toBe(50);
    expect(result.current.isRunning).toBe(false);

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(result.current.remainingSeconds).toBe(45);

    act(() => {
      result.current.addSeconds(30);
    });
    expect(result.current.remainingSeconds).toBe(75);
    expect(onTimeUp).not.toHaveBeenCalled();

    // Negative adjustment below zero while running stops and fires onTimeUp once
    act(() => {
      result.current.addSeconds(-200);
    });
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isRunning).toBe(false);
    expect(onTimeUp).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.reset(45);
    });
    expect(result.current.remainingSeconds).toBe(45);
    expect(result.current.isRunning).toBe(false);
  });

  it('starting at zero time restarts full initial duration on next tick', () => {
    const { result } = renderHook(() =>
      useWallClockTimer(10, { playAlerts: false }),
    );
    act(() => {
      result.current.reset(0);
    });
    expect(result.current.remainingSeconds).toBe(0);

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current.isRunning).toBe(true);
    expect(result.current.remainingSeconds).toBe(10);
  });
});

describe('TimerRing UI', () => {
  it('formats mm:ss and wires Start/Pause, +30s, Reset controls', () => {
    expect(formatTimer(0)).toBe('0:00');
    expect(formatTimer(65)).toBe('1:05');
    expect(formatTimer(600)).toBe('10:00');

    render(<TimerRing seconds={45} />);
    const timerValue = screen.getByTestId('timer-value');
    expect(timerValue).toHaveTextContent('0:45');

    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }));
    expect(screen.getByRole('button', { name: 'Pause timer' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(timerValue).toHaveTextContent('0:40');

    fireEvent.click(screen.getByRole('button', { name: 'Add 30 seconds' }));
    expect(timerValue).toHaveTextContent('1:10');

    fireEvent.click(screen.getByRole('button', { name: 'Pause timer' }));
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }));
    expect(timerValue).toHaveTextContent('0:45');
  });
});
