import { ViewTransition } from 'react';

/** A template re-mounts on every navigation, so each admin page fades in softly instead of snapping. */
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      {children}
    </ViewTransition>
  );
}
