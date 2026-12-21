import { describe, expect, it } from 'vitest';
import { cleanScan } from '../shared/validate';
import { chargesFromScan, checkReceipt, fromParsed, parseAmount, parseReceipt } from './receipt';

describe('parseAmount', () => {
  it('reads common rupiah formats', () => {
    expect(parseAmount('25.000')).toBe(25000);
    expect(parseAmount('25,000')).toBe(25000);
    expect(parseAmount('Rp 125.500')).toBe(125500);
    expect(parseAmount('Rp25.000,00')).toBe(25000);
    expect(parseAmount('-10.000')).toBe(10000);
    expect(parseAmount('(5.000)')).toBe(5000);
    expect(parseAmount('18000')).toBe(18000);
  });
});

describe('parseReceipt', () => {
  it('reads a restaurant receipt with service, tax and totals', () => {
    const text = `
      RM SEDAP MALAM
      Jl. Sutomo No. 12, Medan
      Meja 7   Kasir: Rina
      ------------------------------
      Mie Aceh Kepiting     45.000
      2 Mie Aceh Daging     56.000
      Martabak Telur        32.000
      4 x Es Timun Serut    48.000
      ------------------------------
      Subtotal             181.000
      Service 5%             9.050
      PB1 10%               19.005
      Diskon               -10.000
      Total                199.055
      Tunai                200.000
      Kembali                  945
      Terima kasih
    `;
    const r = parseReceipt(text);
    expect(r.items).toEqual([
      { name: 'Mie Aceh Kepiting', qty: 1, price: 45000 },
      { name: 'Mie Aceh Daging', qty: 2, price: 28000 },
      { name: 'Martabak Telur', qty: 1, price: 32000 },
      { name: 'Es Timun Serut', qty: 4, price: 12000 },
    ]);
    expect(r).toMatchObject({ subtotal: 181000, service: 9050, tax: 19005, discount: 10000, total: 199055 });
  });

  it('joins a name line with the quantity line under it', () => {
    const text = `
      KOPI SUSU GULA AREN
        2 x 18.000          36.000
      ROTI BAKAR COKLAT
        1 x 22.000          22.000
      TOTAL                 58.000
    `;
    expect(parseReceipt(text).items).toEqual([
      { name: 'KOPI SUSU GULA AREN', qty: 2, price: 18000 },
      { name: 'ROTI BAKAR COKLAT', qty: 1, price: 22000 },
    ]);
  });

  it('handles unit price and line total on one line', () => {
    const r = parseReceipt('Nasi Goreng Spesial 2 @ 27.500 55.000\nTeh Manis 3 x 5.000 15.000');
    expect(r.items).toEqual([
      { name: 'Nasi Goreng Spesial', qty: 2, price: 27500 },
      { name: 'Teh Manis', qty: 3, price: 5000 },
    ]);
  });

  it('reads a delivery order screenshot', () => {
    const text = `
      Rincian pesanan
      1x Ayam Geprek Sambal Matah   Rp25.000
      2x Es Teh Jumbo               Rp16.000
      Subtotal                      Rp41.000
      Ongkos kirim                  Rp9.000
      Biaya layanan                 Rp2.000
      Diskon ongkir                -Rp9.000
      Total pembayaran              Rp43.000
      Dibayar dengan GoPay
    `;
    const r = parseReceipt(text);
    expect(r.items).toEqual([
      { name: 'Ayam Geprek Sambal Matah', qty: 1, price: 25000 },
      { name: 'Es Teh Jumbo', qty: 2, price: 8000 },
    ]);
    expect(r).toMatchObject({ subtotal: 41000, delivery: 9000, service: 2000, discount: 9000, total: 43000 });
  });

  it('tolerates common OCR slips in numbers', () => {
    const r = parseReceipt('Sate Padang 3O.OOO\nLontong 1S.000');
    expect(r.items[0]).toEqual({ name: 'Sate Padang', qty: 1, price: 30000 });
  });

  it('ignores header lines without prices', () => {
    const r = parseReceipt('WARUNG KITA\nJl. Merdeka 1\nTelp 0612345678\nNasi Uduk 12.000');
    expect(r.items).toEqual([{ name: 'Nasi Uduk', qty: 1, price: 12000 }]);
  });
});

describe('checkReceipt', () => {
  const scan = cleanScan(
    '```json\n{"items":[{"name":"Mie Aceh Kepiting","qty":1,"line_total":45000},{"name":"Mie Aceh Daging","qty":2,"line_total":56000},{"name":"Martabak Telur","qty":1,"line_total":32000},{"name":"Es Timun Serut","qty":4,"line_total":48000},{"name":"Kerupuk Emping","qty":1,"line_total":8000}],"subtotal":189000,"service":9450,"tax":19845,"discount":10000,"delivery":null,"rounding":null,"total":208295}\n```',
  )!;

  it('confirms items and charges against the printed totals', () => {
    expect(checkReceipt(scan.items, scan)).toEqual({
      itemsSum: 189000,
      subtotalOk: true,
      computedTotal: 208295,
      totalOk: true,
    });
  });

  it('flags a missing item', () => {
    const check = checkReceipt(scan.items.slice(1), scan);
    expect(check.subtotalOk).toBe(false);
    expect(check.totalOk).toBe(false);
  });

  it('folds cashier rounding into the charges', () => {
    expect(chargesFromScan({ ...scan, rounding: -295 })).toEqual({
      service: 9450,
      tax: 19845,
      discount: 10295,
      delivery: 0,
    });
  });

  it('reads text parsed on the phone into the same shape', () => {
    const r = fromParsed(parseReceipt('2 Es Teh   10.000\nTotal   10.000'));
    expect(r.items).toEqual([{ name: 'Es Teh', qty: 2, lineTotal: 10000 }]);
    expect(r.total).toBe(10000);
  });
});
