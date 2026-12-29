import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { LocalDateTime } from '@/types/models';

/** Hora do relógio do aparelho, sem fuso, até o minuto. */
export const readLocalNow = (): LocalDateTime => DateTime.local().toFormat("yyyy-MM-dd'T'HH:mm");

/** Fuso do aparelho, como `America/Sao_Paulo`. */
export const readTimeZone = (): string => DateTime.local().zoneName;

const CHECK_INTERVAL_MS = 10_000;

/** A hora atual, para a tela trocar de dia e de situação sem ser reaberta. */
export function useLocalNow(): LocalDateTime {
  const [now, setNow] = useState(readLocalNow);

  useEffect(() => {
    // O mesmo minuto é o mesmo texto: a tela só é refeita quando ele muda.
    const update = () => setNow(readLocalNow());
    const timer = setInterval(update, CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  return now;
}
