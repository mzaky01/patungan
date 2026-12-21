import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  addEventListener('popstate', onChange);
  return () => removeEventListener('popstate', onChange);
};

export const useLocation = () => useSyncExternalStore(subscribe, () => location.pathname + location.hash);

export function navigate(to: string, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  if (!replace) scrollTo({ top: 0 });
}

export const absolute = (path: string) => new URL(path, location.origin).href;
