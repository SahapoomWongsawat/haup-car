'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type HeaderMenuContextValue = { activeMenu: string | null; toggleMenu: (id: string) => void; closeMenu: () => void };
const HeaderMenuContext = createContext<HeaderMenuContextValue | null>(null);

export function HeaderMenuProvider({ children }: { children: ReactNode }) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const toggleMenu = useCallback((id: string) => setActiveMenu((current) => current === id ? null : id), []);
  const closeMenu = useCallback(() => setActiveMenu(null), []);
  const value = useMemo(() => ({ activeMenu, toggleMenu, closeMenu }), [activeMenu, toggleMenu, closeMenu]);
  return <HeaderMenuContext.Provider value={value}>{children}</HeaderMenuContext.Provider>;
}

export function useHeaderMenu() {
  const context = useContext(HeaderMenuContext);
  if (!context) throw new Error('Header menu controls must be inside HeaderMenuProvider');
  return context;
}
