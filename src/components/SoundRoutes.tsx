import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { playRouteTurn, warmPageTurns } from '../services/sounds';

/** Page-turn sound when the reader moves between tabs and screens. */
export function SoundRoutes() {
  const path = usePathname();
  const first = useRef(true);

  useEffect(() => {
    // After the first screen is up, so the page turns do not compete with it for the network.
    const timer = setTimeout(warmPageTurns, 1500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (path.includes('/entry')) return;
    playRouteTurn();
  }, [path]);

  return null;
}
