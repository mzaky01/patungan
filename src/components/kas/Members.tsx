import { useState, type FormEvent } from 'react';
import { formatDate, formatMonth, formatMonthShort, formatRupiah } from '../../lib/format';
import { kasReminder, result, standing } from '../../lib/kas';
import { absolute } from '../../lib/router';
import { whatsappUrl } from '../../lib/wa';
import type { KasCtx } from '../../pages/KasPage';
import {
  addMonths,
  monthRange,
  todayWib,
  type Kas,
  type CellStatus,
  type MemberSummary,
} from '../../shared/kas';
import { MoneyInput } from '../MoneyInput';
import { Segmented } from '../ui';

const MARK: Record<CellStatus, { sign: string; label: string }> = {
  lunas: { sign: '✓', label: 'lunas' },
  muka: { sign: '✓', label: 'dibayar di muka' },
  telat: { sign: '!', label: 'telat' },
  belum: { sign: '·', label: 'belum jatuh tempo' },
};

function Months({ m, amount }: { m: MemberSummary; amount: number }) {
  const hidden = Math.max(0, m.cells.length - 12);
  return (
    <ol className="months">
      {hidden > 0 && <li className="months__more">+{hidden} bulan lalu</li>}
      {m.cells.slice(hidden).map((c) => {
        const partial = c.covered > 0 && c.covered < amount;
        const text = `${formatMonth(c.month)}: ${MARK[c.status].label}${partial ? `, baru ${formatRupiah(c.covered)}` : ''}`;
        return (
          <li key={c.month} className={`month month--${c.status}`} title={text}>
            <span aria-hidden="true">
              {formatMonthShort(c.month)} {partial ? '½' : MARK[c.status].sign}
            </span>
            <span className="sr-only">{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function KasMembers(ctx: KasCtx) {
  const { kas, sum, adminKey, busy, act } = ctx;
  const [name, setName] = useState('');
  const [fromMonth, setFromMonth] = useState(sum.month);
  const sorted = [...sum.members].sort((a, b) => b.arrears - a.arrears);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && (await act({ type: 'tambahAnggota', name: name.trim(), fromMonth }))) setName('');
  };

  return (
    <section className="card" aria-labelledby="members">
      <h2 id="members" className="card__title">
        Iuran per bulan · {kas.members.length} orang
      </h2>
      <p className="legend hint">
        <span className="month month--lunas">✓ lunas</span>
        <span className="month month--muka">✓ di muka</span>
        <span className="month month--telat">! telat</span>
        <span className="month month--belum">· belum tempo</span>
      </p>
      <ul className="members">
        {sorted.map((m) => (
          <li key={m.member.id} className="member">
            {adminKey ? (
              <details>
                <summary className="kas-member">
                  <MemberHead m={m} kas={kas} />
                </summary>
                <MemberTools ctx={ctx} m={m} />
              </details>
            ) : (
              <div className="kas-member kas-member--static">
                <MemberHead m={m} kas={kas} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {adminKey && !kas.closedMonth && (
        <form className="add-member" onSubmit={add}>
          <div className="field">
            <label htmlFor="new-name">Anggota baru</label>
            <input
              id="new-name"
              className="input"
              maxLength={40}
              placeholder="Nama"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="new-from">Ikut mulai</label>
            <select
              id="new-from"
              className="input"
              value={fromMonth}
              onChange={(e) => setFromMonth(e.target.value)}
            >
              {monthRange(kas.startMonth, sum.month).map((mo) => (
                <option key={mo} value={mo}>
                  {formatMonth(mo)}
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn--ghost" type="submit" disabled={busy || !name.trim()}>
            Tambah
          </button>
        </form>
      )}
    </section>
  );
}

function MemberHead({ m, kas }: { m: MemberSummary; kas: Kas }) {
  const owes = kas.closedMonth ? m.balance < 0 : m.arrears > 0;
  return (
    <>
      <span className="kas-member__top">
        <span className="member__name">{m.member.name}</span>
        <span className={`kas-member__state${owes ? ' hl' : ''}`}>
          {kas.closedMonth ? result(m.balance) : standing(m)}
        </span>
      </span>
      <Months m={m} amount={kas.amount} />
    </>
  );
}

// bulan yang akan terisi kalau nominal ini dicatat
function monthsCovered(m: MemberSummary, price: number, amount: number): string[] {
  const unpaid = m.cells.filter((c) => c.covered < price);
  const last = m.cells.at(-1)?.month;
  let month = last ? addMonths(last, 1) : m.member.fromMonth;
  while (unpaid.reduce((s, c) => s + price - c.covered, 0) < amount && unpaid.length < 36) {
    unpaid.push({ month, covered: 0, status: 'muka' });
    month = addMonths(month, 1);
  }
  let left = amount;
  const names: string[] = [];
  for (const c of unpaid) {
    if (left <= 0) break;
    names.push(`${formatMonth(c.month)}${left < price - c.covered ? ' (sebagian)' : ''}`);
    left -= price - c.covered;
  }
  return names;
}

function MemberTools({ ctx, m }: { ctx: KasCtx; m: MemberSummary }) {
  const { kas, adminKey, busy, act } = ctx;
  const [amount, setAmount] = useState(m.arrears || kas.amount);
  const [date, setDate] = useState(todayWib());
  const [method, setMethod] = useState<'transfer' | 'tunai'>('tunai');
  const payments = kas.payments.filter((p) => p.memberId === m.member.id).reverse();
  const open = adminKey && !kas.closedMonth;

  const covers = monthsCovered(m, kas.amount, amount);

  const save = async () => {
    if (await act({ type: 'bayar', memberId: m.member.id, amount, date, method })) setAmount(kas.amount);
  };

  return (
    <div className="member__body">
      {open && (
        <div className="pay-form">
          <div className="quick">
            {m.arrears > 0 && (
              <button type="button" className="chip-btn" onClick={() => setAmount(m.arrears)}>
                Lunasi tunggakan
              </button>
            )}
            {[1, 2, 3, 6].map((n) => (
              <button key={n} type="button" className="chip-btn" onClick={() => setAmount(n * kas.amount)}>
                {n} bulan
              </button>
            ))}
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor={`amt-${m.member.id}`}>Uang diterima</label>
              <MoneyInput id={`amt-${m.member.id}`} value={amount} onChange={setAmount} />
            </div>
            <div className="field">
              <label htmlFor={`date-${m.member.id}`}>Tanggal bayar</label>
              <input
                id={`date-${m.member.id}`}
                type="date"
                className="input"
                max={todayWib()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <Segmented
            legend="Cara bayar"
            value={method}
            options={[
              { value: 'tunai', label: 'Tunai' },
              { value: 'transfer', label: 'Transfer' },
            ]}
            onChange={setMethod}
          />
          {covers.length > 0 && <p className="hint">Mengisi: {covers.join(', ')}.</p>}
          <button
            type="button"
            className="btn btn--dark"
            disabled={busy || amount <= 0 || !date}
            onClick={() => void save()}
          >
            Catat pembayaran
          </button>
        </div>
      )}

      {payments.length > 0 && (
        <ul className="history-list">
          {payments.map((p) => (
            <li key={p.id}>
              <span>
                {formatDate(p.date)} · {p.method}
              </span>
              <span className="mono">{formatRupiah(p.amount)}</span>
              {open && (
                <button
                  type="button"
                  className="icon-btn"
                  disabled={busy}
                  aria-label={`Hapus pembayaran ${formatRupiah(p.amount)} ${formatDate(p.date)}`}
                  onClick={() => {
                    if (window.confirm(`Hapus catatan bayar ${formatRupiah(p.amount)}?`))
                      void act({ type: 'batalBayar', paymentId: p.id });
                  }}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="member__tools">
        {(kas.closedMonth ? m.balance < 0 && !kas.settled.includes(m.member.id) : m.arrears > 0) && (
          <a
            className="chip-btn"
            href={whatsappUrl(kasReminder(kas, m, absolute(`/kas/${kas.id}`)))}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ingatkan lewat WA
          </a>
        )}
        {open && payments.length === 0 && (
          <button
            type="button"
            className="chip-btn chip-btn--danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Hapus ${m.member.name} dari kas?`))
                void act({ type: 'hapusAnggota', memberId: m.member.id });
            }}
          >
            Hapus anggota
          </button>
        )}
      </div>
    </div>
  );
}
