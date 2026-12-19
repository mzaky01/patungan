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
  return digits ? Number(digits) : 0;
};

export const formatThousands = (value: number): string =>
  value > 0 ? new Intl.NumberFormat('id-ID').format(value) : '';
