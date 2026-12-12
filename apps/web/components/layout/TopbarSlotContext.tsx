'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface TopbarSlotContextValue {
  titleEl: HTMLDivElement | null;
  actionsEl: HTMLDivElement | null;
  hasCustomTitle: boolean;
  setTitleEl: (el: HTMLDivElement | null) => void;
  setActionsEl: (el: HTMLDivElement | null) => void;
  setHasCustomTitle: (value: boolean) => void;
}

const TopbarSlotContext = createContext<TopbarSlotContextValue | null>(null);

export function TopbarSlotProvider({ children }: { children: ReactNode }) {
  const [titleEl, setTitleEl] = useState<HTMLDivElement | null>(null);
  const [actionsEl, setActionsEl] = useState<HTMLDivElement | null>(null);
  const [hasCustomTitle, setHasCustomTitle] = useState(false);

  const value = useMemo<TopbarSlotContextValue>(
    () => ({
      titleEl,
      actionsEl,
      hasCustomTitle,
      setTitleEl,
      setActionsEl,
      setHasCustomTitle,
    }),
    [titleEl, actionsEl, hasCustomTitle],
  );

  return <TopbarSlotContext.Provider value={value}>{children}</TopbarSlotContext.Provider>;
}

export function useTopbarSlot() {
  return useContext(TopbarSlotContext);
}

export function TopbarTitlePortal({ children }: { children: ReactNode }) {
  const ctx = useTopbarSlot();
  const setHasCustomTitle = ctx?.setHasCustomTitle;

  useEffect(() => {
    if (!setHasCustomTitle) {
      return;
    }
    setHasCustomTitle(true);
    return () => setHasCustomTitle(false);
  }, [setHasCustomTitle]);

  if (!ctx?.titleEl) {
    return null;
  }
  return createPortal(children, ctx.titleEl);
}

export function TopbarActionsPortal({ children }: { children: ReactNode }) {
  const ctx = useTopbarSlot();
  if (!ctx?.actionsEl) {
    return null;
  }
  return createPortal(children, ctx.actionsEl);
}
