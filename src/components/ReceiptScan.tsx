import { useEffect, useRef, useState } from 'react';
import { formatRupiah } from '../lib/format';
import { readReceiptText } from '../lib/ocr';
import {
  chargesFromReceipt,
  itemsTotal,
  parseReceipt,
  type ReceiptCharges,
  type ScannedItem,
  type ScannedReceipt,
} from '../lib/receipt';
import { MoneyInput } from './MoneyInput';

interface Props {
  onApply: (items: ScannedItem[], charges: ReceiptCharges) => void;
}

interface Row extends ScannedItem {
  key: number;
  keep: boolean;
}

type Stage =
  | { kind: 'idle' }
  | { kind: 'reading'; ratio: number; label: string }
  | { kind: 'review'; rows: Row[]; receipt: ScannedReceipt }
  | { kind: 'failed'; message: string };

const looksOff = (row: Row) => row.price % 50 !== 0 || row.name.length < 3;

export function ReceiptScan({ onApply }: Props) {
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [photo, setPhoto] = useState<string | null>(null);
  const [useCharges, setUseCharges] = useState(true);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (photo && URL.revokeObjectURL(photo)), [photo]);

  const read = async (file: File) => {
    setPhoto(URL.createObjectURL(file));
    setStage({ kind: 'reading', ratio: 0, label: 'Menyiapkan foto' });
    try {
      const text = await readReceiptText(file, (ratio, label) => setStage({ kind: 'reading', ratio, label }));
      const receipt = parseReceipt(text);
      if (receipt.items.length === 0) {
        setStage({
          kind: 'failed',
          message:
            'Menu di struk ini belum terbaca. Coba foto lebih dekat, lurus, dan terang, atau isi manual di bawah.',
        });
        return;
      }
      setUseCharges(true);
      setStage({
        kind: 'review',
        rows: receipt.items.map((item, key) => ({ ...item, key, keep: true })),
        receipt,
      });
    } catch {
      setStage({
        kind: 'failed',
        message: 'Pembaca struk gagal dimuat. Pastikan internet menyala, lalu coba lagi.',
      });
    }
  };

  const close = () => {
    setStage({ kind: 'idle' });
    setPhoto(null);
    if (input.current) input.current.value = '';
  };

  const updateRow = (key: number, patch: Partial<Row>) =>
    setStage((s) =>
      s.kind === 'review' ? { ...s, rows: s.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) } : s,
    );

  const picker = (
    <label className="scan-btn">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void read(file);
        }}
      />
      <span className="scan-btn__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10" />
        </svg>
      </span>
      <span>
        <strong>Foto atau unggah struk</strong>
        <small>Menu dan harga terisi otomatis. Foto tidak dikirim ke mana pun.</small>
      </span>
    </label>
  );

  if (stage.kind === 'idle') return picker;

  if (stage.kind === 'reading') {
    return (
      <div className="scan-panel" role="status" aria-live="polite">
        <p className="scan-panel__title">{stage.label}…</p>
        <div className="progress">
          <span style={{ width: `${Math.round(stage.ratio * 100)}%` }} />
        </div>
        <p className="hint">Pertama kali bisa agak lama karena pembaca struk perlu diunduh dulu.</p>
      </div>
    );
  }

  if (stage.kind === 'failed') {
    return (
      <div className="scan-panel">
        <p className="scan-panel__title">{stage.message}</p>
        <div className="row">
          <button className="btn btn--dark" type="button" onClick={() => input.current?.click()}>
            Coba foto lain
          </button>
          <button className="btn btn--ghost" type="button" onClick={close}>
            Tutup
          </button>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
          }}
        />
      </div>
    );
  }

  const kept = stage.rows.filter((r) => r.keep);
  const sum = itemsTotal(kept);
  const { subtotal } = stage.receipt;
  const matches = subtotal === undefined ? null : subtotal === itemsTotal(stage.rows);
  const charges = chargesFromReceipt(stage.receipt, sum);
  const chargeLines = [
    charges.servicePct
      ? `Servis ${charges.servicePct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
      : null,
    charges.taxPct ? `Pajak ${charges.taxPct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : null,
    charges.discount ? `Diskon ${formatRupiah(charges.discount)}` : null,
    charges.delivery ? `Ongkir ${formatRupiah(charges.delivery)}` : null,
  ].filter(Boolean);

  return (
    <div className="scan-panel">
      <div className="scan-panel__head">
        <p className="scan-panel__title">Cek hasil bacaan</p>
        {photo && (
          <details className="scan-photo">
            <summary>Lihat foto</summary>
            <img src={photo} alt="Foto struk yang diunggah" />
          </details>
        )}
      </div>

      {matches === true && <p className="note note--ok">Jumlah menu sama dengan subtotal di struk.</p>}
      {matches === false && (
        <p className="note note--warn">
          Jumlah menu {formatRupiah(itemsTotal(stage.rows))}, subtotal di struk {formatRupiah(subtotal!)}. Cek
          lagi harga yang ditandai atau yang terlewat.
        </p>
      )}

      <ul className="scan-rows">
        {stage.rows.map((row) => (
          <li key={row.key} className={looksOff(row) ? 'scan-row scan-row--off' : 'scan-row'}>
            <input
              type="checkbox"
              checked={row.keep}
              aria-label={`Pakai ${row.name}`}
              onChange={(e) => updateRow(row.key, { keep: e.target.checked })}
            />
            <input
              className="input scan-row__name"
              value={row.name}
              aria-label="Nama menu"
              onChange={(e) => updateRow(row.key, { name: e.target.value })}
            />
            <input
              className="input scan-row__qty"
              type="number"
              inputMode="numeric"
              min={1}
              value={row.qty}
              aria-label="Jumlah"
              onChange={(e) => updateRow(row.key, { qty: Math.max(1, Number(e.target.value)) })}
            />
            <div className="scan-row__price">
              <MoneyInput
                id={`scan-price-${row.key}`}
                value={row.price}
                onChange={(price) => updateRow(row.key, { price })}
              />
            </div>
          </li>
        ))}
      </ul>

      {chargeLines.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={useCharges} onChange={(e) => setUseCharges(e.target.checked)} />
          <span>Pakai juga dari struk: {chargeLines.join(', ')}</span>
        </label>
      )}

      <div className="row">
        <button
          className="btn btn--dark grow"
          type="button"
          disabled={kept.length === 0}
          onClick={() => {
            onApply(
              kept
                .filter((r) => r.name.trim() && r.price > 0)
                .map(({ name, qty, price }) => ({ name: name.trim(), qty, price })),
              useCharges ? charges : {},
            );
            close();
          }}
        >
          Masukkan {kept.length} menu
        </button>
        <button className="btn btn--ghost" type="button" onClick={close}>
          Batal
        </button>
      </div>
    </div>
  );
}
