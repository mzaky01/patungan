import { describe, expect, it } from 'vitest';
import { roundPreservingSum, splitBill, type Charges, type Item, type Person } from './split';

const people: Person[] = [
  { id: 'a', name: 'Andi' },
  { id: 'b', name: 'Bela' },
  { id: 'c', name: 'Caca' },
];

const noCharges: Charges = { servicePct: 0, taxPct: 0, discount: 0, delivery: 0 };

const item = (id: string, price: number, sharedBy: string[] = [], qty = 1): Item => ({
  id,
  name: id,
  price,
  qty,
  sharedBy,
});

const totalsOf = (result: ReturnType<typeof splitBill>) =>
  Object.fromEntries(result.shares.map((s) => [s.person.id, s.total]));

describe('roundPreservingSum', () => {
  it('keeps the rounded parts equal to the target', () => {
    expect(roundPreservingSum([3333.33, 3333.33, 3333.34], 10000)).toEqual([3333, 3333, 3334]);
    expect(roundPreservingSum([1.5, 1.5], 3)).toEqual([2, 1]);
  });
});

describe('splitBill', () => {
  it('charges each person for their own items', () => {
    const result = splitBill(people, [item('nasi', 20000, ['a']), item('mie', 25000, ['b'])], noCharges);
    expect(totalsOf(result)).toEqual({ a: 20000, b: 25000, c: 0 });
  });

  it('splits an unassigned item across everyone', () => {
    const result = splitBill(people, [item('pizza', 100000)], noCharges);
    expect(result.shares.map((s) => s.total)).toEqual([33334, 33333, 33333]);
    expect(result.shares.reduce((sum, s) => sum + s.total, 0)).toBe(100000);
  });

  it('multiplies price by quantity', () => {
    const result = splitBill(people, [item('teh', 5000, ['c'], 3)], noCharges);
    expect(totalsOf(result).c).toBe(15000);
  });

  it('applies tax on top of service charge', () => {
    const result = splitBill(people, [item('menu', 100000, ['a'])], {
      ...noCharges,
      servicePct: 5,
      taxPct: 10,
    });
    expect(result.service).toBe(5000);
    expect(result.tax).toBe(10500);
    expect(result.total).toBe(115500);
    expect(totalsOf(result).a).toBe(115500);
  });

  it('spreads discount by share and delivery evenly', () => {
    const result = splitBill(people, [item('x', 60000, ['a']), item('y', 30000, ['b'])], {
      ...noCharges,
      discount: 9000,
      delivery: 15000,
    });
    expect(totalsOf(result)).toEqual({ a: 54000 + 5000, b: 27000 + 5000, c: 5000 });
    expect(result.total).toBe(96000);
  });

  it('never lets discount push the bill below zero', () => {
    const result = splitBill(people, [item('x', 10000)], { ...noCharges, discount: 50000 });
    expect(result.total).toBe(0);
    expect(result.shares.every((s) => s.total === 0)).toBe(true);
  });

  it('ignores sharers who were removed', () => {
    const result = splitBill(people, [item('x', 30000, ['ghost'])], noCharges);
    expect(result.shares.map((s) => s.total)).toEqual([10000, 10000, 10000]);
  });

  it('keeps per-person totals equal to the grand total', () => {
    const result = splitBill(
      people,
      [item('a1', 17900, ['a', 'b']), item('b1', 23450, ['b', 'c']), item('c1', 9999)],
      { servicePct: 5.5, taxPct: 11, discount: 3333, delivery: 7777 },
    );
    expect(result.shares.reduce((sum, s) => sum + s.total, 0)).toBe(result.total);
    for (const share of result.shares) {
      expect(share.itemsTotal + share.extras).toBe(share.total);
    }
  });
});
