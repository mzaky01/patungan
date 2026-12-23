import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, kasApi } from '../../lib/api';
import { formatDate, formatRupiah } from '../../lib/format';
import { shrinkPhoto } from '../../lib/image';
import type { KasCtx } from '../../pages/KasPage';
import { KAS_LIMITS, todayWib } from '../../shared/kas';
import { MoneyInput } from '../MoneyInput';
import { FieldError, Spinner } from '../ui';

export function KasExpenses(ctx: KasCtx) {
  const { kas, adminKey, busy, act } = ctx;
  const open = adminKey && !kas.closedMonth;
  const rows = [...kas.expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section className="card" aria-labelledby="expenses">
      <h2 id="expenses" className="card__title">
        Pengeluaran
      </h2>
      {open && <AddExpense {...ctx} />}
      {rows.length === 0 ? (
        <p className="hint">Belum ada pengeluaran tercatat.</p>
      ) : (
        <ul className="expenses">
          {rows.map((e) => (
            <li key={e.id}>
              {e.hasPhoto ? (
                <a
                  className="expenses__photo"
                  href={kasApi.photoUrl(kas.id, e.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img src={kasApi.photoUrl(kas.id, e.id)} alt={`Foto ${e.desc}`} loading="lazy" />
                </a>
              ) : (
                <span className="expenses__photo expenses__photo--none" aria-hidden="true">
                  Rp
                </span>
              )}
              <span className="expenses__text">
                <strong>{e.desc}</strong>
                <small>{formatDate(e.date)}</small>
              </span>
              <span className="mono">{formatRupiah(e.amount)}</span>
              {open && (
                <button
                  type="button"
                  className="icon-btn"
                  disabled={busy}
                  aria-label={`Hapus pengeluaran ${e.desc}`}
                  onClick={() => {
                    if (window.confirm(`Hapus pengeluaran "${e.desc}"?`))
                      void act({ type: 'hapusPengeluaran', expenseId: e.id });
                  }}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AddExpense({ kas, adminKey, busy, run }: KasCtx) {
  const [desc, setDesc] = useState('');
  const [date, setDate] = useState(todayWib());
  const [amount, setAmount] = useState(0);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ desc?: string; amount?: string }>({});

  useEffect(() => {
    if (!photo) return setPreview('');
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const choose = async (file: File) => {
    setMessage('');
    try {
      setPhoto(await shrinkPhoto(file, 1600, KAS_LIMITS.photoBytes - 20_000));
    } catch {
      setMessage('Foto tidak bisa dibuka. Coba foto lain.');
    }
  };

  const read = async () => {
    setReading(true);
    setMessage('');
    try {
      const scan = await api.readReceipt(photo!);
      const total = scan.total ?? scan.subtotal ?? scan.items.reduce((s, i) => s + i.lineTotal, 0);
      setAmount(total);
      setErrors((e) => ({ ...e, amount: undefined }));
      setMessage(`Terbaca ${formatRupiah(total)}. Cocokkan dulu dengan struknya.`);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Struk belum terbaca. Isi nominal sendiri.');
    } finally {
      setReading(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = {
      desc: desc.trim() ? undefined : 'Tulis barang atau kegiatannya.',
      amount: amount > 0 ? undefined : 'Isi nominalnya.',
    };
    setErrors(found);
    if (found.desc || found.amount) return;
    const input = { desc: desc.trim(), date, amount, photo };
    if (await run(() => kasApi.addExpense(kas.id, adminKey!, input))) {
      setDesc('');
      setAmount(0);
      setPhoto(null);
      setMessage('');
    }
  };

  return (
    <form className="expense-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="x-desc">Keterangan</label>
        <input
          id="x-desc"
          className="input"
          maxLength={80}
          placeholder="Barang atau kegiatan, mis. galon air"
          value={desc}
          aria-invalid={errors.desc ? true : undefined}
          aria-describedby={errors.desc ? 'x-desc-error' : undefined}
          onChange={(e) => {
            setDesc(e.target.value);
            setErrors((x) => ({ ...x, desc: undefined }));
          }}
        />
        {errors.desc && <FieldError id="x-desc-error">{errors.desc}</FieldError>}
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="x-amount">Nominal</label>
          <MoneyInput
            id="x-amount"
            value={amount}
            error={errors.amount}
            onChange={(v) => {
              setAmount(v);
              setErrors((x) => ({ ...x, amount: undefined }));
            }}
          />
          {errors.amount && <FieldError id="x-amount-error">{errors.amount}</FieldError>}
        </div>
        <div className="field">
          <label htmlFor="x-date">Tanggal</label>
          <input
            id="x-date"
            type="date"
            className="input"
            required
            max={todayWib()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      {preview ? (
        <figure className="qris-thumb">
          <img src={preview} alt="Foto yang akan disimpan" />
          <figcaption>
            <button type="button" className="chip-btn" disabled={reading} onClick={() => void read()}>
              Baca nominal dari struk
            </button>
            <button type="button" className="chip-btn chip-btn--danger" onClick={() => setPhoto(null)}>
              Buang foto
            </button>
          </figcaption>
        </figure>
      ) : (
        <label className="upload">
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void choose(file);
            }}
          />
          <span className="upload__plus" aria-hidden="true">
            +
          </span>
          <span>
            <strong>Foto struk atau kegiatan (boleh dilewati)</strong>
            <small>Bisa dilihat semua yang punya link kas.</small>
          </span>
        </label>
      )}
      {reading && <Spinner label="Membaca struk" />}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
      <button type="submit" className="btn btn--dark" disabled={busy || reading}>
        Catat pengeluaran
      </button>
    </form>
  );
}
