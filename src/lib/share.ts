import { formatRupiah } from './format';
import type { SplitResult } from './split';

export function buildMessage(result: SplitResult, title: string, payerId: string | null): string {
  const payer = result.shares.find((s) => s.person.id === payerId)?.person;
  const lines = [`*${title.trim() || 'Patungan'}*`, `Total: ${formatRupiah(result.total)}`, ''];

  for (const share of result.shares) {
    if (payer && share.person.id === payer.id) continue;
    lines.push(`- ${share.person.name}: ${formatRupiah(share.total)}`);
  }

  if (payer) {
    lines.push(
      '',
      `Transfer ke ${payer.name} ya. Bagian ${payer.name} sendiri ${formatRupiah(
        result.shares.find((s) => s.person.id === payer.id)?.total ?? 0,
      )}.`,
    );
  }

  return lines.join('\n');
}

export const whatsappUrl = (message: string): string => `https://wa.me/?text=${encodeURIComponent(message)}`;
