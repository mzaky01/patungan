import { useState } from 'react';
import type { Charges } from '../shared/model';
import { formatRupiah } from '../lib/format';
import { MoneyInput } from './MoneyInput';

interface Props {
  charges: Charges;
  subtotal: number;
  onChange: (charges: Charges) => void;
  optional?: boolean;
}

const pct = (base: number, rate: number) => Math.round((base * rate) / 100);

export function ChargesEditor({ charges, subtotal, onChange, optional = false }: Props) {
  const hasAny = Object.values(charges).some((v) => v > 0);
  const [open, setOpen] = useState(!optional || hasAny);
  const set = (key: keyof Charges, value: number) => onChange({ ...charges, [key]: value });

  if (!open)
    return (
      <div className="charges">
        <p className="hint">Kalau tidak ada pajak, servis, diskon, atau ongkir, bagian ini bisa dilewati.</p>
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(true)}>
          Tambah pajak, servis, diskon, atau ongkir
        </button>
      </div>
    );

  return (
    <div className="charges">
      <div className="charges__grid">
        <div className="field">
          <label htmlFor="ch-service">Servis</label>
          <MoneyInput id="ch-service" value={charges.service} onChange={(v) => set('service', v)} />
          <div className="quick">
            {[5, 10].map((r) => (
              <button
                key={r}
                type="button"
                className="chip-btn"
                onClick={() => set('service', pct(subtotal, r))}
              >
                {r}% dari menu
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="ch-tax">Pajak restoran</label>
          <MoneyInput id="ch-tax" value={charges.tax} onChange={(v) => set('tax', v)} />
          <div className="quick">
            <button
              type="button"
              className="chip-btn"
              onClick={() => set('tax', pct(subtotal + charges.service, 10))}
            >
              10% dari menu + servis
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="ch-discount">Diskon atau promo</label>
          <MoneyInput id="ch-discount" value={charges.discount} onChange={(v) => set('discount', v)} />
        </div>
        <div className="field">
          <label htmlFor="ch-delivery">Ongkir</label>
          <MoneyInput id="ch-delivery" value={charges.delivery} onChange={(v) => set('delivery', v)} />
        </div>
      </div>
      <p className="hint">
        Pajak restoran paling tinggi 10%, tarifnya ditetapkan perda masing-masing daerah. Servis, pajak, dan
        diskon dibagi sesuai besar pesanan, ongkir dibagi ke yang ikut pesan.
        {subtotal > 0 && ` Harga menu sekarang ${formatRupiah(subtotal)}.`}
      </p>
    </div>
  );
}
