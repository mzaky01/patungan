import type { Charges } from '../shared/model';
import { formatRupiah } from '../lib/format';
import { chargesTotal } from '../lib/split';
import { Notice } from './ui';

interface Props {
  charges: Charges;
  subtotal: number;
  printedTotal: number | null;
  onEdit: () => void;
}

export function ChargesSummary({ charges, subtotal, printedTotal, onEdit }: Props) {
  const total = chargesTotal(subtotal, charges);
  const rows: [string, number][] = [
    ['Menu', subtotal],
    ['Servis', charges.service],
    ['Pajak', charges.tax],
    ['Diskon', -charges.discount],
    ['Ongkir', charges.delivery],
  ];

  return (
    <div className="sum-box">
      <dl className="sum-box__list">
        {rows
          .filter(([label, value]) => label === 'Menu' || value !== 0)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="mono">{value < 0 ? `−${formatRupiah(-value)}` : formatRupiah(value)}</dd>
            </div>
          ))}
        <div className="sum-box__total">
          <dt>Total</dt>
          <dd className="mono">{formatRupiah(total)}</dd>
        </div>
      </dl>
      {printedTotal !== null &&
        (Math.abs(printedTotal - total) <= 100 ? (
          <Notice tone="ok">Sama dengan total di struk.</Notice>
        ) : (
          <Notice tone="warn">
            Total di struk {formatRupiah(printedTotal)}, hitungan sekarang {formatRupiah(total)}. Cek menu
            atau biayanya.
          </Notice>
        ))}
      <button type="button" className="link-btn" onClick={onEdit}>
        Ubah pajak, servis, diskon, atau ongkir
      </button>
    </div>
  );
}
