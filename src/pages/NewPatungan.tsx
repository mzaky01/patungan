import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Charges, Item, NewBill, SplitOptions } from '../shared/model';
import { ChargesEditor } from '../components/ChargesEditor';
import { ChargesSummary } from '../components/ChargesSummary';
import { ItemsEditor } from '../components/ItemsEditor';
import { emptyPayee, PayeeFields } from '../components/PayeeFields';
import { ReceiptReader } from '../components/ReceiptReader';
import { Notice, Segmented } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { shrinkPhoto } from '../lib/image';
import { navigate } from '../lib/router';
import { chargesTotal, defaultOptions, lineTotal } from '../lib/split';
import { store } from '../lib/store';

interface Draft {
  title: string;
  items: Item[];
  charges: Charges;
  options: SplitOptions;
  names: string[];
  payee: NewBill['payee'];
  source: 'foto' | 'manual' | null;
  printedTotal: number | null;
}

const emptyDraft = (): Draft => ({
  title: '',
  items: [],
  charges: { service: 0, tax: 0, discount: 0, delivery: 0 },
  options: defaultOptions(),
  names: [],
  payee: store.lastPayee() ?? emptyPayee(),
  source: null,
  printedTotal: null,
});

const loadDraft = (): Draft => {
  const saved = store.draft<Draft>('patungan');
  if (!saved) return emptyDraft();
  return {
    ...emptyDraft(),
    ...saved,
    source: saved.source ?? (saved.items.length ? 'manual' : null),
    printedTotal: saved.printedTotal ?? null,
  };
};

export function NewPatungan() {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [editCharges, setEditCharges] = useState(false);
  const [nameError, setNameError] = useState('');
  const [qris, setQris] = useState<Blob | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => store.saveDraft('patungan', draft), [draft]);

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    if (patch.payee) setNameError('');
  };
  const hasItems = draft.items.length > 0;
  const subtotal = useMemo(() => draft.items.reduce((s, i) => s + lineTotal(i), 0), [draft.items]);
  const total = chargesTotal(subtotal, draft.charges);
  const people = draft.names.length + 1;

  const addNames = (raw: string) => {
    const fresh = raw
      .split(/[\n,;]+/)
      .map((n) =>
        n
          .replace(/^\s*[-\d.)]+\s*/, '')
          .trim()
          .slice(0, 40),
      )
      .filter((n) => n && !draft.names.some((x) => x.toLowerCase() === n.toLowerCase()));
    if (fresh.length) set({ names: [...draft.names, ...new Set(fresh)].slice(0, 59) });
    setNameInput('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!hasItems) return;
    if (!draft.payee.name.trim()) {
      setNameError('Tulis nama kamu, supaya teman tahu transfer ke siapa.');
      return document.getElementById('payee-name')?.focus();
    }
    setBusy(true);
    try {
      const { bill, key } = await api.create({
        kind: 'patungan',
        title: draft.title.trim() || 'Patungan makan',
        note: '',
        payee: draft.payee,
        items: draft.items,
        charges: draft.charges,
        options: draft.options,
        amount: 0,
        dueDate: null,
        members: draft.names,
      });
      store.saveOwnBill({ id: bill.id, kind: 'patungan', title: bill.title, key, createdAt: bill.createdAt });
      store.saveLastPayee(draft.payee);
      if (qris)
        await api.setQris(bill.id, key, await shrinkPhoto(qris, 1000, 380_000)).catch(() => undefined);
      store.saveDraft('patungan', null);
      navigate(`/t/${bill.id}/kelola`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat tagihan. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <form className="page" onSubmit={submit}>
      <header className="page__head">
        <p className="eyebrow">Patungan bareng teman</p>
        <h1>Talangin dulu, biar link yang nagih.</h1>
        <label className="sr-only" htmlFor="title">
          Nama acara
        </label>
        <input
          id="title"
          className="input input--title"
          placeholder="Makan di mana? mis. Mie Aceh Titi Bobrok"
          maxLength={60}
          value={draft.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </header>

      <section className="card" aria-labelledby="s-struk">
        <h2 id="s-struk" className="card__title">
          {draft.source === 'manual' ? 'Menu' : 'Struk'}
        </h2>
        {draft.source !== null && (
          <ItemsEditor
            items={draft.items}
            addHidden={draft.source === 'foto'}
            onChange={(items) => set({ items })}
          />
        )}
        {draft.source !== 'manual' && (
          <ReceiptReader
            compact={draft.source === 'foto'}
            onManual={hasItems ? undefined : () => set({ source: 'manual' })}
            onApply={(items, charges, printedTotal) => {
              setEditCharges(false);
              const first = draft.source !== 'foto';
              const sumCharges = (c: Charges): Charges =>
                first
                  ? c
                  : {
                      service: draft.charges.service + c.service,
                      tax: draft.charges.tax + c.tax,
                      discount: draft.charges.discount + c.discount,
                      delivery: draft.charges.delivery + c.delivery,
                    };
              const prevTotal = first ? 0 : draft.printedTotal;
              set({
                items: [...draft.items, ...items],
                source: 'foto',
                charges: charges ? sumCharges(charges) : draft.charges,
                printedTotal:
                  charges && printedTotal !== null && prevTotal !== null ? prevTotal + printedTotal : null,
              });
            }}
          />
        )}
        {draft.source === 'manual' && !hasItems && (
          <button type="button" className="link-btn" onClick={() => set({ source: null })}>
            Pakai foto struk saja
          </button>
        )}
      </section>

      {hasItems && (
        <section className="card" aria-labelledby="s-biaya">
          <h2 id="s-biaya" className="card__title">
            {draft.source === 'foto' && !editCharges ? 'Rincian dari struk' : 'Pajak, servis, diskon, ongkir'}
          </h2>
          {draft.source === 'foto' && !editCharges ? (
            <ChargesSummary
              charges={draft.charges}
              subtotal={subtotal}
              printedTotal={draft.printedTotal}
              onEdit={() => setEditCharges(true)}
            />
          ) : (
            <ChargesEditor
              charges={draft.charges}
              subtotal={subtotal}
              optional={draft.source === 'manual'}
              onChange={(charges) => set({ charges })}
            />
          )}
          {draft.source === 'foto' && editCharges && (
            <button type="button" className="link-btn" onClick={() => setEditCharges(false)}>
              Selesai
            </button>
          )}
        </section>
      )}

      {hasItems && (
        <>
          <section className="card" aria-labelledby="s-bagi">
            <h2 id="s-bagi" className="card__title">
              Cara bagi
            </h2>
            <Segmented
              legend="Pembagian"
              value={draft.options.mode}
              options={[
                { value: 'menu', label: 'Sesuai pesanan' },
                { value: 'rata', label: 'Bagi rata' },
              ]}
              onChange={(mode) => set({ options: { ...draft.options, mode } })}
            />
            <p className="hint">
              {draft.options.mode === 'menu'
                ? 'Tiap teman mencentang menunya sendiri lewat link. Pajak dan servis ikut proporsional.'
                : `Total dibagi sama besar ke semua yang ikut.`}
            </p>
            <Segmented
              legend="Pembulatan ke atas"
              value={draft.options.roundTo}
              options={[
                { value: 0, label: 'Pas' },
                { value: 500, label: 'Rp500' },
                { value: 1000, label: 'Rp1.000' },
              ]}
              onChange={(roundTo) => set({ options: { ...draft.options, roundTo } })}
            />
            <div className="field">
              <label htmlFor="names">Siapa saja yang ikut? (boleh dikosongkan)</label>
              <div className="row">
                <input
                  id="names"
                  className="input"
                  placeholder="Tulis nama, tekan Enter"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text');
                    if (/[\n,]/.test(text)) {
                      e.preventDefault();
                      addNames(text);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addNames(nameInput);
                    }
                  }}
                />
                <button type="button" className="btn btn--ghost" onClick={() => addNames(nameInput)}>
                  Tambah
                </button>
              </div>
              {draft.names.length > 0 && (
                <ul className="tags">
                  {draft.names.map((n) => (
                    <li key={n}>
                      {n}
                      <button
                        type="button"
                        aria-label={`Hapus ${n}`}
                        onClick={() => set({ names: draft.names.filter((x) => x !== n) })}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="hint">
                Teman yang belum ada di daftar bisa menulis namanya sendiri waktu membuka link.
              </p>
            </div>
            <p className="hint">
              Mau traktir yang ulang tahun? Atur setelah link dibuat, saat semua nama sudah masuk.
            </p>
          </section>

          <section className="card" aria-labelledby="s-rek">
            <h2 id="s-rek" className="card__title">
              Uang ditransfer ke
            </h2>
            <PayeeFields
              nameLabel="Nama kamu (yang nalangin)"
              value={draft.payee}
              onChange={(payee) => set({ payee })}
              nameError={nameError}
              qris={qris}
              onQris={setQris}
            />
          </section>

          {error && <Notice tone="error">{error}</Notice>}

          <div className="submit-bar">
            <div>
              <span className="hint">Total</span>
              <strong className="mono">{formatRupiah(total)}</strong>
              {draft.options.mode === 'rata' && people > 1 && (
                <span className="hint"> · ±{formatRupiah(total / people)}/orang</span>
              )}
            </div>
            <button className="btn btn--accent" type="submit" disabled={busy}>
              {busy ? 'Membuat link…' : 'Buat link tagihan'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
