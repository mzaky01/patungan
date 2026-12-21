import type { Bill, Member } from '../shared/model';
import { formatDate, formatRupiah } from './format';
import { amountsDue, splitBill } from './split';

export const whatsappUrl = (message: string): string => `https://wa.me/?text=${encodeURIComponent(message)}`;

const payTo = (bill: Bill) => {
  const { bank, number, holder, name, hasQris } = bill.payee;
  const account = [bank, number].filter(Boolean).join(' ');
  if (account) return `${account} a.n. ${holder || name}${hasQris ? ' (QRIS juga ada di link)' : ''}`;
  return hasQris ? 'QRIS di link' : name;
};

/** Pesan pertama ke grup: link untuk memilih menu atau membayar iuran. */
export function inviteMessage(bill: Bill, link: string): string {
  if (bill.kind === 'iuran') {
    const due = bill.dueDate ? `, paling lambat ${formatDate(bill.dueDate)}` : '';
    return [
      `*${bill.title}*`,
      `Iuran ${formatRupiah(bill.amount)} per orang${due}.`,
      `Transfer ke ${payTo(bill)}, lalu pilih namamu dan unggah bukti di link ini:`,
      link,
      bill.note ? `\n${bill.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  const r = splitBill(bill);
  const lines = [`*${bill.title}*`, `Total ${formatRupiah(r.total)}, ditalangin ${bill.payee.name}.`];
  if (bill.options.mode === 'rata') {
    const each = r.shares.find((s) => !s.member.isPayee && s.due > 0)?.due ?? 0;
    lines.push(`Dibagi rata, ${formatRupiah(each)} per orang. Cek bagianmu dan cara bayarnya di sini:`);
  } else {
    lines.push(
      'Buka link ini, pilih namamu, lalu centang menu yang kamu pesan. Bagianmu langsung kelihatan:',
    );
  }
  lines.push(link);
  return lines.join('\n');
}

/** Rekap untuk grup: siapa yang sudah dan belum bayar. */
export function statusMessage(bill: Bill, link: string): string {
  const due = amountsDue(bill);
  const owing = bill.members.filter((m) => !m.isPayee && (due.get(m.id) ?? 0) > 0);
  const paid = owing.filter((m) => m.status === 'lunas');
  const waiting = owing.filter((m) => m.status === 'menunggu');
  const unpaid = owing.filter((m) => m.status === 'belum');
  const list = (ms: Member[]) => ms.map((m) => `- ${m.name} ${formatRupiah(due.get(m.id) ?? 0)}`).join('\n');
  const lines = [`*${bill.title}*`, `Sudah lunas ${paid.length} dari ${owing.length} orang.`];
  if (unpaid.length) lines.push('', 'Belum bayar:', list(unpaid));
  if (waiting.length) lines.push('', 'Sudah kirim, tinggal dicek:', list(waiting));
  if (unpaid.length) lines.push('', `Bayar lewat link ini ya, makasih:`, link);
  else lines.push('', 'Makasih semuanya!');
  return lines.join('\n');
}

/** Pengingat japri yang sopan untuk satu orang. */
export function reminderMessage(bill: Bill, member: Member, link: string): string {
  const amount = amountsDue(bill).get(member.id) ?? 0;
  const what =
    bill.kind === 'iuran'
      ? `iuran *${bill.title}* sebesar ${formatRupiah(amount)}${bill.dueDate ? ` (paling lambat ${formatDate(bill.dueDate)})` : ''}`
      : `bagianmu di *${bill.title}* ${formatRupiah(amount)}`;
  const items =
    bill.kind === 'patungan' && bill.options.mode === 'menu'
      ? splitBill(bill)
          .shares.find((s) => s.member.id === member.id)
          ?.lines.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ''}${l.name}`)
          .join(', ')
      : '';
  return [
    `Halo ${member.name}, mau ngingetin ${what}${items ? ` (${items})` : ''}.`,
    `Bisa transfer ke ${payTo(bill)}. Rincian dan tombol "sudah transfer" ada di sini:`,
    link,
    'Kalau sudah bayar, abaikan pesan ini ya. Makasih!',
  ].join('\n');
}
