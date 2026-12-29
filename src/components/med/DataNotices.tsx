import { Feedback } from '@/components/ui/Feedback';
import { useDataNotices } from '@/features/doses/useDataNotices';

/** Fica sempre abaixo das doses: aparece e some sozinho, e em cima mudaria os botões de lugar na hora do toque. */
export const DataNotices = () => useDataNotices().map((message) => <Feedback key={message} tone="notice" message={message} />);
