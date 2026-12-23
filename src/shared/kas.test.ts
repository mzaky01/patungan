import { describe, expect, it } from 'vitest';
import { cleanNewKas, cleanPastDate, summarize, todayWib, type Kas } from './kas';

const kas = (patch: Partial<Kas> = {}): Kas => ({
  id: 'kas',
  title: 'Kas',
  note: '',
  createdAt: '',
  updatedAt: '',
  payee: { name: 'Sari', bank: '', number: '', holder: '', hasQris: false },
  amount: 20_000,
  dueDay: 10,
  startMonth: '2026-01',
  members: ['a', 'b', 'c'].map((id) => ({ id, name: id, fromMonth: '2026-01' })),
  payments: [],
  expenses: [],
  closedMonth: null,
  settled: [],
  ...patch,
});

const pay = (memberId: string, amount: number) => ({
  id: `${memberId}-${amount}`,
  memberId,
  amount,
  date: '2026-01-05',
  method: 'tunai' as const,
});

const expense = (amount: number) => ({
  id: 'e',
  desc: 'Spanduk',
  date: '2026-02-01',
  amount,
  hasPhoto: false,
});

describe('tutup kas', () => {
  const closed = kas({
    closedMonth: '2026-03',
    payments: [pay('a', 80_000), pay('b', 60_000), pay('c', 20_000)],
    expenses: [expense(90_000)],
  });

  it('returns the surplus and keeps the debt', () => {
    const sum = summarize(closed, '2026-03-20');
    expect(sum.members.map((m) => m.balance)).toEqual([50_000, 30_000, -10_000]);
    expect(sum.members.map((m) => m.obligation)).toEqual([60_000, 60_000, 60_000]);
    expect(sum.cash).toBe(70_000);
    expect(sum.members.reduce((s, m) => s + m.balance, 0)).toBe(sum.cash);
  });

  it('stays the same when read months later', () => {
    expect(summarize(closed, '2026-09-01').members.map((m) => m.balance)).toEqual([50_000, 30_000, -10_000]);
  });

  it('never loses a rupiah to rounding', () => {
    const sum = summarize({ ...closed, expenses: [expense(100_000)] }, '2026-03-20');
    expect(sum.members.map((m) => m.expenseShare)).toEqual([33_334, 33_333, 33_333]);
    expect(sum.members.reduce((s, m) => s + m.balance, 0)).toBe(sum.cash);
  });

  it('charges a late joiner only for the months joined', () => {
    const sum = summarize(
      kas({
        closedMonth: '2026-03',
        members: [
          { id: 'a', name: 'a', fromMonth: '2026-01' },
          { id: 'b', name: 'b', fromMonth: '2026-03' },
        ],
        payments: [pay('a', 60_000), pay('b', 20_000)],
        expenses: [expense(40_000)],
      }),
      '2026-03-20',
    );
    expect(sum.members.map((m) => m.balance)).toEqual([30_000, 10_000]);
  });
});

describe('status bulanan', () => {
  it('fills the oldest month first and keeps the rest as prepaid', () => {
    const [a, b, c] = summarize(
      kas({ payments: [pay('a', 80_000), pay('b', 30_000)] }),
      '2026-03-15',
    ).members;
    expect(a.cells.map((x) => x.status)).toEqual(['lunas', 'lunas', 'lunas', 'muka']);
    expect(a.prepaidMonths).toBe(1);
    expect(b.cells.map((x) => [x.covered, x.status])).toEqual([
      [20_000, 'lunas'],
      [10_000, 'telat'],
      [0, 'telat'],
    ]);
    expect(b.arrears).toBe(30_000);
    expect(c.lateMonths).toBe(3);
  });

  it('is not late before the due day', () => {
    const [a] = summarize(kas(), '2026-02-10').members;
    expect(a.cells.map((x) => x.status)).toEqual(['telat', 'belum']);
    expect(a.arrears).toBe(20_000);
  });
});

describe('input', () => {
  const input = {
    title: 'Kas',
    amount: 'Rp20.000',
    dueDay: 10,
    startMonth: '2026-01',
    payee: { name: 'Sari' },
    members: ['A', 'a', ' B '],
  };

  it('normalises a new kas', () => {
    expect(cleanNewKas(input, '2026-03-01')).toMatchObject({ amount: 20000, members: ['A', 'B'] });
  });

  it('rejects a future start month and a bad due day', () => {
    expect(cleanNewKas({ ...input, startMonth: '2026-04' }, '2026-03-01')).toBe('Bulan mulai tidak valid.');
    expect(cleanNewKas({ ...input, dueDay: 31 }, '2026-03-01')).toBe(
      'Tanggal jatuh tempo harus 1 sampai 28.',
    );
  });

  it('rejects impossible or future dates', () => {
    expect(cleanPastDate('2026-02-30', '2026-03-01')).toBeNull();
    expect(cleanPastDate('2026-03-02', '2026-03-01')).toBeNull();
    expect(cleanPastDate('2026-03-01', '2026-03-01')).toBe('2026-03-01');
  });

  it('uses the Jakarta date', () => {
    expect(todayWib(new Date('2026-01-31T18:00:00Z'))).toBe('2026-02-01');
  });
});
