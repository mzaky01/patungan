import { useEffect, useMemo, useState } from 'react';
import { Charges } from './components/Charges';
import { Items } from './components/Items';
import { People } from './components/People';
import { Summary } from './components/Summary';
import { formatRupiah } from './lib/format';
import { newId } from './lib/id';
import { splitBill, type Item } from './lib/split';
import { emptyBill, loadBill, saveBill, type BillState } from './lib/storage';

export default function App() {
  const [bill, setBill] = useState<BillState>(loadBill);

  useEffect(() => saveBill(bill), [bill]);

  const result = useMemo(() => splitBill(bill.people, bill.items, bill.charges), [bill]);

  const update = (patch: Partial<BillState>) => setBill((b) => ({ ...b, ...patch }));

  const updateItem = (id: string, fn: (item: Item) => Item) =>
    setBill((b) => ({ ...b, items: b.items.map((item) => (item.id === id ? fn(item) : item)) }));

  const toggleSharer = (itemId: string, personId: string) =>
    updateItem(itemId, (item) => {
      const next = item.sharedBy.includes(personId)
        ? item.sharedBy.filter((id) => id !== personId)
        : [...item.sharedBy, personId];
      return { ...item, sharedBy: next.length === bill.people.length ? [] : next };
    });

  const removePerson = (id: string) =>
    setBill((b) => ({
      ...b,
      people: b.people.filter((p) => p.id !== id),
      items: b.items.map((item) => ({ ...item, sharedBy: item.sharedBy.filter((pid) => pid !== id) })),
      payerId: b.payerId === id ? null : b.payerId,
    }));

  const reset = () => {
    if (bill.items.length === 0 && bill.people.length === 0) return;
    if (window.confirm('Mulai dari awal? Semua data di tagihan ini akan dihapus.')) setBill(emptyBill());
  };

  return (
    <>
      <header className="top">
        <div className="top__brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={32} height={32} />
          <span>Patungan</span>
        </div>
        <button className="link-btn" type="button" onClick={reset}>
          Mulai baru
        </button>
      </header>

      <main className="layout">
        <div className="intro">
          <h1>Bagi tagihan tanpa hitung manual.</h1>
          <p>
            Masukkan siapa yang ikut dan apa yang dipesan. Pajak, servis, diskon, dan ongkir ikut dibagi adil.
          </p>
          <label className="sr-only" htmlFor="bill-title">
            Nama acara
          </label>
          <input
            id="bill-title"
            className="input input--title"
            placeholder="Makan di mana? (opsional)"
            value={bill.title}
            maxLength={40}
            onChange={(e) => update({ title: e.target.value })}
          />
        </div>

        <div className="steps">
          <People
            people={bill.people}
            onAdd={(name) => update({ people: [...bill.people, { id: newId(), name }] })}
            onRemove={removePerson}
          />
          <Items
            items={bill.items}
            people={bill.people}
            onAdd={(item) => update({ items: [...bill.items, { ...item, id: newId(), sharedBy: [] }] })}
            onRemove={(id) => update({ items: bill.items.filter((item) => item.id !== id) })}
            onToggleSharer={toggleSharer}
            onShareAll={(id) => updateItem(id, (item) => ({ ...item, sharedBy: [] }))}
            onScan={(scanned, charges) =>
              setBill((b) => ({
                ...b,
                items: [...b.items, ...scanned.map((item) => ({ ...item, id: newId(), sharedBy: [] }))],
                charges: { ...b.charges, ...charges },
              }))
            }
          />
          <Charges charges={bill.charges} onChange={(charges) => update({ charges })} />
        </div>

        <Summary
          result={result}
          title={bill.title}
          payerId={bill.payerId}
          onPayerChange={(payerId) => update({ payerId })}
        />
      </main>

      {result.total > 0 && (
        <a className="dock" href="#hasil">
          <span>Total {formatRupiah(result.total)}</span>
          <span className="dock__cta">Lihat bagian tiap orang ↓</span>
        </a>
      )}

      <footer className="foot">
        Data tersimpan di HP-mu saja, tidak dikirim ke mana pun. Dibuat oleh{' '}
        <a href="https://zakyrasya.zaky.workers.dev" target="_blank" rel="noopener noreferrer">
          Zaky
        </a>
        .
      </footer>
    </>
  );
}
