import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Bill, ItemPick, Member } from '../shared/model';
import { ChargesEditor } from '../components/ChargesEditor';
import { ItemsEditor } from '../components/ItemsEditor';
import { MoneyInput } from '../components/MoneyInput';
import { PayeeFields } from '../components/PayeeFields';
import { CopyButton, Link, Notice, Segmented, Spinner, StatusPill } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatDate, formatDateTime, formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { absolute, navigate } from '../lib/router';
import { lineTotal, progressOf, splitBill, type Share } from '../lib/split';
import { store } from '../lib/store';
import { useBill } from '../lib/useBill';
import { inviteMessage, reminderMessage, statusMessage, whatsappUrl } from '../lib/wa';
import { ErrorPage, ProofSummary } from './MemberPage';

function useAdminKey(id: string): string | null {
  const [key] = useState(() => {
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('k');
    if (fromHash && /^[a-z2-9]{24}$/.test(fromHash)) {
      history.replaceState(null, '', location.pathname);
      return fromHash;
    }
    return store.ownBill(id)?.key ?? null;
  });
  return key;
}

export function ManagePage({ id }: { id: string }) {
  const key = useAdminKey(id);
  const { bill, setBill, error } = useBill(id);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (bill && key)
      store.saveOwnBill({ id, kind: bill.kind, title: bill.title, key, createdAt: bill.createdAt });
  }, [bill, id, key]);

  if (!key) {
    return (
      <ErrorPage message="Halaman kelola hanya terbuka di HP yang membuat tagihan, atau lewat link kelola yang dibagikan pembuatnya." />
    );
  }
  if (error && !bill) return <ErrorPage message={error} />;
  if (!bill) return <Spinner label="Memuat tagihan" />;

  const act = async (fn: () => Promise<Bill>) => {
    setBusy(true);
    setProblem('');
    try {
      setBill(await fn());
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'Gagal menyimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const ctx: Ctx = { bill, adminKey: key, busy, act };
  const progress = progressOf(bill);
  const memberLink = absolute(`/t/${id}`);

  return (
    <div className="page">
      <header className="page__head">
        <p className="eyebrow">
          {bill.kind === 'iuran' ? 'Iuran · halaman bendahara' : 'Patungan · halaman penalang'}
        </p>
        <h1>{bill.title}</h1>
        <div className="meter" aria-label="Uang terkumpul">
          <div className="meter__bar">
            <span
              style={{ width: `${progress.expected ? (progress.collected / progress.expected) * 100 : 0}%` }}
            />
          </div>
          <p>
            <strong className="mono">{formatRupiah(progress.collected)}</strong> dari{' '}
            <span className="mono">{formatRupiah(progress.expected)}</span> · {progress.paidCount}/
            {progress.payingCount} lunas
            {progress.waiting > 0 && (
              <>
                {' '}
                · <span className="hl">{progress.waiting} perlu dicek</span>
              </>
            )}
          </p>
        </div>
      </header>

      {problem && <Notice tone="error">{problem}</Notice>}

      <section className="card share-card" aria-labelledby="share">
        <h2 id="share" className="card__title">
          Bagikan ke grup
        </h2>
        <div className="linkbox">
          <code>{memberLink.replace(/^https?:\/\//, '')}</code>
          <CopyButton text={memberLink} label="Salin link" />
        </div>
        <div className="row wrap">
          <a
            className="btn btn--wa grow"
            href={whatsappUrl(inviteMessage(bill, memberLink))}
            target="_blank"
            rel="noopener noreferrer"
          >
            Kirim ke WhatsApp
          </a>
          <a
            className="btn btn--ghost"
            href={whatsappUrl(statusMessage(bill, memberLink))}
            target="_blank"
            rel="noopener noreferrer"
          >
            Kirim rekap
          </a>
        </div>
        <p className="hint">
          Rekap baca-saja untuk grup:{' '}
          <Link to={`/t/${id}/rekap`}>{absolute(`/t/${id}/rekap`).replace(/^https?:\/\//, '')}</Link>
        </p>
      </section>

      {bill.kind === 'patungan' ? <PatunganSettings {...ctx} /> : <IuranSettings {...ctx} />}

      <Members {...ctx} />

      <PayeeSettings {...ctx} />

      <section className="card card--quiet" aria-labelledby="danger">
        <h2 id="danger" className="card__title">
          Lainnya
        </h2>
        <details className="fold">
          <summary>Buka halaman ini di HP lain</summary>
          <p className="hint">Link ini memberi akses penuh ke halaman kelola. Jangan dibagikan ke grup.</p>
          <CopyButton
            text={`${absolute(`/t/${id}/kelola`)}#k=${key}`}
            label="Salin link kelola"
            className="btn btn--ghost"
          />
        </details>
        <button
          type="button"
          className="btn btn--danger"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm('Hapus tagihan ini? Link untuk teman ikut tidak bisa dibuka lagi.')) return;
            try {
              await api.remove(id, key);
              store.forgetOwnBill(id);
              navigate('/', { replace: true });
            } catch (err) {
              setProblem(err instanceof ApiError ? err.message : 'Gagal menghapus.');
            }
          }}
        >
          Hapus tagihan
        </button>
      </section>
    </div>
  );
}

interface Ctx {
  bill: Bill;
  adminKey: string;
  busy: boolean;
  act: (fn: () => Promise<Bill>) => Promise<void>;
}

function PatunganSettings({ bill, adminKey: key, busy, act }: Ctx) {
  const result = useMemo(() => splitBill(bill), [bill]);
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState(bill.items);
  const [charges, setCharges] = useState(bill.charges);
  const notPicked = bill.members.filter((m) => !m.isPayee && !m.picked);
  const update = (patch: object) => act(() => api.update(bill.id, key, patch));
  const subtotal = items.reduce((s, i) => s + lineTotal(i), 0);

  return (
    <section className="card" aria-labelledby="split">
      <h2 id="split" className="card__title">
        Pembagian · total {formatRupiah(result.total)}
      </h2>

      {bill.options.mode === 'menu' && result.unassigned.length > 0 && (
        <Notice tone="warn">
          Belum diambil siapa pun:{' '}
          {result.unassigned.map((u) => `${u.qty > 1 ? `${u.qty}× ` : ''}${u.name}`).join(', ')} (
          {formatRupiah(result.unassigned.reduce((s, u) => s + u.amount, 0))}). Sementara jadi bagianmu.
        </Notice>
      )}
      {bill.options.mode === 'menu' && notPicked.length > 0 && (
        <p className="hint">Belum memilih menu: {notPicked.map((m) => m.name).join(', ')}.</p>
      )}

      <Segmented
        legend="Cara bagi"
        value={bill.options.mode}
        options={[
          { value: 'menu', label: 'Sesuai pesanan' },
          { value: 'rata', label: 'Bagi rata' },
        ]}
        onChange={(mode) => void update({ options: { ...bill.options, mode } })}
      />
      <Segmented
        legend="Pembulatan ke atas"
        value={bill.options.roundTo}
        options={[
          { value: 0, label: 'Pas' },
          { value: 500, label: 'Rp500' },
          { value: 1000, label: 'Rp1.000' },
        ]}
        onChange={(roundTo) => void update({ options: { ...bill.options, roundTo } })}
      />
      {bill.members.length > 2 && (
        <fieldset className="treat">
          <legend>Traktir yang ulang tahun</legend>
          <div className="treat__list">
            {bill.members
              .filter((m) => !m.isPayee)
              .map((m) => (
                <label key={m.id} className="check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={bill.options.treated.includes(m.id)}
                    onChange={(e) =>
                      void update({
                        options: {
                          ...bill.options,
                          treated: e.target.checked
                            ? [...bill.options.treated, m.id]
                            : bill.options.treated.filter((t) => t !== m.id),
                        },
                      })
                    }
                  />
                  <span>{m.name}</span>
                </label>
              ))}
          </div>
          <p className="hint">Bagian yang ditraktir dibagi rata ke yang lain, termasuk kamu.</p>
        </fieldset>
      )}

      <details className="fold" open={editing} onToggle={(e) => setEditing(e.currentTarget.open)}>
        <summary>Ubah menu dan biaya</summary>
        <ItemsEditor items={items} onChange={setItems} />
        <ChargesEditor charges={charges} subtotal={subtotal} onChange={setCharges} />
        <button
          type="button"
          className="btn btn--dark"
          disabled={busy || items.length === 0}
          onClick={() => void update({ items, charges }).then(() => setEditing(false))}
        >
          Simpan perubahan
        </button>
      </details>
    </section>
  );
}

function IuranSettings({ bill, adminKey: key, busy, act }: Ctx) {
  const [amount, setAmount] = useState(bill.amount);
  const [dueDate, setDueDate] = useState(bill.dueDate ?? '');
  return (
    <section className="card" aria-labelledby="iuran">
      <h2 id="iuran" className="card__title">
        {formatRupiah(bill.amount)} per orang{bill.dueDate ? ` · tenggat ${formatDate(bill.dueDate)}` : ''}
      </h2>
      <details className="fold">
        <summary>Ubah nominal atau tenggat</summary>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="m-amount">Per orang</label>
            <MoneyInput id="m-amount" value={amount} onChange={setAmount} />
          </div>
          <div className="field">
            <label htmlFor="m-due">Tenggat</label>
            <input
              id="m-due"
              className="input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
        <button
          type="button"
          className="btn btn--dark"
          disabled={busy || amount <= 0}
          onClick={() => void act(() => api.update(bill.id, key, { amount, dueDate: dueDate || null }))}
        >
          Simpan
        </button>
      </details>
    </section>
  );
}

const ORDER = { menunggu: 0, belum: 1, lunas: 2 } as const;

function Members(ctx: Ctx) {
  const { bill, adminKey: key, busy, act } = ctx;
  const [name, setName] = useState('');
  const shares = useMemo(
    () => (bill.kind === 'patungan' ? new Map(splitBill(bill).shares.map((s) => [s.member.id, s])) : null),
    [bill],
  );
  const due = (m: Member) => (shares ? (shares.get(m.id)?.due ?? 0) : bill.amount);
  const sorted = [...bill.members].sort(
    (a, b) => Number(a.isPayee) - Number(b.isPayee) || ORDER[a.status] - ORDER[b.status],
  );

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void act(() => api.update(bill.id, key, { addMembers: [name.trim()] })).then(() => setName(''));
  };

  return (
    <section className="card" aria-labelledby="members">
      <h2 id="members" className="card__title">
        Anggota ({bill.members.filter((m) => !m.isPayee).length})
      </h2>
      <ul className="members">
        {sorted.map((m) => (
          <MemberRow key={m.id} ctx={ctx} member={m} due={due(m)} share={shares?.get(m.id) ?? null} />
        ))}
      </ul>
      <form className="row" onSubmit={add}>
        <label className="sr-only" htmlFor="add-member">
          Nama anggota baru
        </label>
        <input
          id="add-member"
          className="input"
          maxLength={40}
          placeholder="Tambah nama"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn btn--ghost" type="submit" disabled={busy || !name.trim()}>
          Tambah
        </button>
      </form>
    </section>
  );
}

function MemberRow({
  ctx,
  member: m,
  due,
  share,
}: {
  ctx: Ctx;
  member: Member;
  due: number;
  share: Share | null;
}) {
  const { bill, adminKey: key, busy, act } = ctx;
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofError, setProofError] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [picking, setPicking] = useState(false);
  const link = absolute(`/t/${bill.id}`);

  useEffect(() => () => void (proofUrl && URL.revokeObjectURL(proofUrl)), [proofUrl]);

  const setStatus = (status: 'lunas' | 'belum', extra: object = {}) =>
    act(() => api.setStatus(bill.id, key, m.id, status, extra));

  if (m.isPayee) {
    return (
      <li className="member member--payee">
        <div className="member__head">
          <span className="member__name">{m.name} (kamu)</span>
          <span className="mono">{formatRupiah(share?.total ?? 0)}</span>
        </div>
        {bill.kind === 'patungan' && bill.options.mode === 'menu' && (
          <button type="button" className="chip-btn" onClick={() => setPicking((p) => !p)}>
            {picking ? 'Tutup' : 'Atur menuku'}
          </button>
        )}
        {picking && <AdminPicks ctx={ctx} member={m} onDone={() => setPicking(false)} />}
      </li>
    );
  }

  return (
    <li className={`member member--${m.status}`}>
      <details>
        <summary className="member__head">
          <span className="member__name">
            {m.name}
            {share?.treated && <small> · ditraktir</small>}
          </span>
          {bill.kind === 'patungan' && bill.options.mode === 'menu' && !m.picked && m.status === 'belum' ? (
            <span className="pill pill--belum">Belum pilih menu</span>
          ) : (
            <>
              <span className="mono">{formatRupiah(due)}</span>
              <StatusPill status={m.status} />
            </>
          )}
        </summary>

        <div className="member__body">
          {share && share.lines.length > 0 && (
            <p className="hint">
              {share.lines.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ''}${l.name}`).join(', ')}
            </p>
          )}

          {m.status === 'menunggu' && (
            <>
              <p className="hint">
                {m.method === 'tunai' ? 'Bilang sudah bayar tunai' : 'Bilang sudah transfer'}
                {m.claimedPaidAt ? `, ${formatDateTime(m.claimedPaidAt)}` : ''}.
              </p>
              {m.proof && <ProofSummary proof={m.proof} due={due} />}
              {m.proof?.hasImage && !proofUrl && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={async () => {
                    try {
                      setProofUrl(await api.proofUrl(bill.id, key, m.id));
                    } catch (err) {
                      setProofError(err instanceof Error ? err.message : 'Foto gagal dimuat.');
                    }
                  }}
                >
                  Lihat foto bukti
                </button>
              )}
              {proofError && <p className="hint">{proofError}</p>}
              {proofUrl && <img className="proof-img" src={proofUrl} alt={`Bukti transfer dari ${m.name}`} />}
              <p className="hint">Cocokkan dengan mutasi rekeningmu sebelum menandai lunas.</p>
              <div className="row wrap">
                <button
                  type="button"
                  className="btn btn--dark"
                  disabled={busy}
                  onClick={() => void setStatus('lunas')}
                >
                  Uang sudah masuk
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={busy}
                  onClick={() => setRejecting((r) => !r)}
                >
                  Belum masuk
                </button>
              </div>
              {rejecting && (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void setStatus('belum', { note: reason || 'Transfernya belum masuk.' }).then(() =>
                      setRejecting(false),
                    );
                  }}
                >
                  <input
                    className="input"
                    aria-label="Alasan"
                    placeholder="Alasan, mis. nominalnya kurang"
                    maxLength={120}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <button className="btn btn--dark" type="submit" disabled={busy}>
                    Kirim
                  </button>
                </form>
              )}
            </>
          )}

          {m.status === 'belum' && due > 0 && (
            <div className="row wrap">
              <a
                className="btn btn--wa"
                href={whatsappUrl(reminderMessage(bill, m, link))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ingatkan lewat WA
              </a>
              <button
                type="button"
                className="btn btn--ghost"
                disabled={busy}
                onClick={() => void setStatus('lunas', { method: 'tunai' })}
              >
                Tandai lunas tunai
              </button>
            </div>
          )}

          {m.status === 'lunas' && (
            <p className="hint">
              Lunas{m.method === 'tunai' ? ' tunai' : ''}
              {m.confirmedAt ? `, dicatat ${formatDateTime(m.confirmedAt)}` : ''}.{' '}
              <button
                type="button"
                className="link-btn"
                disabled={busy}
                onClick={() => void setStatus('belum', { note: '' })}
              >
                Batalkan
              </button>
            </p>
          )}

          <div className="member__tools">
            {bill.kind === 'patungan' && bill.options.mode === 'menu' && m.status !== 'lunas' && (
              <button type="button" className="chip-btn" onClick={() => setPicking((p) => !p)}>
                {picking ? 'Tutup' : 'Atur menunya'}
              </button>
            )}
            {m.claimed && (
              <button
                type="button"
                className="chip-btn"
                disabled={busy}
                onClick={() => void act(() => api.release(bill.id, key, m.id))}
                title="Supaya nama ini bisa dipilih lagi dari HP lain"
              >
                Lepas dari HP-nya
              </button>
            )}
            <button
              type="button"
              className="chip-btn chip-btn--danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Hapus ${m.name} dari tagihan?`))
                  void act(() => api.update(bill.id, key, { removeMembers: [m.id] }));
              }}
            >
              Hapus
            </button>
          </div>
          {picking && <AdminPicks ctx={ctx} member={m} onDone={() => setPicking(false)} />}
        </div>
      </details>
    </li>
  );
}

function AdminPicks({ ctx, member, onDone }: { ctx: Ctx; member: Member; onDone: () => void }) {
  const { bill, adminKey: key, busy, act } = ctx;
  const [picks, setPicks] = useState<ItemPick[]>(member.picks);
  const qtyOf = (id: string) => picks.find((p) => p.itemId === id)?.qty ?? 0;
  const setQty = (itemId: string, qty: number) =>
    setPicks((ps) => [...ps.filter((p) => p.itemId !== itemId), ...(qty > 0 ? [{ itemId, qty }] : [])]);

  return (
    <div className="admin-picks">
      <ul className="pick-list pick-list--compact">
        {bill.items.map((item) => {
          const qty = qtyOf(item.id);
          return (
            <li key={item.id} className={qty > 0 ? 'pick pick--on' : 'pick'}>
              <div className="pick__main">
                <span className="pick__name">{item.name}</span>
                <span className="stepper" role="group" aria-label={`Porsi ${item.name} untuk ${member.name}`}>
                  <button
                    type="button"
                    aria-label="Kurangi"
                    disabled={qty === 0}
                    onClick={() => setQty(item.id, qty - 1)}
                  >
                    −
                  </button>
                  <output>{qty}</output>
                  <button
                    type="button"
                    aria-label="Tambah"
                    disabled={qty >= item.qty}
                    onClick={() => setQty(item.id, qty + 1)}
                  >
                    +
                  </button>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="btn btn--dark"
        disabled={busy}
        onClick={() =>
          void act(() => api.update(bill.id, key, { picks: [{ memberId: member.id, picks }] })).then(onDone)
        }
      >
        Simpan menu {member.isPayee ? 'ku' : member.name}
      </button>
    </div>
  );
}

function PayeeSettings({ bill, adminKey: key, busy, act }: Ctx) {
  const [payee, setPayee] = useState({
    name: bill.payee.name,
    bank: bill.payee.bank,
    number: bill.payee.number,
    holder: bill.payee.holder,
  });
  const [qris, setQris] = useState<Blob | null>(null);

  return (
    <section className="card" aria-labelledby="payee">
      <details className="fold">
        <summary id="payee">Rekening dan QRIS</summary>
        <PayeeFields
          nameLabel={bill.kind === 'iuran' ? 'Nama bendahara' : 'Nama kamu'}
          value={payee}
          onChange={setPayee}
          qris={qris}
          onQris={setQris}
          savedQris={bill.payee.hasQris ? api.qrisUrl(bill.id, bill.updatedAt) : null}
          onRemoveSavedQris={() => void act(() => api.setQris(bill.id, key, null))}
        />
        <button
          type="button"
          className="btn btn--dark"
          disabled={busy || !payee.name.trim()}
          onClick={() =>
            void act(async () => {
              let next = await api.update(bill.id, key, { payee });
              if (qris) next = await api.setQris(bill.id, key, await shrinkPhoto(qris, 1000, 380_000));
              setQris(null);
              store.saveLastPayee(payee);
              return next;
            })
          }
        >
          Simpan rekening
        </button>
      </details>
    </section>
  );
}
