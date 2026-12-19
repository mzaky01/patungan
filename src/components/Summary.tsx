import { useState, type CSSProperties } from 'react';
import { personColor } from '../lib/colors';
import { formatRupiah } from '../lib/format';
import { buildMessage, whatsappUrl } from '../lib/share';
import type { SplitResult } from '../lib/split';

interface Props {
  result: SplitResult;
  title: string;
  payerId: string | null;
  onPayerChange: (id: string | null) => void;
}

export function Summary({ result, title, payerId, onPayerChange }: Props) {
  const [copied, setCopied] = useState(false);
  const message = buildMessage(result, title, payerId);
  const ready = result.shares.length > 0 && result.total > 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="receipt" id="hasil" aria-labelledby="summary-title">
      <header className="receipt__head">
        <h2 id="summary-title">{title.trim() || 'Hasil patungan'}</h2>
        <p className="receipt__date">
          {new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())}
        </p>
      </header>

      {!ready ? (
        <p className="hint receipt__empty">Tambahkan orang dan menu dulu. Hasilnya muncul di sini.</p>
      ) : (
        <>
          <ul className="shares">
            {result.shares.map((share, i) => (
              <li key={share.person.id} className="share" style={{ '--c': personColor(i) } as CSSProperties}>
                <details>
                  <summary>
                    <span className="share__name">
                      <span className="person__dot" aria-hidden="true">
                        {share.person.name.charAt(0).toUpperCase()}
                      </span>
                      {share.person.name}
                    </span>
                    <span className="share__total">{formatRupiah(share.total)}</span>
                  </summary>
                  <ul className="share__lines">
                    {share.items.map((line) => (
                      <li key={line.itemId}>
                        <span>{line.name}</span>
                        <span>{formatRupiah(line.amount)}</span>
                      </li>
                    ))}
                    {share.extras !== 0 && (
                      <li className="share__extra">
                        <span>Pajak, servis, ongkir, diskon</span>
                        <span>
                          {share.extras > 0 ? formatRupiah(share.extras) : `−${formatRupiah(-share.extras)}`}
                        </span>
                      </li>
                    )}
                    {share.items.length === 0 && share.extras === 0 && <li>Tidak ikut pesan</li>}
                  </ul>
                </details>
              </li>
            ))}
          </ul>

          <dl className="totals">
            <div>
              <dt>Harga menu</dt>
              <dd>{formatRupiah(result.subtotal)}</dd>
            </div>
            {result.service > 0 && (
              <div>
                <dt>Servis</dt>
                <dd>{formatRupiah(result.service)}</dd>
              </div>
            )}
            {result.tax > 0 && (
              <div>
                <dt>Pajak</dt>
                <dd>{formatRupiah(result.tax)}</dd>
              </div>
            )}
            {result.discount > 0 && (
              <div>
                <dt>Diskon</dt>
                <dd>−{formatRupiah(result.discount)}</dd>
              </div>
            )}
            {result.delivery > 0 && (
              <div>
                <dt>Ongkir</dt>
                <dd>{formatRupiah(result.delivery)}</dd>
              </div>
            )}
            <div className="totals__grand">
              <dt>Total</dt>
              <dd>{formatRupiah(result.total)}</dd>
            </div>
          </dl>

          <div className="field">
            <label htmlFor="payer">Yang bayar duluan</label>
            <select
              id="payer"
              className="input"
              value={payerId ?? ''}
              onChange={(e) => onPayerChange(e.target.value || null)}
            >
              <option value="">Belum ditentukan</option>
              {result.shares.map((s) => (
                <option key={s.person.id} value={s.person.id}>
                  {s.person.name}
                </option>
              ))}
            </select>
          </div>

          <div className="actions">
            <a className="btn btn--wa" href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer">
              Kirim ke WhatsApp
            </a>
            <button className="btn btn--ghost" type="button" onClick={copy} aria-live="polite">
              {copied ? 'Tersalin' : 'Salin teks'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
