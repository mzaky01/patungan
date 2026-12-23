import { useCallback, useEffect, useState } from 'react';
import { KasExpenses } from '../components/kas/Expenses';
import { KasMembers } from '../components/kas/Members';
import { KasClosing } from '../components/kas/Closing';
import { PayeeFields } from '../components/PayeeFields';
import { PayInfo } from '../components/PayInfo';
import { CopyButton, Link, Notice, Spinner } from '../components/ui';
import { ApiError, kasApi } from '../lib/api';
import { formatMonth, formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { kasMessage } from '../lib/kas';
import { absolute, navigate } from '../lib/router';
import { store } from '../lib/store';
import { whatsappUrl } from '../lib/wa';
import { summarize, type Kas, type KasAction, type KasSummary } from '../shared/kas';
import { ErrorPage } from './MemberPage';

export interface KasCtx {
  kas: Kas;
  sum: KasSummary;
  adminKey: string | null;
  busy: boolean;
  run: (fn: () => Promise<Kas>) => Promise<boolean>;
  act: (action: KasAction) => Promise<boolean>;
}

function useAdminKey(id: string, manage: boolean): string | null {
  const [key] = useState(() => {
    if (!manage) return null;
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('k');
    if (fromHash && /^[a-z2-9]{24}$/.test(fromHash)) {
      history.replaceState(null, '', location.pathname);
      return fromHash;
    }
    return store.ownBill(id)?.key ?? null;
  });
  return key;
}

export function KasPage({ id, manage }: { id: string; manage: boolean }) {
  const adminKey = useAdminKey(id, manage);
  const [kas, setKas] = useState<Kas | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const reload = useCallback(async () => {
    try {
      setKas(await kasApi.get(id));
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kas gagal dimuat.');
    }
  }, [id]);

  useEffect(() => {
    void reload();
    const onShow = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  useEffect(() => {
    if (kas && adminKey)
      store.saveOwnBill({ id, kind: 'kas', title: kas.title, key: adminKey, createdAt: kas.createdAt });
  }, [kas, id, adminKey]);

  if (manage && !adminKey) {
    return (
      <ErrorPage message="Halaman bendahara hanya terbuka di HP yang membuat kas, atau lewat link kelola." />
    );
  }
  if (error && !kas) return <ErrorPage message={error} />;
  if (!kas) return <Spinner label="Memuat kas" />;

  const sum = summarize(kas);
  const run = async (fn: () => Promise<Kas>) => {
    setBusy(true);
    setProblem('');
    try {
      setKas(await fn());
      return true;
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'Gagal menyimpan. Coba lagi.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const act = (action: KasAction) => run(() => kasApi.act(id, adminKey!, action));
  const ctx: KasCtx = { kas, sum, adminKey, busy, run, act };
  const unpaid = sum.members.reduce(
    (s, m) =>
      s + (!kas.closedMonth ? m.arrears : kas.settled.includes(m.member.id) ? 0 : Math.max(0, -m.balance)),
    0,
  );
  const own = !manage && store.ownBill(id);

  return (
    <div className="page page--kas">
      <header className="page__head">
        <p className="eyebrow">
          {adminKey ? 'Kas · halaman bendahara' : `Kas · bendahara ${kas.payee.name}`}
        </p>
        <h1>{kas.title}</h1>
        <p className="lede">
          {formatRupiah(kas.amount)} per orang tiap bulan, paling lambat tanggal {kas.dueDay}. Mulai{' '}
          {formatMonth(kas.startMonth)}
          {kas.closedMonth ? `, berhenti ${formatMonth(kas.closedMonth)}` : ''}.
        </p>
        {kas.note && <p className="lede">{kas.note}</p>}
        {own && (
          <Notice>
            Ini kas buatanmu. <Link to={`/kas/${id}/kelola`}>Buka halaman bendahara</Link>
          </Notice>
        )}
      </header>

      <dl className="ledger">
        <div className="ledger__cash">
          <dt>{kas.closedMonth ? 'Sisa kas' : 'Kas sekarang'}</dt>
          <dd className="mono">{formatRupiah(sum.cash)}</dd>
        </div>
        <div>
          <dt>Masuk</dt>
          <dd className="mono">{formatRupiah(sum.collected)}</dd>
        </div>
        <div>
          <dt>Keluar</dt>
          <dd className="mono">{formatRupiah(sum.spent)}</dd>
        </div>
        <div>
          <dt>{kas.closedMonth ? 'Belum ditagih' : 'Telat'}</dt>
          <dd className={`mono${unpaid > 0 ? ' hl' : ''}`}>{formatRupiah(unpaid)}</dd>
        </div>
      </dl>

      {problem && (
        <div className="kas-alert">
          <Notice tone="error">{problem}</Notice>
        </div>
      )}
      {sum.cash < 0 && (
        <div className="kas-alert">
          <Notice tone="warn">
            Pengeluaran lebih besar dari uang yang masuk. Cek lagi catatan, atau ada yang menalangi.
          </Notice>
        </div>
      )}

      <div className="kas-main">
        {kas.closedMonth && <KasClosing {...ctx} />}
        <KasMembers {...ctx} />
        <KasExpenses {...ctx} />
      </div>

      <aside className="kas-side">
        {adminKey ? (
          <AdminSide {...ctx} />
        ) : (
          !kas.closedMonth && (
            <section className="card" aria-labelledby="pay">
              <h2 id="pay" className="card__title">
                Bayar ke {kas.payee.name}
              </h2>
              <PayInfo bill={kas} amount={kas.amount} qrisSrc={kasApi.qrisUrl(id, kas.updatedAt)} />
              <p className="hint">Setelah transfer, kabari bendahara supaya dicatat.</p>
            </section>
          )
        )}
      </aside>
    </div>
  );
}

function AdminSide(ctx: KasCtx) {
  const { kas, sum, adminKey, busy, run, act } = ctx;
  const key = adminKey!;
  const link = absolute(`/kas/${kas.id}`);
  const [payee, setPayee] = useState({
    name: kas.payee.name,
    bank: kas.payee.bank,
    number: kas.payee.number,
    holder: kas.payee.holder,
  });
  const [qris, setQris] = useState<Blob | null>(null);
  const [problem, setProblem] = useState('');

  return (
    <>
      <section className="card" aria-labelledby="share">
        <h2 id="share" className="card__title">
          Link untuk anggota
        </h2>
        <div className="linkbox">
          <code>{link.replace(/^https?:\/\//, '')}</code>
          <CopyButton text={link} label="Salin" />
        </div>
        <a
          className="btn btn--wa"
          href={whatsappUrl(kasMessage(kas, sum, link))}
          target="_blank"
          rel="noopener noreferrer"
        >
          {kas.closedMonth ? 'Kirim hasil ke WhatsApp' : 'Kirim rekap ke WhatsApp'}
        </a>
        <p className="hint">Anggota bisa melihat status bayar dan semua pengeluaran, tanpa bisa mengubah.</p>
      </section>

      {!kas.closedMonth && <KasClosing {...ctx} />}

      <section className="card card--quiet" aria-labelledby="more">
        <h2 id="more" className="card__title">
          Lainnya
        </h2>
        <details className="fold">
          <summary>Rekening dan QRIS</summary>
          <PayeeFields
            nameLabel="Nama bendahara"
            value={payee}
            onChange={setPayee}
            qris={qris}
            onQris={setQris}
            savedQris={kas.payee.hasQris ? kasApi.qrisUrl(kas.id, kas.updatedAt) : null}
            onRemoveSavedQris={() => void run(() => kasApi.setQris(kas.id, key, null))}
          />
          <button
            type="button"
            className="btn btn--dark"
            disabled={busy || !payee.name.trim()}
            onClick={() =>
              void run(async () => {
                let next = await kasApi.act(kas.id, key, { type: 'rekening', payee });
                if (qris) next = await kasApi.setQris(kas.id, key, await shrinkPhoto(qris, 1000, 380_000));
                setQris(null);
                return next;
              })
            }
          >
            Simpan rekening
          </button>
        </details>
        <details className="fold">
          <summary>Buka halaman ini di HP lain</summary>
          <p className="hint">Link ini memberi akses penuh ke halaman bendahara. Jangan dibagikan ke grup.</p>
          <CopyButton text={`${link}/kelola#k=${key}`} label="Salin link kelola" className="btn btn--ghost" />
        </details>
        {kas.closedMonth && (
          <button
            type="button"
            className="btn btn--ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Buka lagi kas ini? Tanda "sudah diserahkan" akan dikosongkan.'))
                void act({ type: 'buka' });
            }}
          >
            Buka lagi kas
          </button>
        )}
        <button
          type="button"
          className="btn btn--danger"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm('Hapus kas ini beserta semua catatannya? Tidak bisa dikembalikan.')) return;
            try {
              await kasApi.remove(kas.id, key);
              store.forgetOwnBill(kas.id);
              navigate('/', { replace: true });
            } catch (err) {
              setProblem(err instanceof ApiError ? err.message : 'Gagal menghapus.');
            }
          }}
        >
          Hapus kas
        </button>
        {problem && <Notice tone="error">{problem}</Notice>}
      </section>
    </>
  );
}
