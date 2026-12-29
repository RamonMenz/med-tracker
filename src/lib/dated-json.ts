/** Campos de data dos documentos. Em JSON, eles viram texto. */
const DATE_FIELDS = ['createdAt', 'updatedAt', 'scheduledFor', 'takenAt'];

/** `JSON.parse` que devolve as datas dos documentos como `Date`. */
export const parseDatedJson = (content: string): unknown =>
  JSON.parse(content, (name, value: unknown) =>
    DATE_FIELDS.includes(name) && typeof value === 'string' ? new Date(value) : value,
  );
