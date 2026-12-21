import { describe, expect, it } from 'vitest';
import type { Bill, Member } from '../shared/model';
import { inviteMessage, reminderMessage, statusMessage, whatsappUrl } from './wa';

const m = (id: string, patch: Partial<Member> = {}): Member => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  isPayee: false,
  claimed: false,
  picked: false,
  picks: [],
  status: 'belum',
  method: null,
  claimedPaidAt: null,
  confirmedAt: null,
  proof: null,
  note: null,
  ...patch,
});

const iuran: Bill = {
  id: 'abcdefghij',
  kind: 'iuran',
  title: 'Kas kelas Desember',
  note: '',
  createdAt: '',
  updatedAt: '',
  payee: { name: 'Sari', bank: 'BRI', number: '0123', holder: 'Sari Lestari', hasQris: true },
  items: [],
  charges: { service: 0, tax: 0, discount: 0, delivery: 0 },
  options: { mode: 'menu', roundTo: 0, treated: [] },
  amount: 20000,
  dueDate: '2026-12-24',
  members: [m('rina', { status: 'lunas' }), m('budi'), m('dewi', { status: 'menunggu' })],
};

describe('pesan WhatsApp', () => {
  it('invites the group with the amount, deadline and account', () => {
    const msg = inviteMessage(iuran, 'https://x/t/abcdefghij');
    expect(msg).toContain('Rp 20.000 per orang, paling lambat 24 Desember');
    expect(msg).toContain('BRI 0123 a.n. Sari Lestari (QRIS juga ada di link)');
    expect(msg).toContain('https://x/t/abcdefghij');
  });

  it('lists who still owes money without shaming anyone by name twice', () => {
    const msg = statusMessage(iuran, 'L');
    expect(msg).toContain('Sudah lunas 1 dari 3 orang.');
    expect(msg).toContain('Belum bayar:\n- Budi Rp 20.000');
    expect(msg).toContain('Sudah kirim, tinggal dicek:\n- Dewi Rp 20.000');
    expect(msg).not.toContain('Rina');
  });

  it('writes a polite personal reminder', () => {
    const msg = reminderMessage(iuran, iuran.members[1], 'L');
    expect(msg).toMatch(/^Halo Budi, mau ngingetin iuran \*Kas kelas Desember\* sebesar Rp 20\.000/);
    expect(msg).toContain('Kalau sudah bayar, abaikan pesan ini ya.');
  });

  it('lists the items a friend picked in a patungan reminder', () => {
    const bill: Bill = {
      ...iuran,
      kind: 'patungan',
      title: 'Makan',
      amount: 0,
      dueDate: null,
      items: [{ id: 'teh', name: 'Es Teh', price: 5000, qty: 2 }],
      members: [m('sari', { isPayee: true }), m('budi', { picks: [{ itemId: 'teh', qty: 2 }] })],
    };
    expect(reminderMessage(bill, bill.members[1], 'L')).toContain(
      'bagianmu di *Makan* Rp 10.000 (2× Es Teh)',
    );
  });

  it('encodes the message for wa.me', () => {
    expect(whatsappUrl('a b\nc')).toBe('https://wa.me/?text=a%20b%0Ac');
  });
});
