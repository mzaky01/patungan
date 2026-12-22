import { useState } from 'react';
import type { Item } from '../shared/model';
import { formatRupiah } from '../lib/format';
import { newId } from '../lib/id';
import { MoneyInput } from './MoneyInput';

interface Props {
  items: Item[];
  onChange: (items: Item[]) => void;
  addHidden?: boolean;
}

export const splitItem = (items: Item[], id: string): Item[] =>
  items.flatMap((item) =>
    item.id === id && item.qty > 1
      ? Array.from({ length: item.qty }, (_, i) => ({
          id: newId(),
          name: `${item.name} ${i + 1}`,
          price: item.price,
          qty: 1,
        }))
      : [item],
  );

export function ItemsEditor({ items, onChange, addHidden = false }: Props) {
  const [adding, setAdding] = useState(!addHidden);
  const [name, setName] = useState('');
  const [price, setPrice] = useState(0);
  const [qty, setQty] = useState(1);

  const add = () => {
    if (!name.trim() || price <= 0) return;
    onChange([...items, { id: newId(), name: name.trim().slice(0, 40), price, qty }]);
    setName('');
    setPrice(0);
    setQty(1);
  };

  const update = (id: string, patch: Partial<Item>) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  return (
    <div className="items-editor">
      {items.length > 0 && (
        <ul className="lines">
          {items.map((item) => (
            <li key={item.id} className="line">
              <input
                className="input line__name"
                value={item.name}
                aria-label="Nama menu"
                maxLength={40}
                onChange={(e) => update(item.id, { name: e.target.value })}
              />
              <div className="line__meta">
                <label className="qty">
                  <span className="sr-only">Jumlah {item.name}</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    value={item.qty}
                    onChange={(e) =>
                      update(item.id, {
                        qty: Math.min(99, Math.max(1, Math.round(Number(e.target.value)) || 1)),
                      })
                    }
                  />
                  <span aria-hidden="true">×</span>
                </label>
                <MoneyInput
                  id={`price-${item.id}`}
                  label={`Harga satuan ${item.name}`}
                  value={item.price}
                  onChange={(v) => update(item.id, { price: v })}
                />
              </div>
              <div className="line__foot">
                <span className="mono">{formatRupiah(item.price * item.qty)}</span>
                {item.qty > 1 && (
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => onChange(splitItem(items, item.id))}
                  >
                    Pecah jadi {item.qty}
                  </button>
                )}
                <button
                  type="button"
                  className="chip-btn chip-btn--danger"
                  onClick={() => onChange(items.filter((i) => i.id !== item.id))}
                >
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <div
          className="add-line"
          role="group"
          aria-label="Tambah menu"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              add();
            }
          }}
        >
          <div className="field add-line__name">
            <label htmlFor="new-item">Nama menu</label>
            <input
              id="new-item"
              className="input"
              placeholder="mis. Nasi goreng"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="new-qty">Jumlah</label>
            <input
              id="new-qty"
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={qty}
              onChange={(e) => setQty(Math.min(99, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
            />
          </div>
          <div className="field">
            <label htmlFor="new-price">Harga satuan</label>
            <MoneyInput id="new-price" value={price} onChange={setPrice} />
          </div>
          <button
            className="btn btn--ghost add-line__submit"
            type="button"
            onClick={add}
            disabled={!name.trim() || price <= 0}
          >
            Tambah
          </button>
        </div>
      ) : (
        <button type="button" className="link-btn" onClick={() => setAdding(true)}>
          + Tambah menu yang terlewat
        </button>
      )}
    </div>
  );
}
