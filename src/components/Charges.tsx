import type { Charges as ChargesValue } from '../lib/split';
import { MoneyInput } from './MoneyInput';

interface Props {
  charges: ChargesValue;
  onChange: (charges: ChargesValue) => void;
}

const SERVICE_PRESETS = [0, 5, 10];
const TAX_PRESETS = [0, 10, 11];

export function Charges({ charges, onChange }: Props) {
  const set = <K extends keyof ChargesValue>(key: K, value: ChargesValue[K]) =>
    onChange({ ...charges, [key]: value });

  return (
    <section className="card" aria-labelledby="charges-title">
      <header className="card__head">
        <span className="step">3</span>
        <h2 id="charges-title">Biaya tambahan</h2>
      </header>

      <fieldset className="presets">
        <legend>Servis</legend>
        {SERVICE_PRESETS.map((pct) => (
          <button
            key={pct}
            type="button"
            className="preset"
            aria-pressed={charges.servicePct === pct}
            onClick={() => set('servicePct', pct)}
          >
            {pct === 0 ? 'Tidak ada' : `${pct}%`}
          </button>
        ))}
      </fieldset>

      <fieldset className="presets">
        <legend>Pajak</legend>
        {TAX_PRESETS.map((pct) => (
          <button
            key={pct}
            type="button"
            className="preset"
            aria-pressed={charges.taxPct === pct}
            onClick={() => set('taxPct', pct)}
          >
            {pct === 0 ? 'Tidak ada' : `${pct}%`}
          </button>
        ))}
      </fieldset>

      <div className="grid-2">
        <div className="field">
          <label htmlFor="discount">Diskon atau promo</label>
          <MoneyInput id="discount" value={charges.discount} onChange={(v) => set('discount', v)} />
        </div>
        <div className="field">
          <label htmlFor="delivery">Ongkir</label>
          <MoneyInput id="delivery" value={charges.delivery} onChange={(v) => set('delivery', v)} />
        </div>
      </div>

      <p className="hint">
        Pajak dihitung dari harga menu ditambah servis. Diskon dibagi sesuai porsi pesanan, ongkir dibagi
        rata.
      </p>
    </section>
  );
}
