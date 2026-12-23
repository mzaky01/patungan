import { describe, expect, it } from 'vitest';
import { summarize, type Kas } from '../shared/kas';
import { kasMessage, kasReminder } from './kas';

const kas: Kas = {
  id: 'kas',
  title: 'Kas',
  note: '',
  createdAt: '',
  updatedAt: '',
  payee: { name: 'Sari', bank: 'BRI', number: '123', holder: '', hasQris: false },
  amount: 20_000,
  dueDay: 10,
  startMonth: '2026-01',
  members: [{ id: 'a', name: 'Rina', fromMonth: '2026-01' }],
  payments: [],
  expenses: [{ id: 'e', desc: 'Galon', date: '2026-01-02', amount: 15_000, hasPhoto: false }],
  closedMonth: null,
  settled: [],
};

describe('pesan kas', () => {
  it('names the late months while the kas runs', () => {
    const [rina] = summarize(kas, '2026-02-15').members;
    expect(kasReminder(kas, rina, 'link')).toContain('Januari 2026, Februari 2026: Rp 40.000');
  });

  it('asks only for the settlement after closing', () => {
    const closed = { ...kas, closedMonth: '2026-02' };
    const sum = summarize(closed, '2026-02-15');
    expect(kasReminder(closed, sum.members[0], 'link')).toContain('masih kurang Rp 15.000');
    expect(kasMessage(closed, sum, 'link')).toContain('- Rina: Masih kurang Rp 15.000');
  });
});
