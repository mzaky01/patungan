const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export const formatRupiah = (value: number): string =>
  rupiah.format(Math.round(value)).replace(/\u00a0/g, ' ');

/** Mengubah teks seperti "25.000" atau "Rp25.000" menjadi 25000. */
export const parseRupiah = (text: string): number => {
  const digits = text.replace(/\D/g, '');
  return digits ? Math.min(100_000_000, Number(digits)) : 0;
};

export const formatThousands = (value: number): string =>
  value > 0 ? new Intl.NumberFormat('id-ID').format(value) : '';

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });
const timeFmt = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});

/** "2026-12-24" menjadi "24 Desember". */
export const formatDate = (iso: string): string => dateFmt.format(new Date(`${iso}T12:00:00+07:00`));

export const formatDateTime = (iso: string): string => `${timeFmt.format(new Date(iso))} WIB`;
