import { recentlyOpened, rememberOpened } from '@/features/reminders/recently-opened';

const REMINDER = { uid: 'pessoa', day: '2026-12-28', slotTime: '08:00' };

it('o aviso aberto só vale por dez segundos', () => {
  const clock = jest.spyOn(performance, 'now').mockReturnValue(1000);
  expect(recentlyOpened()).toBeNull();
  rememberOpened(REMINDER);
  clock.mockReturnValue(10_999);
  expect(recentlyOpened()).toBe(REMINDER);
  clock.mockReturnValue(11_000);
  expect(recentlyOpened()).toBeNull();
  clock.mockRestore();
});
