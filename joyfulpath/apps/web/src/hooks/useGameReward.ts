'use client';

import { useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import { useUser } from '@/hooks/useUser';

/**
 * Reports a finished game to the server. The server decides the reward (capped,
 * and paid at most once per game type per day) and the balance is re-read from
 * it afterwards, so nothing is ever granted or counted in the browser.
 */
export function useGameReward() {
  const { refresh } = useUser();

  return useCallback(
    async (gameType: string, score: number) => {
      try {
        const { session } = await apiClient.post('/games/start', { gameType });
        const result = await apiClient.post(`/games/${session.id}/end`, { finalScore: score });
        await refresh();
        return result as { xpAwarded: number; pointsAwarded: number };
      } catch {
        return null;
      }
    },
    [refresh],
  );
}
