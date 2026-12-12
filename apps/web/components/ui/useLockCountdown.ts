'use client';

import { useCallback, useEffect, useState } from 'react';

export function formatLockDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function useLockCountdown() {
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const isLockedOut = remainingSeconds > 0;

  useEffect(() => {
    if (!isLockedOut) {
      return;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isLockedOut]);

  const startCooldown = useCallback((seconds: number | undefined) => {
    if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0) {
      setRemainingSeconds(Math.ceil(seconds));
    }
  }, []);

  const clearCooldown = useCallback(() => {
    setRemainingSeconds(0);
  }, []);

  return {
    remainingSeconds,
    isLockedOut,
    startCooldown,
    clearCooldown,
  };
}
