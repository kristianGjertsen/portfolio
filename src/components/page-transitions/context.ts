import { createContext } from 'react';

export const PageTransitionContext = createContext<{ startIntro: () => void } | null>(null);
