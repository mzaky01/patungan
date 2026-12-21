import { describe, expect, it } from 'vitest';
import type { Bill, Member } from '../shared/model';
import { amountsDue, progressOf, roundPreservingSum, splitBill } from './split';

const member = (id: string, patch: Partial<Member> = {}): Member => ({
  id,
  name: id,
  isPayee: false,
  claimed: false,
  picked: true,
  picks: [],
  status: 'belum',
  method: null,
  claimedPaidAt: null,
  confirmedAt: null,
  proof: null,
  note: null,
  ...patch,
});

const bill = (patch: Partial<Bill> = {}): Bill => ({
  id: 'abcdefghij',
  kind: 'patungan',
  title: 'Makan',
  note: '',
  createdAt: '',
  updatedAt: '',
  payee: { name: 'Zaky', bank: 'BRI', number: '1', holder: 'Zaky', hasQris: false },
  items: [
    { id: 'mie', name: 'Mie Aceh', price: 30000, qty: 1 },
    { id: 'teh', name: 'Es Teh', price: 5000, qty: 3 },
  ],
  charges: { service: 0, tax: 0, discount: 0, delivery: 0 },
  options: { mode: 'menu', roundTo: 0, treated: [] },
  amount: 0,
  dueDate: null,
  members: [
    member('zaky', { isPayee: true, status: 'lunas', picks: [{ itemId: 'teh', qty: 1 }] }),
    member('rina', {
      picks: [
        { itemId: 'mie', qty: 1 },
        { itemId: 'teh', qty: 1 },
      ],
    }),
    member('budi', { picks: [{ itemId: 'teh', qty: 1 }] }),
  ],
  ...patch,
});

const totals = (b: Bill) => Object.fromEntries(splitBill(b).shares.map((s) => [s.member.id, s.total]));
const dues = (b: Bill) => Object.fromEntries(splitBill(b).shares.map((s) => [s.member.id, s.due]));

describe('roundPreservingSum', () => {
  it('keeps the sum equal to the target', () => {
    const r = roundPreservingSum([10.4, 10.3, 10.3], 31);
    expect(r.reduce((a, b) => a + b)).toBe(31);
    expect(r).toEqual([11, 10, 10]);
  });

  it('can also round down when the parts overshoot', () => {
    expect(roundPreservingSum([10.6, 10.6], 21)).toEqual([11, 10]);
  });
});

describe('splitBill per menu', () => {
  it('charges each person for what they picked', () => {
    expect(totals(bill())).toEqual({ zaky: 5000, rina: 35000, budi: 5000 });
  });

  it('the payee never owes themselves money', () => {
    expect(dues(bill())).toEqual({ zaky: 0, rina: 35000, budi: 5000 });
  });

  it('splits a single item between everyone who picked it', () => {
    const b = bill();
    b.members[2].picks = [
      { itemId: 'mie', qty: 1 },
      { itemId: 'teh', qty: 1 },
    ];
    expect(totals(b)).toEqual({ zaky: 5000, rina: 20000, budi: 20000 });
  });

  it('leaves unpicked portions with the payee and lists them', () => {
    const b = bill();
    b.members[2].picks = [];
    const r = splitBill(b);
    expect(r.unassigned).toEqual([{ itemId: 'teh', name: 'Es Teh', qty: 1, amount: 5000 }]);
    expect(totals(b)).toEqual({ zaky: 10000, rina: 35000, budi: 0 });
  });

  it('spreads service, tax and discount by order size, and keeps the receipt total', () => {
    const b = bill({ charges: { service: 2250, tax: 4725, discount: 4500, delivery: 0 } });
    const r = splitBill(b);
    expect(r.total).toBe(47475);
    expect(r.shares.reduce((sum, s) => sum + s.total, 0)).toBe(r.total);
    expect(totals(b)).toEqual({ zaky: 5275, rina: 36925, budi: 5275 });
  });

  it('charges delivery only to people who ordered', () => {
    const b = bill({ charges: { service: 0, tax: 0, discount: 0, delivery: 10000 } });
    b.members.push(member('dewi'));
    const t = totals(b);
    expect(t.dewi).toBe(0);
    expect(t.zaky + t.rina + t.budi).toBe(55000);
    expect(Math.abs(t.rina - 38333)).toBeLessThanOrEqual(1);
    expect(Math.abs(t.budi - 8333)).toBeLessThanOrEqual(1);
  });

  it('shares a treated person among the others', () => {
    const b = bill({ options: { mode: 'menu', roundTo: 0, treated: ['rina'] } });
    const r = splitBill(b);
    expect(totals(b)).toEqual({ zaky: 22500, rina: 0, budi: 22500 });
    expect(r.shares.find((s) => s.member.id === 'rina')?.treated).toBe(true);
  });

  it('rounds dues up and leaves the difference with the payee', () => {
    const b = bill({ charges: { service: 0, tax: 3333, discount: 0, delivery: 0 } });
    b.options.roundTo = 1000;
    const r = splitBill(b);
    expect(r.shares.map((s) => s.due)).toEqual([0, 38000, 6000]);
    for (const s of r.shares) if (s.due) expect(s.due % 1000).toBe(0);
    expect(r.shares.reduce((sum, s) => sum + s.total, 0)).toBe(r.total);
  });

  it('caps a picked quantity at the quantity on the receipt', () => {
    const b = bill();
    b.members[1].picks = [{ itemId: 'teh', qty: 3 }];
    b.members[2].picks = [{ itemId: 'teh', qty: 3 }];
    b.members[0].picks = [{ itemId: 'mie', qty: 1 }];
    expect(totals(b)).toEqual({ zaky: 30000, rina: 7500, budi: 7500 });
  });
});

describe('splitBill bagi rata', () => {
  it('divides the whole total equally', () => {
    const b = bill({ options: { mode: 'rata', roundTo: 0, treated: [] } });
    expect(totals(b)).toEqual({ zaky: 15000, rina: 15000, budi: 15000 });
  });

  it('keeps the total exact when it does not divide evenly', () => {
    const b = bill({
      options: { mode: 'rata', roundTo: 0, treated: [] },
      charges: { service: 1, tax: 0, discount: 0, delivery: 0 },
    });
    const r = splitBill(b);
    expect(r.shares.reduce((sum, s) => sum + s.total, 0)).toBe(45001);
  });
});

describe('payment progress', () => {
  it('counts only people who owe money', () => {
    const b = bill();
    b.members[1].status = 'lunas';
    b.members[2].status = 'menunggu';
    expect(progressOf(b)).toEqual({
      collected: 35000,
      expected: 40000,
      paidCount: 1,
      payingCount: 2,
      waiting: 1,
    });
  });

  it('uses the fixed amount for iuran', () => {
    const b = bill({
      kind: 'iuran',
      amount: 20000,
      members: [member('a'), member('b', { status: 'lunas' })],
    });
    expect([...amountsDue(b).values()]).toEqual([20000, 20000]);
    expect(progressOf(b)).toMatchObject({ collected: 20000, expected: 40000, paidCount: 1 });
  });
});
