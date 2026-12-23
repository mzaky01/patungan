import { useEffect, useState, type FormEvent } from 'react';
import { MoneyInput } from '../components/MoneyInput';
import { emptyPayee, PayeeFields } from '../components/PayeeFields';
import { FieldError, Notice } from '../components/ui';
import { ApiError, kasApi } from '../lib/api';
import { formatMonth, formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { navigate } from '../lib/router';
import { store } from '../lib/store';
import { addMonths, KAS_LIMITS, todayWib, type NewKas as KasInput } from '../shared/kas';
import { parseNames } from './NewIuran';

interface Draft {
  title: string;
  amount: number;
  dueDay: number;
  startMonth: string;
  note: string;
  names: string;
  payee: KasInput['payee'];
}

type Errors = Partial<Record<'title' | 'amount' | 'names' | 'payee', string>>;

const FIELD_IDS = { title: 'k-title', amount: 'k-amount', names: 'k-list', payee: 'payee-name' };

export function NewKas() {
  const thisMonth = todayWib().slice(0, 7);
  const [draft, setDraft] = useState<Draft>(
    () =>
      store.draft<Draft>('kas') ?? {
        title: '',
        amount: 0,
        dueDay: 10,
        startMonth: thisMonth,
        note: '',
        names: '',
        payee: store.lastPayee() ?? emptyPayee(),
      },
  );
  const [qris, setQris] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState('');

  useEffect(() => store.saveDraft('kas', draft), [draft]);
  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  const names = parseNames(draft.names);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const found: Errors = {};
    if (!draft.title.trim()) found.title = 'Tulis nama kasnya.';
    if (draft.amount <= 0) found.amount = 'Isi iuran per bulan.';
    if (names.length === 0) found.names = 'Tempel minimal satu nama anggota.';
    if (!draft.payee.name.trim()) found.payee = 'Tulis nama bendahara.';
    setErrors(found);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) return document.getElementById(FIELD_IDS[first])?.focus();
    setBusy(true);
    try {
      const { names: _, ...fields } = draft;
      const { kas, key } = await kasApi.create({ ...fields, members: names });
      store.saveOwnBill({ id: kas.id, kind: 'kas', title: kas.title, key, createdAt: kas.createdAt });
      store.saveLastPayee(draft.payee);
      if (qris)
        await kasApi.setQris(kas.id, key, await shrinkPhoto(qris, 1000, 380_000)).catch(() => undefined);
      store.saveDraft('kas', null);
      navigate(`/kas/${kas.id}/kelola`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat kas. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <form className="page" onSubmit={submit}>
      <header className="page__head">
        <p className="eyebrow">Kas kelompok</p>
        <h1>Kas bulanan yang jelas, sampai hari terakhirnya.</h1>
      </header>

      <section className="card" aria-labelledby="k-info">
        <h2 id="k-info" className="card__title">
          Kasnya
        </h2>
        <div className="field">
          <label htmlFor="k-title">Nama kas</label>
          <input
            id="k-title"
            className="input"
            placeholder="mis. Kas kelas 11 IPA"
            maxLength={60}
            value={draft.title}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? 'k-title-error' : undefined}
            onChange={(e) => set({ title: e.target.value })}
          />
          {errors.title && <FieldError id="k-title-error">{errors.title}</FieldError>}
        </div>
        <div className="field">
          <label htmlFor="k-amount">Iuran per orang per bulan</label>
          <MoneyInput
            id="k-amount"
            value={draft.amount}
            error={errors.amount}
            onChange={(amount) => set({ amount })}
          />
          {errors.amount && <FieldError id="k-amount-error">{errors.amount}</FieldError>}
          <p className="hint">
            Nominal tidak bisa diubah setelah kas dibuat, supaya hitungan lama tetap pas.
          </p>
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="k-start">Mulai bulan</label>
            <select
              id="k-start"
              className="input"
              value={draft.startMonth}
              onChange={(e) => set({ startMonth: e.target.value })}
            >
              {Array.from({ length: KAS_LIMITS.monthsBack + 1 }, (_, i) => addMonths(thisMonth, -i)).map(
                (m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ),
              )}
            </select>
          </div>
          <div className="field">
            <label htmlFor="k-due">Paling lambat tiap tanggal</label>
            <select
              id="k-due"
              className="input"
              value={draft.dueDay}
              onChange={(e) => set({ dueDay: Number(e.target.value) })}
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="k-note">Catatan untuk anggota (boleh dikosongkan)</label>
          <input
            id="k-note"
            className="input"
            maxLength={240}
            placeholder="mis. Untuk galon, fotokopi, dan acara akhir tahun"
            value={draft.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
      </section>

      <section className="card" aria-labelledby="k-names">
        <h2 id="k-names" className="card__title">
          Anggota
        </h2>
        <div className="field">
          <label htmlFor="k-list">Tempel daftar nama, satu nama per baris</label>
          <textarea
            id="k-list"
            className="input textarea"
            rows={6}
            placeholder={'1. Rina\n2. Budi\n3. Dewi'}
            value={draft.names}
            aria-invalid={errors.names ? true : undefined}
            aria-describedby={errors.names ? 'k-list-error' : undefined}
            onChange={(e) => set({ names: e.target.value })}
          />
          {errors.names && <FieldError id="k-list-error">{errors.names}</FieldError>}
          <p className="hint">
            {names.length > 0
              ? `${names.length} orang · ${formatRupiah(names.length * draft.amount)} per bulan`
              : 'Nomor urut dan tanda strip dari daftar WA otomatis dibuang.'}
          </p>
        </div>
      </section>

      <section className="card" aria-labelledby="k-rek">
        <h2 id="k-rek" className="card__title">
          Uang ditransfer ke
        </h2>
        <PayeeFields
          nameLabel="Nama bendahara"
          value={draft.payee}
          onChange={(payee) => set({ payee })}
          nameError={errors.payee}
          qris={qris}
          onQris={setQris}
        />
      </section>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="submit-bar">
        <div>
          <span className="hint">Masuk tiap bulan</span>
          <strong className="mono">{formatRupiah(names.length * draft.amount)}</strong>
        </div>
        <button className="btn btn--accent" type="submit" disabled={busy}>
          {busy ? 'Membuat…' : 'Buat kas'}
        </button>
      </div>
    </form>
  );
}
