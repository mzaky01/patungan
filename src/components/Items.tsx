import { useState, type CSSProperties, type FormEvent } from 'react';
import { personColor } from '../lib/colors';
import { formatRupiah } from '../lib/format';
import type { Item, Person } from '../lib/split';
import type { ReceiptCharges, ScannedItem } from '../lib/receipt';
import { MoneyInput } from './MoneyInput';
import { ReceiptScan } from './ReceiptScan';

interface Props {
  items: Item[];
  people: Person[];
  onAdd: (item: Omit<Item, 'id' | 'sharedBy'>) => void;
  onRemove: (id: string) => void;
  onToggleSharer: (itemId: string, personId: string) => void;
  onShareAll: (itemId: string) => void;
  onScan: (items: ScannedItem[], charges: ReceiptCharges) => void;
}

export function Items({ items, people, onAdd, onRemove, onToggleSharer, onShareAll, onScan }: Props) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState(0);
  const [qty, setQty] = useState(1);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || price <= 0) return;
    onAdd({ name: name.trim(), price, qty: Math.max(1, qty) });
    setName('');
    setPrice(0);
    setQty(1);
  };

  return (
    <section className="card" aria-labelledby="items-title">
      <header className="card__head">
        <span className="step">2</span>
        <h2 id="items-title">Pesan apa saja?</h2>
      </header>

      <ReceiptScan onApply={onScan} />

      <p className="divider">
        <span>atau isi manual</span>
      </p>

      <form className="item-form" onSubmit={submit}>
        <div className="field item-form__name">
          <label htmlFor="item-name">Menu</label>
          <input
            id="item-name"
            className="input"
            placeholder="Nasi goreng"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="item-price">Harga satuan</label>
          <MoneyInput id="item-price" value={price} onChange={setPrice} />
        </div>
        <div className="field item-form__qty">
          <label htmlFor="item-qty">Jumlah</label>
          <input
            id="item-qty"
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
          />
        </div>
        <button
          className="btn btn--dark item-form__submit"
          type="submit"
          disabled={!name.trim() || price <= 0}
        >
          Tambah menu
        </button>
      </form>

      {items.length === 0 ? (
        <p className="hint">Belum ada menu.</p>
      ) : (
        <ul className="items">
          {items.map((item) => {
            const everyone = item.sharedBy.length === 0;
            return (
              <li key={item.id} className="item">
                <div className="item__top">
                  <div>
                    <p className="item__name">{item.name}</p>
                    <p className="item__meta">
                      {item.qty} × {formatRupiah(item.price)}
                    </p>
                  </div>
                  <p className="item__total">{formatRupiah(item.price * item.qty)}</p>
                  <button
                    className="icon-btn"
                    type="button"
                    aria-label={`Hapus ${item.name}`}
                    onClick={() => onRemove(item.id)}
                  >
                    ×
                  </button>
                </div>

                {people.length > 0 && (
                  <div className="sharers" role="group" aria-label={`Yang ikut makan ${item.name}`}>
                    <button
                      type="button"
                      className="sharer sharer--all"
                      aria-pressed={everyone}
                      onClick={() => onShareAll(item.id)}
                    >
                      Semua
                    </button>
                    {people.map((person, i) => (
                      <button
                        key={person.id}
                        type="button"
                        className="sharer"
                        style={{ '--c': personColor(i) } as CSSProperties}
                        aria-pressed={!everyone && item.sharedBy.includes(person.id)}
                        onClick={() => onToggleSharer(item.id, person.id)}
                      >
                        {person.name}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
