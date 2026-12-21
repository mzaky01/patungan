import { useMemo, useState, type FormEvent } from 'react';
import type { Bill, ItemPick, Member } from '../shared/model';
import { PayInfo } from '../components/PayInfo';
import { Link, Notice, Spinner, StatusPill } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatDate, formatDateTime, formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { splitBill } from '../lib/split';
import { store } from '../lib/store';
import { useBill } from '../lib/useBill';

export function MemberPage({ id }: { id: string }) {
  const { bill, setBill, error } = useBill(id);
  const [pass, setPass] = useState(() => store.memberPass(id));

  if (error && !bill) return <ErrorPage message={error} />;
  if (!bill) return <Spinner label="Memuat tagihan" />;

  const me = pass ? bill.members.find((m) => m.id === pass.memberId) : undefined;
  const own = store.ownBill(id);

  return (
    <div className="page">
      <header className="page__head">
        <p className="eyebrow">
          {bill.kind === 'iuran'
            ? `Iuran · bendahara ${bill.payee.name}`
            : `Patungan · ditalangin ${bill.payee.name}`}
        </p>
        <h1>{bill.title}</h1>
        {bill.kind === 'iuran' && (
          <p className="lede">
            {formatRupiah(bill.amount)} per orang
            {bill.dueDate ? `, paling lambat ${formatDate(bill.dueDate)}` : ''}.
          </p>
        )}
        {bill.note && <p className="lede">{bill.note}</p>}
        {own && (
          <Notice>
            Ini tagihan buatanmu. <Link to={`/t/${id}/kelola`}>Buka halaman kelola</Link>
          </Notice>
        )}
      </header>

      {!me ? (
        <WhoAreYou
          bill={bill}
          onJoined={(next, memberId, token) => {
            store.saveMemberPass(id, { memberId, token });
            setPass({ memberId, token });
            setBill(next);
          }}
        />
      ) : (
        <>
          {bill.kind === 'patungan' && bill.options.mode === 'menu' && me.status !== 'lunas' && (
            <PickMenu bill={bill} me={me} token={pass!.token} onSaved={setBill} />
          )}
          <Payment bill={bill} me={me} token={pass!.token} onChange={setBill} />
          <p className="hint center">
            Bukan {me.name}?{' '}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                store.saveMemberPass(id, null);
                setPass(null);
              }}
            >
              Ganti nama
            </button>
          </p>
        </>
      )}

      <p className="center">
        <Link to={`/t/${id}/rekap`} className="link-btn">
          Lihat siapa saja yang sudah bayar
        </Link>
      </p>
    </div>
  );
}

function WhoAreYou({
  bill,
  onJoined,
}: {
  bill: Bill;
  onJoined: (bill: Bill, memberId: string, token: string) => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const choices = bill.members.filter((m) => !m.isPayee);

  const join = async (who: { name?: string; memberId?: string }) => {
    setBusy(true);
    setError('');
    try {
      const res = await api.join(bill.id, who);
      onJoined(res.bill, res.memberId, res.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan. Coba lagi.');
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void join({ name: name.trim() });
  };

  return (
    <section className="card" aria-labelledby="who">
      <h2 id="who" className="card__title">
        Kamu yang mana?
      </h2>
      {choices.length > 0 && (
        <ul className="choose">
          {choices.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                disabled={busy || m.claimed}
                onClick={() => void join({ memberId: m.id })}
              >
                <span>{m.name}</span>
                {m.claimed && <small>sudah dipilih</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="field" onSubmit={submit}>
        <label htmlFor="my-name">
          {choices.length > 0 ? 'Namamu belum ada? Tulis di sini' : 'Tulis namamu'}
        </label>
        <div className="row">
          <input
            id="my-name"
            className="input"
            maxLength={40}
            autoComplete="given-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn btn--dark" type="submit" disabled={busy || !name.trim()}>
            Masuk
          </button>
        </div>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      <p className="hint">Nama ini diingat di HP-mu, jadi lain kali langsung masuk.</p>
    </section>
  );
}

function PickMenu({
  bill,
  me,
  token,
  onSaved,
}: {
  bill: Bill;
  me: Member;
  token: string;
  onSaved: (b: Bill) => void;
}) {
  const [picks, setPicks] = useState<ItemPick[]>(me.picks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(picks) !== JSON.stringify(me.picks) || !me.picked;

  const preview = useMemo(() => {
    const members = bill.members.map((m) => (m.id === me.id ? { ...m, picks } : m));
    return splitBill({ ...bill, members }).shares.find((s) => s.member.id === me.id);
  }, [bill, me.id, picks]);

  const qtyOf = (itemId: string) => picks.find((p) => p.itemId === itemId)?.qty ?? 0;
  const setQty = (itemId: string, qty: number) =>
    setPicks((ps) => [...ps.filter((p) => p.itemId !== itemId), ...(qty > 0 ? [{ itemId, qty }] : [])]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      onSaved(await api.setPicks(bill.id, me.id, token, picks));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="pick">
      <h2 id="pick" className="card__title">
        Centang yang kamu pesan
      </h2>
      <ul className="pick-list">
        {bill.items.map((item) => {
          const others = bill.members.filter(
            (m) => m.id !== me.id && m.picks.some((p) => p.itemId === item.id),
          );
          const qty = qtyOf(item.id);
          return (
            <li key={item.id} className={qty > 0 ? 'pick pick--on' : 'pick'}>
              {item.qty === 1 ? (
                <label className="pick__main">
                  <input
                    type="checkbox"
                    checked={qty > 0}
                    onChange={(e) => setQty(item.id, e.target.checked ? 1 : 0)}
                  />
                  <span className="pick__name">{item.name}</span>
                  <span className="mono">{formatRupiah(item.price)}</span>
                </label>
              ) : (
                <div className="pick__main">
                  <span className="pick__name">
                    {item.name} <small>({item.qty} porsi)</small>
                  </span>
                  <span className="stepper" role="group" aria-label={`Porsi ${item.name} untukmu`}>
                    <button
                      type="button"
                      aria-label="Kurangi"
                      disabled={qty === 0}
                      onClick={() => setQty(item.id, qty - 1)}
                    >
                      −
                    </button>
                    <output aria-live="polite">{qty}</output>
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
              )}
              {others.length > 0 && (
                <p className="pick__others">Juga diambil {others.map((o) => o.name).join(', ')}</p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky-sum">
        <div>
          <span className="hint">Bagianmu, termasuk pajak dan servis</span>
          <strong className="mono">{formatRupiah(preview?.due ?? 0)}</strong>
        </div>
        <button className="btn btn--dark" type="button" disabled={busy || !dirty} onClick={() => void save()}>
          {saved ? 'Tersimpan' : busy ? 'Menyimpan…' : 'Simpan pilihan'}
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}

function Payment({
  bill,
  me,
  token,
  onChange,
}: {
  bill: Bill;
  me: Member;
  token: string;
  onChange: (b: Bill) => void;
}) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const share = bill.kind === 'patungan' ? splitBill(bill).shares.find((s) => s.member.id === me.id) : null;
  const due = bill.kind === 'iuran' ? bill.amount : (share?.due ?? 0);

  const pay = async (method: 'transfer' | 'tunai', file: File | null) => {
    setBusy(file ? 'Membaca bukti transfer' : 'Menyimpan');
    setError('');
    try {
      const photo = file ? await shrinkPhoto(file, 1600, 850_000) : null;
      onChange(await api.pay(bill.id, me.id, token, method, photo));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Foto tidak bisa dibuka. Coba foto lain.');
    } finally {
      setBusy('');
    }
  };

  if (me.isPayee) return null;

  if (share?.treated) {
    return (
      <section className="card card--done">
        <h2 className="card__title">Kamu ditraktir. Tidak perlu bayar.</h2>
        <p className="hint">Bagianmu sudah dibagi ke teman-teman yang lain.</p>
      </section>
    );
  }

  if (bill.kind === 'patungan' && bill.options.mode === 'menu' && !me.picked) {
    return (
      <section className="card">
        <p className="hint">Simpan pilihan menumu dulu, lalu cara bayarnya muncul di sini.</p>
      </section>
    );
  }

  return (
    <section className={`card${me.status === 'lunas' ? ' card--done' : ''}`} aria-labelledby="pay">
      <div className="card__row">
        <h2 id="pay" className="card__title">
          {me.status === 'lunas' ? 'Lunas, makasih!' : 'Bayar'}
        </h2>
        <StatusPill status={me.status} />
      </div>

      {share && share.lines.length > 0 && (
        <details className="breakdown">
          <summary>Rincian bagianmu</summary>
          <ul>
            {share.lines.map((l) => (
              <li key={l.itemId}>
                <span>
                  {l.qty > 1 ? `${l.qty}× ` : ''}
                  {l.name}
                </span>
                <span className="mono">{formatRupiah(l.amount)}</span>
              </li>
            ))}
            {share.due !== share.base && (
              <li>
                <span>Pajak, servis, ongkir, diskon{bill.options.roundTo ? ', pembulatan' : ''}</span>
                <span className="mono">{formatRupiah(share.due - share.base)}</span>
              </li>
            )}
          </ul>
        </details>
      )}

      {me.status === 'belum' && (
        <>
          {me.note && (
            <Notice tone="warn">
              Dicek {bill.payee.name}: {me.note}
            </Notice>
          )}
          <PayInfo bill={bill} amount={due} />
          <div className="pay-actions">
            <label className={`btn btn--accent${busy ? ' is-disabled' : ''}`}>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={Boolean(busy)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void pay('transfer', file);
                }}
              />
              Sudah transfer, unggah bukti
            </label>
            <button
              className="btn btn--ghost"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void pay('transfer', null)}
            >
              Sudah transfer, tanpa bukti
            </button>
            <button
              className="link-btn"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void pay('tunai', null)}
            >
              Aku bayar tunai ke {bill.payee.name}
            </button>
          </div>
          {busy && <Spinner label={busy} />}
          <p className="hint">
            Foto bukti hanya dilihat {bill.payee.name} dan dihapus otomatis setelah dicek, paling lama 7 hari.
          </p>
        </>
      )}

      {me.status === 'menunggu' && (
        <>
          <Notice tone="ok">
            {me.method === 'tunai'
              ? `Tercatat bayar tunai. ${bill.payee.name} tinggal mengonfirmasi.`
              : `Terkirim${me.claimedPaidAt ? ` ${formatDateTime(me.claimedPaidAt)}` : ''}. ${bill.payee.name} tinggal mengecek.`}
          </Notice>
          {me.proof && <ProofSummary proof={me.proof} due={due} />}
          <label className="link-btn">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void pay('transfer', file);
              }}
            />
            Kirim ulang bukti
          </label>
          {busy && <Spinner label={busy} />}
        </>
      )}

      {me.status === 'lunas' && (
        <p className="hint">
          {formatRupiah(due)} sudah diterima {bill.payee.name}
          {me.confirmedAt ? ` (${formatDateTime(me.confirmedAt)})` : ''}.
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}

export function ProofSummary({ proof, due }: { proof: NonNullable<Member['proof']>; due: number }) {
  if (proof.amount === null) {
    return <p className="hint">Nominal di bukti belum terbaca otomatis, jadi akan dicek manual.</p>;
  }
  const match = proof.amount === due;
  return (
    <p className={`proof ${match ? 'proof--ok' : 'proof--warn'}`}>
      Terbaca dari bukti: <strong className="mono">{formatRupiah(proof.amount)}</strong>
      {proof.bank ? ` dari ${proof.bank}` : ''}
      {proof.paidAt ? `, ${proof.paidAt}` : ''}.{' '}
      {match ? 'Nominal sama dengan tagihan.' : `Tagihan ${formatRupiah(due)}, nominalnya beda.`}
    </p>
  );
}

export function ErrorPage({ message }: { message: string }) {
  return (
    <div className="page">
      <section className="card">
        <h1 className="card__title">{message}</h1>
        <p className="hint">Mungkin linknya salah ketik, atau tagihannya sudah dihapus pembuatnya.</p>
        <Link to="/" className="btn btn--dark">
          Ke beranda
        </Link>
      </section>
    </div>
  );
}
