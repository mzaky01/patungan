import type { Bill } from '../shared/model';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { CopyButton } from './ui';

export function PayInfo({
  bill,
  amount,
  qrisSrc,
}: {
  bill: Pick<Bill, 'id' | 'payee' | 'updatedAt'>;
  amount: number;
  qrisSrc?: string;
}) {
  const { bank, number, holder, name, hasQris } = bill.payee;
  const qris = hasQris ? (qrisSrc ?? api.qrisUrl(bill.id, bill.updatedAt)) : null;
  return (
    <div className="payinfo">
      <div className="payinfo__amount">
        <span>Transfer</span>
        <strong className="mono">{formatRupiah(amount)}</strong>
        <CopyButton text={String(amount)} label="Salin nominal" />
      </div>
      {number && (
        <div className="payinfo__account">
          <div>
            <span className="payinfo__bank">{bank || 'Rekening'}</span>
            <strong className="mono">{number}</strong>
            <span>a.n. {holder || name}</span>
          </div>
          <CopyButton text={number.replace(/\s/g, '')} label="Salin nomor" />
        </div>
      )}
      {qris && (
        <figure className="payinfo__qris">
          <img src={qris} alt={`QRIS milik ${name}`} loading="lazy" />
          <figcaption>
            Scan dari aplikasi bank atau e-wallet, atau{' '}
            <a href={qris} download={`qris-${bill.id}`}>
              simpan gambarnya
            </a>
            .
          </figcaption>
        </figure>
      )}
      {!number && !qris && <p className="hint">Tanyakan cara bayar langsung ke {name}.</p>}
    </div>
  );
}
