import type { Kas, KasSummary, MemberSummary } from '../shared/kas';
import { formatMonth, formatRupiah } from './format';

const payTo = ({ payee }: Kas) => {
  const account = [payee.bank, payee.number].filter(Boolean).join(' ');
  if (account) return `${account} a.n. ${payee.holder || payee.name}`;
  return payee.hasQris ? 'QRIS di link' : payee.name;
};

export function standing(m: MemberSummary): string {
  if (m.arrears > 0) return `Telat ${m.lateMonths} bulan · ${formatRupiah(m.arrears)}`;
  if (m.prepaidMonths > 0) return `Sudah bayar ${m.prepaidMonths} bulan di muka`;
  const open = m.cells.find((c) => c.status === 'belum');
  return open ? 'Bulan ini belum jatuh tempo' : 'Lunas';
}

export const result = (balance: number): string =>
  balance > 0
    ? `Dapat kembali ${formatRupiah(balance)}`
    : balance < 0
      ? `Masih kurang ${formatRupiah(-balance)}`
      : 'Pas';

export function kasMessage(kas: Kas, sum: KasSummary, link: string): string {
  if (kas.closedMonth) {
    return [
      `*${kas.title}* ditutup sampai ${formatMonth(kas.closedMonth)}.`,
      `Terkumpul ${formatRupiah(sum.collected)}, terpakai ${formatRupiah(sum.spent)}, sisa ${formatRupiah(sum.cash)}.`,
      '',
      ...sum.members.map((m) => `- ${m.member.name}: ${result(m.balance)}`),
      '',
      'Rincian dan daftar pengeluaran:',
      link,
    ].join('\n');
  }
  const late = sum.members.filter((m) => m.arrears > 0);
  return [
    `*${kas.title}* ${formatMonth(sum.month)}`,
    `Iuran ${formatRupiah(kas.amount)} per bulan, paling lambat tanggal ${kas.dueDay}.`,
    `Kas sekarang ${formatRupiah(sum.cash)}.`,
    ...(late.length
      ? ['', 'Yang masih telat:', ...late.map((m) => `- ${m.member.name} ${formatRupiah(m.arrears)}`)]
      : []),
    '',
    `Transfer ke ${payTo(kas)}. Status bayar dan pengeluaran ada di sini:`,
    link,
  ].join('\n');
}

export function kasReminder(kas: Kas, m: MemberSummary, link: string): string {
  const months = m.cells.filter((c) => c.status === 'telat').map((c) => formatMonth(c.month));
  const what = kas.closedMonth
    ? `kas *${kas.title}* sudah ditutup, bagianmu masih kurang ${formatRupiah(-m.balance)}`
    : `mau ngingetin kas *${kas.title}* ${months.join(', ')}: ${formatRupiah(m.arrears)}`;
  return [
    `Halo ${m.member.name}, ${what}.`,
    `Bisa transfer ke ${payTo(kas)}. Catatannya ada di sini:`,
    link,
    'Kalau sudah bayar, abaikan pesan ini ya. Makasih!',
  ].join('\n');
}
