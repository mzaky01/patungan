import { describe, expect, it } from 'vitest';
import { cleanNewBill, cleanPatch, cleanPicks, cleanProof, cleanScan } from './validate';

describe('cleanNewBill', () => {
  it('rejects a bill without a title or payee', () => {
    expect(cleanNewBill({ kind: 'iuran', amount: 1, members: ['a'], payee: { name: 'x' } })).toBe(
      'Judul tagihan wajib diisi.',
    );
    expect(cleanNewBill({ kind: 'iuran', title: 'Kas', amount: 1, members: ['a'] })).toBe(
      'Nama penerima uang wajib diisi.',
    );
  });

  it('normalises names, money and duplicates', () => {
    const bill = cleanNewBill({
      kind: 'iuran',
      title: '  Kas\n kelas ',
      amount: 'Rp20.000',
      payee: { name: 'Sari' },
      members: ['Rina', 'rina', ' Budi ', ''],
      dueDate: '2026-12-24',
    });
    expect(bill).toMatchObject({
      title: 'Kas kelas',
      amount: 20000,
      members: ['Rina', 'Budi'],
      dueDate: '2026-12-24',
    });
  });

  it('needs at least one item for a patungan', () => {
    expect(cleanNewBill({ kind: 'patungan', title: 'Makan', payee: { name: 'Zaky' }, items: [] })).toBe(
      'Isi minimal satu menu.',
    );
  });
});

describe('cleanPicks', () => {
  const items = [{ id: 'teh', name: 'Es Teh', price: 5000, qty: 2 }];
  it('drops unknown items and caps the quantity', () => {
    expect(
      cleanPicks(
        [
          { itemId: 'teh', qty: 9 },
          { itemId: 'kopi', qty: 1 },
        ],
        items,
      ),
    ).toEqual([{ itemId: 'teh', qty: 2 }]);
  });

  it('keeps only valid picks in a patch', () => {
    expect(
      cleanPatch({ picks: [{ memberId: 'a', picks: [{ itemId: 'teh', qty: 1 }] }] }, items).picks,
    ).toEqual([{ memberId: 'a', picks: [{ itemId: 'teh', qty: 1 }] }]);
  });
});

describe('reading model answers', () => {
  it('parses a receipt wrapped in a code block and ignores junk rows', () => {
    const scan = cleanScan(
      'Hasil:\n```json\n{"items":[{"name":"Es Teh","qty":"2","line_total":"10.000"},{"name":"","qty":1,"line_total":5}],"subtotal":10000,"tax":null,"discount":-1000,"total":9000}\n```',
    );
    expect(scan).toEqual({
      items: [{ name: 'Es Teh', qty: 2, lineTotal: 10000 }],
      subtotal: 10000,
      service: null,
      tax: null,
      discount: 1000,
      delivery: null,
      rounding: null,
      total: 9000,
    });
  });

  it('returns null when nothing is readable', () => {
    expect(cleanScan('maaf, saya tidak bisa membaca gambar ini')).toBeNull();
  });

  it('reads a transfer proof', () => {
    expect(
      cleanProof('{"amount":"Rp20.000","paid_at":"20 Des 2026 19:02","bank":"BRImo","reference":"123"}'),
    ).toEqual({
      amount: 20000,
      paidAt: '20 Des 2026 19:02',
      bank: 'BRImo',
      reference: '123',
    });
  });
});
