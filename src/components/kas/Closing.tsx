import { useState } from 'react';
import { formatMonth, formatRupiah } from '../../lib/format';
import { result } from '../../lib/kas';
import type { KasCtx } from '../../pages/KasPage';
import { monthRange, summarize, type KasSummary } from '../../shared/kas';

function Outcome({ ctx, sum }: { ctx: KasCtx; sum: KasSummary }) {
  const { kas, adminKey, busy, act } = ctx;
  const back = sum.members.reduce((s, m) => s + Math.max(0, m.balance), 0);
  const owed = sum.members.reduce((s, m) => s + Math.max(0, -m.balance), 0);
  return (
    <>
      <ul className="outcome">
        {sum.members.map((m) => {
          const done = kas.settled.includes(m.member.id);
          return (
            <li key={m.member.id}>
              <div className="outcome__top">
                <strong>{m.member.name}</strong>
                <span className={`outcome__result${m.balance < 0 ? ' hl' : m.balance > 0 ? ' ok' : ''}`}>
                  {result(m.balance)}
                </span>
              </div>
              <p className="hint">
                Wajib {formatRupiah(m.obligation)} · sudah bayar {formatRupiah(m.paid)} · bagian pengeluaran{' '}
                {formatRupiah(m.expenseShare)}
              </p>
              {kas.closedMonth && m.balance !== 0 && adminKey && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={done}
                    disabled={busy}
                    onChange={(e) =>
                      void act({ type: 'selesai', memberId: m.member.id, done: e.target.checked })
                    }
                  />
                  <span>{m.balance > 0 ? 'Uang sudah dikembalikan' : 'Kekurangan sudah diterima'}</span>
                </label>
              )}
              {kas.closedMonth && !adminKey && done && <p className="hint ok">Sudah diselesaikan.</p>}
            </li>
          );
        })}
      </ul>
      <p className="note">
        Sisa kas {formatRupiah(sum.cash)}
        {owed > 0 ? ` + kekurangan ${formatRupiah(owed)}` : ''} = dikembalikan {formatRupiah(back)}.
      </p>
      <p className="hint">
        Pengeluaran dibagi rata. Yang ikut belakangan menanggung sebanding dengan jumlah bulan ikutnya.
      </p>
    </>
  );
}

export function KasClosing(ctx: KasCtx) {
  const { kas, sum, busy, act } = ctx;
  const [month, setMonth] = useState(sum.month);

  if (kas.closedMonth) {
    return (
      <section className="card card--done" aria-labelledby="closing">
        <h2 id="closing" className="card__title">
          Kas ditutup · sampai {formatMonth(kas.closedMonth)}
        </h2>
        <Outcome ctx={ctx} sum={sum} />
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="closing">
      <details className="fold">
        <summary id="closing">Tutup kas</summary>
        <p className="hint">Kalau kas berhenti, lihat dulu siapa dapat kembali dan siapa masih kurang.</p>
        <div className="field">
          <label htmlFor="close-month">Bulan terakhir yang masih wajib bayar</label>
          <select id="close-month" className="input" value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthRange(kas.startMonth, sum.month).map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
        </div>
        <Outcome ctx={ctx} sum={summarize({ ...kas, closedMonth: month, settled: [] })} />
        <button
          type="button"
          className="btn btn--accent"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Tutup kas sampai ${formatMonth(month)}? Bisa dibuka lagi kalau keliru.`))
              void act({ type: 'tutup', month });
          }}
        >
          Tutup kas
        </button>
      </details>
    </section>
  );
}
