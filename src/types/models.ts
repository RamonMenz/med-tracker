/** Hora do relógio de parede, sem fuso: viajar não muda a identidade de uma dose. */
export type LocalDay = string; // AAAA-MM-DD
export type LocalTime = string; // HH:mm
export type LocalDateTime = string; // AAAA-MM-DDTHH:mm

export type UserProfile = {
  createdAt: Date;
  updatedAt: Date;
  /** `null` até a pessoa aceitar. */
  privacyConsent: { version: string; acceptedAt: Date } | null;
};

export type Medication = {
  id: string;
  name: string;
  note: string | null;
  /** `deleting` recusa agenda e dose novas e não volta atrás. */
  status: 'active' | 'deleting';
  createdAt: Date;
  updatedAt: Date;
};

export type MedicationInput = Pick<Medication, 'name' | 'note' | 'status'>;

export type ScheduleKind = 'fixed' | 'interval' | 'asNeeded' | 'stopped';

/** Uma versão da agenda. Nunca é editada: mudar a agenda cria outra. */
export type Schedule = {
  id: string;
  medicationId: string;
  kind: ScheduleKind;
  doseLabel: string;
  /** Vazia em `asNeeded` e `stopped`. */
  times: LocalTime[];
  /** 1 é domingo; `null` é todos os dias. */
  weekdays: number[] | null;
  /** Só para mostrar "a cada 8 horas"; os horários estão em `times`. */
  intervalHours: number | null;
  effectiveFrom: LocalDateTime;
  /** Último dia, inclusive; `null` é uso contínuo. */
  endDate: LocalDay | null;
  createdAt: Date;
};

export type ScheduleInput = Omit<Schedule, 'id' | 'createdAt'>;

/** Dose que a agenda diz que existe. É calculada, nunca gravada. */
export type ExpectedDose = {
  /** O mesmo identificador da dose registrada. */
  id: string;
  medicationId: string;
  doseLabel: string;
  day: LocalDay;
  slotTime: LocalTime;
  scheduledFor: Date;
};

/** Dose registrada pela pessoa. */
export type Dose = {
  id: string;
  medicationId: string;
  /** Nome e quantidade no momento do registro. */
  medicationName: string;
  doseLabel: string;
  day: LocalDay;
  /** `null` na dose "se necessário", assim como `scheduledFor`. */
  slotTime: LocalTime | null;
  scheduledFor: Date | null;
  status: 'taken' | 'skipped';
  takenAt: Date | null;
  timeZone: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DoseInput = Omit<Dose, 'createdAt' | 'updatedAt'>;
