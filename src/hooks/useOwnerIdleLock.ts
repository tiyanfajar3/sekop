import { useCallback, useEffect, useRef } from 'react';

interface UseOwnerIdleLockOptions {
  enabled: boolean;
  timeoutMinutes: number;
  onIdle: () => void;
}

/**
 * Monitors user inactivity exclusively for active Owner sessions.
 * Uses a timestamp ref + periodic interval (and visibilitychange check)
 * so locking triggers accurately even after the tab is backgrounded or device sleeps.
 * Never calls signOut().
 */
export function useOwnerIdleLock({
  enabled,
  timeoutMinutes,
  onIdle,
}: UseOwnerIdleLockOptions) {
  const safeMinutes = Math.max(3, Math.min(120, Math.round(timeoutMinutes || 3)));
  const timeoutMs = safeMinutes * 60 * 1000;

  const lastActivityRef = useRef<number>(Date.now());
  const lastThrottleRef = useRef<number>(0);
  const triggeredRef = useRef<boolean>(false);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  const resetIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    triggeredRef.current = false;
  }, []);

  useEffect(() => {
    if (!enabled) {
      triggeredRef.current = false;
      return;
    }

    lastActivityRef.current = Date.now();
    triggeredRef.current = false;

    const triggerIfExpired = () => {
      if (triggeredRef.current) return;
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        triggeredRef.current = true;
        onIdleRef.current();
      }
    };

    const handleActivity = (event: Event) => {
      const now = Date.now();
      // Throttle noisy pointer/scroll events to keep UI snappy
      if (
        (event.type === 'mousemove' || event.type === 'scroll') &&
        now - lastThrottleRef.current < 1000
      ) {
        return;
      }
      lastThrottleRef.current = now;

      // If already expired before this interaction, lock instead of resetting
      if (now - lastActivityRef.current >= timeoutMs) {
        triggerIfExpired();
        return;
      }
      lastActivityRef.current = now;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerIfExpired();
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'keydown',
      'click',
      'scroll',
      'touchstart',
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalId = window.setInterval(triggerIfExpired, 5000);

    return () => {
      for (const evt of activityEvents) {
        window.removeEventListener(evt, handleActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [enabled, timeoutMs]);

  return { resetIdleTimer };
}
