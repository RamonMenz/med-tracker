import { useState } from 'react';

import { addDays, instantOf } from '@/domain/schedule';
import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { describeDay, formatDay } from '@/lib/calendar';
import type { ExpectedDose, LocalDay, LocalTime } from '@/types/models';

/** "Quando você tomou?": no horário, agora ou em outro, que a pessoa informa. Nada vem preenchido. */
export function useTakenAtQuestion({ day, slotTime, scheduledFor }: ExpectedDose, onAnswer: (takenAt: Date | null) => void) {
  const [today, time] = useLocalNow().split('T') as [LocalDay, LocalTime];
  const isToday = day === today;
  const [isOther, setIsOther] = useState(false);
  const [otherDay, setOtherDay] = useState<LocalDay | null>(null);
  const [otherTime, setOtherTime] = useState<LocalTime | null>(null);
  const [errors, setErrors] = useState<{ day?: string; time?: string }>({});
  const label = (shownDay: LocalDay, shownTime: LocalTime) => (isToday ? shownTime : `${formatDay(shownDay)} às ${shownTime}`);

  function answerOther() {
    const chosenDay = isToday ? today : otherDay;
    if (chosenDay === null || otherTime === null) {
      setErrors({
        day: chosenDay === null ? 'Escolha o dia.' : undefined,
        time: otherTime === null ? 'Informe a hora.' : undefined,
      });
      return;
    }
    const takenAt = instantOf(chosenDay, otherTime, readTimeZone());
    if (takenAt > new Date()) setErrors({ time: 'Essa hora ainda não chegou.' });
    else onAnswer(takenAt);
  }

  return {
    onTimeLabel: `No horário (${label(day, slotTime)})`,
    nowLabel: `Agora (${label(today, time)})`,
    answerOnTime: () => onAnswer(scheduledFor),
    answerNow: () => onAnswer(null),
    other: isOther
      ? {
          /** Dose de um dia que passou: tomada nele ou, passando da meia-noite, no seguinte. */
          days: isToday ? null : [day, addDays(day, 1)].map((value) => ({ value, label: describeDay(value), isSelected: value === otherDay })),
          time: otherTime,
          errors,
          chooseDay: (value: LocalDay) => {
            setOtherDay(value);
            setErrors({});
          },
          chooseTime: (value: LocalTime | null) => {
            setOtherTime(value);
            setErrors({});
          },
          answer: answerOther,
        }
      : null,
    openOther: () => setIsOther(true),
  };
}
