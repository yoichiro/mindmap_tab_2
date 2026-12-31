import { useEffect, useLayoutEffect } from 'react';

// The server renderer (used by the tests) warns about layout effects.
export const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
