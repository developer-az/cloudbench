import { createContext, useContext } from 'react';
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';

export interface ExhibitNav {
  /** Moves to a hash inside the exhibit: pushes history, scrolls smoothly and opens the matching chapter. */
  navigate: (hash: string) => void;
}

const fallback: ExhibitNav = {
  navigate: (hash) => {
    window.location.hash = hash;
  },
};

export const ExhibitNavContext = createContext<ExhibitNav>(fallback);

export const useExhibitNav = (): ExhibitNav => useContext(ExhibitNavContext);

/**
 * An in-page exhibit link. It keeps a real `href` so it can be copied or opened in a new tab, but a plain
 * click stays inside the exhibit with a smooth scroll instead of a jump.
 */
export function ExhibitLink({
  hash,
  children,
  onClick,
  ...rest
}: { hash: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const { navigate } = useExhibitNav();
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(hash);
  };
  return (
    <a {...rest} href={hash} onClick={handle}>
      {children}
    </a>
  );
}
