import { useEffect, useState, type FormEvent } from 'react';
import type { NewBill } from '../shared/model';
import { MoneyInput } from '../components/MoneyInput';
import { emptyPayee, PayeeFields } from '../components/PayeeFields';
import { Notice } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { navigate } from '../lib/router';
import { store } from '../lib/store';

interface Draft {
  title: string;
  amount: number;
  dueDate: string;
  note: string;
  names: string;
  payee: NewBill['payee'];
}

const emptyDraft = (): Draft => ({
  title: '',
  amount: 0,
  dueDate: '',
  note: '',
  names: '',
  payee: store.lastPayee() ?? emptyPayee(),
});

/** Membaca daftar nama yang ditempel dari grup WA, termasuk yang bernomor "1. Rina". */
export const parseNames = (text: string): string[] => [
  ...new Map(
    text
      .split(/[\n,;]+/)
      .map((n) =>
        n
          .replace(/^\s*(?:[-*•]|\d+[.)]?)\s*/, '')
          .trim()
          .slice(0, 40),
      )
      .filter(Boolean)
      .map((n) => [n.toLowerCase(), n] as const),
  ).values(),
];

export function NewIuran() {
  const [draft, setDraft] = useState<Draft>(() => store.draft<Draft>('iuran') ?? emptyDraft());
  const [qris, setQris] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => store.saveDraft('iuran', draft), [draft]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const names = parseNames(draft.names);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!draft.title.trim()) return setError('Tulis nama iurannya dulu.');
    if (draft.amount <= 0) return setError('Isi nominal iuran per orang.');
    if (names.length === 0) return setError('Tempel daftar nama anggota.');
    if (!draft.payee.name.trim()) return setError('Tulis nama bendahara.');
    setBusy(true);
    try {
      const { bill, key } = await api.create({
        kind: 'iuran',
        title: draft.title.trim(),
        note: draft.note.trim(),
        payee: draft.payee,
        items: [],
        charges: { service: 0, tax: 0, discount: 0, delivery: 0 },
        options: { mode: 'menu', roundTo: 0, treated: [] },
        amount: draft.amount,
        dueDate: draft.dueDate || null,
        members: names,
      });
      store.saveOwnBill({ id: bill.id, kind: 'iuran', title: bill.title, key, createdAt: bill.createdAt });
      store.saveLastPayee(draft.payee);
      if (qris)
        await api.setQris(bill.id, key, await shrinkPhoto(qris, 1000, 380_000)).catch(() => undefined);
      store.saveDraft('iuran', null);
      navigate(`/t/${bill.id}/kelola`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat tagihan. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <form className="page" onSubmit={submit}>
      <header className="page__head">
        <p className="eyebrow">Iuran kelompok</p>
        <h1>Bendahara cukup sekali bikin, sistem yang ngingetin.</h1>
      </header>

      <section className="card" aria-labelledby="i-info">
        <h2 id="i-info" className="card__title">
          <span className="step">1</span> Iurannya
        </h2>
        <div className="field">
          <label htmlFor="i-title">Nama iuran</label>
          <input
            id="i-title"
            className="input"
            placeholder="mis. Kas kelas Desember"
            maxLength={60}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="i-amount">Per orang</label>
            <MoneyInput id="i-amount" value={draft.amount} onChange={(amount) => set({ amount })} />
          </div>
          <div className="field">
            <label htmlFor="i-due">Tenggat (boleh dikosongkan)</label>
            <input
              id="i-due"
              className="input"
              type="date"
              value={draft.dueDate}
              onChange={(e) => set({ dueDate: e.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="i-note">Catatan untuk anggota (boleh dikosongkan)</label>
          <input
            id="i-note"
            className="input"
            maxLength={240}
            placeholder="mis. Untuk fotokopi modul dan konsumsi rapat"
            value={draft.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
      </section>

      <section className="card" aria-labelledby="i-names">
        <h2 id="i-names" className="card__title">
          <span className="step">2</span> Anggota
        </h2>
        <div className="field">
          <label htmlFor="i-list">Tempel daftar nama, satu nama per baris</label>
          <textarea
            id="i-list"
            className="input textarea"
            rows={6}
            placeholder={'1. Rina\n2. Budi\n3. Dewi'}
            value={draft.names}
            onChange={(e) => set({ names: e.target.value })}
          />
          <p className="hint">
            {names.length > 0
              ? `${names.length} orang · total ${formatRupiah(names.length * draft.amount)}`
              : 'Nomor urut dan tanda strip dari daftar WA otomatis dibuang.'}
          </p>
        </div>
      </section>

      <section className="card" aria-labelledby="i-rek">
        <h2 id="i-rek" className="card__title">
          <span className="step">3</span> Uang ditransfer ke
        </h2>
        <PayeeFields
          nameLabel="Nama bendahara"
          value={draft.payee}
          onChange={(payee) => set({ payee })}
          qris={qris}
          onQris={setQris}
        />
      </section>

      <div className="submit-bar">
        <div>
          <span className="hint">Terkumpul nanti</span>
          <strong className="mono">{formatRupiah(names.length * draft.amount)}</strong>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn btn--accent" type="submit" disabled={busy}>
          {busy ? 'Membuat link…' : 'Buat link iuran'}
        </button>
      </div>
    </form>
  );
}
