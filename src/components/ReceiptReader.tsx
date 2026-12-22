import { useRef, useState } from 'react';
import type { Charges, Item, ScannedReceipt } from '../shared/model';
import { api, ApiError } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { newId } from '../lib/id';
import { BLUR_THRESHOLD, sharpness, shrinkPhoto } from '../lib/image';
import { chargesFromScan, checkReceipt, fromParsed, parseReceipt } from '../lib/receipt';
import { MoneyInput } from './MoneyInput';
import { Notice } from './ui';

interface Props {
  onApply: (items: Item[], charges: Charges | null, printedTotal: number | null) => void;
  onManual?: () => void;
  compact?: boolean;
}

interface Row {
  key: number;
  keep: boolean;
  name: string;
  qty: number;
  lineTotal: number;
}

type Stage =
  | { kind: 'idle' }
  | { kind: 'blurry'; file: File }
  | { kind: 'reading'; label: string }
  | { kind: 'review'; rows: Row[]; scan: ScannedReceipt }
  | { kind: 'failed'; message: string; file: File; canRetry: boolean };

let rowKey = 0;
const toRows = (scan: ScannedReceipt): Row[] => scan.items.map((i) => ({ ...i, key: rowKey++, keep: true }));

function merge(prev: ScannedReceipt, next: ScannedReceipt): ScannedReceipt {
  const tail = prev.items.slice(-3).map((i) => `${i.name.toLowerCase()}|${i.lineTotal}`);
  const fresh = next.items.filter(
    (i, idx) => idx > 2 || !tail.includes(`${i.name.toLowerCase()}|${i.lineTotal}`),
  );
  const pick = <K extends keyof ScannedReceipt>(k: K) => (next[k] ?? prev[k]) as ScannedReceipt[K];
  return {
    items: [...prev.items, ...fresh],
    subtotal: pick('subtotal'),
    service: pick('service'),
    tax: pick('tax'),
    discount: pick('discount'),
    delivery: pick('delivery'),
    rounding: pick('rounding'),
    total: pick('total'),
  };
}

export function ReceiptReader({ onApply, onManual, compact = false }: Props) {
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [useCharges, setUseCharges] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const appending = useRef<ScannedReceipt | null>(null);

  const showReview = (scan: ScannedReceipt) => {
    const merged = appending.current ? merge(appending.current, scan) : scan;
    appending.current = null;
    setUseCharges(true);
    setStage({ kind: 'review', rows: toRows(merged), scan: merged });
  };

  const readWithAi = async (file: File) => {
    setStage({ kind: 'reading', label: 'Membaca struk' });
    try {
      const photo = await shrinkPhoto(file);
      showReview(await api.readReceipt(photo));
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'Foto tidak bisa dibuka. Coba foto lain atau isi manual.';
      setStage({
        kind: 'failed',
        message,
        file,
        canRetry: !(error instanceof ApiError) || error.status !== 422,
      });
    }
  };

  const readOnPhone = async (file: File) => {
    setStage({ kind: 'reading', label: 'Membaca di HP, bisa sampai semenit' });
    try {
      const { readReceiptText } = await import('../lib/ocr');
      const text = await readReceiptText(file, (_, label) => setStage({ kind: 'reading', label }));
      const scan = fromParsed(parseReceipt(text));
      if (scan.items.length === 0) throw new Error('kosong');
      showReview(scan);
    } catch {
      setStage({
        kind: 'failed',
        message:
          'Menu di struk ini belum terbaca. Coba foto lebih dekat, lurus, dan terang, atau isi manual.',
        file,
        canRetry: false,
      });
    }
  };

  const choose = async (file: File) => {
    if (input.current) input.current.value = '';
    setStage({ kind: 'reading', label: 'Memeriksa foto' });
    let score = Infinity;
    try {
      score = await sharpness(file);
    } catch {
      // ketajaman tidak terukur, tetap coba dibaca
    }
    if (score < BLUR_THRESHOLD) setStage({ kind: 'blurry', file });
    else void readWithAi(file);
  };

  const close = () => {
    appending.current = null;
    setStage({ kind: 'idle' });
  };

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) void choose(file);
      }}
    />
  );

  const updateRow = (key: number, patch: Partial<Row>) =>
    setStage((s) =>
      s.kind === 'review' ? { ...s, rows: s.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) } : s,
    );

  if (stage.kind === 'idle' && compact) {
    return (
      <div className="scan">
        <button type="button" className="btn btn--ghost" onClick={() => input.current?.click()}>
          Tambah struk lain
        </button>
        {fileInput}
      </div>
    );
  }

  if (stage.kind === 'idle') {
    return (
      <div className="scan">
        <button type="button" className="scan__main" onClick={() => input.current?.click()}>
          <span className="scan__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.4-2h6.6l1.4 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </span>
          <span>
            <strong>Foto struk</strong>
            <small>Menu, harga, pajak, dan servis terisi sendiri, lalu dicek ke total struk.</small>
          </span>
        </button>
        {onManual && (
          <button type="button" className="link-btn" onClick={onManual}>
            Tidak ada struk? Isi menu sendiri
          </button>
        )}
        {fileInput}
      </div>
    );
  }

  if (stage.kind === 'reading') {
    return (
      <div className="scan-panel" role="status" aria-live="polite">
        <p className="scan-panel__title">{stage.label}…</p>
        <div className="progress progress--busy">
          <span />
        </div>
      </div>
    );
  }

  if (stage.kind === 'blurry') {
    return (
      <div className="scan-panel">
        <p className="scan-panel__title">Fotonya agak buram.</p>
        <p className="hint">
          Angka yang buram sering salah baca. Foto ulang dari dekat dengan cahaya terang hasilnya lebih pas.
        </p>
        <div className="row">
          <button className="btn btn--dark grow" type="button" onClick={() => input.current?.click()}>
            Foto ulang
          </button>
          <button className="btn btn--ghost" type="button" onClick={() => void readWithAi(stage.file)}>
            Tetap baca
          </button>
        </div>
        {fileInput}
      </div>
    );
  }

  if (stage.kind === 'failed') {
    return (
      <div className="scan-panel">
        <p className="scan-panel__title">{stage.message}</p>
        <div className="row wrap">
          <button className="btn btn--dark" type="button" onClick={() => input.current?.click()}>
            Foto lain
          </button>
          {stage.canRetry && (
            <button className="btn btn--ghost" type="button" onClick={() => void readOnPhone(stage.file)}>
              Baca di HP saja
            </button>
          )}
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => {
              close();
              onManual?.();
            }}
          >
            Isi manual
          </button>
        </div>
        {fileInput}
      </div>
    );
  }

  const kept = stage.rows.filter((r) => r.keep && r.name.trim() && r.lineTotal > 0);
  const check = checkReceipt(kept, stage.scan);
  const charges = chargesFromScan(stage.scan);
  const chargeText = [
    charges.service && `servis ${formatRupiah(charges.service)}`,
    charges.tax && `pajak ${formatRupiah(charges.tax)}`,
    charges.discount && `diskon ${formatRupiah(charges.discount)}`,
    charges.delivery && `ongkir ${formatRupiah(charges.delivery)}`,
  ].filter(Boolean);

  return (
    <div className="scan-panel">
      <p className="scan-panel__title">Cek hasil bacaan</p>

      {check.totalOk === true || (check.totalOk === null && check.subtotalOk === true) ? (
        <Notice tone="ok">
          Cocok dengan {check.totalOk ? 'total' : 'subtotal'} di struk,{' '}
          {formatRupiah(check.totalOk ? stage.scan.total! : stage.scan.subtotal!)}.
        </Notice>
      ) : check.subtotalOk === false || check.totalOk === false ? (
        <Notice tone="warn">
          {check.subtotalOk === false
            ? `Jumlah menu ${formatRupiah(check.itemsSum)}, padahal subtotal di struk ${formatRupiah(stage.scan.subtotal!)}.`
            : `Hitungan ${formatRupiah(check.computedTotal)}, padahal total di struk ${formatRupiah(stage.scan.total!)}.`}{' '}
          Cek lagi harga yang salah baca atau menu yang terlewat.
        </Notice>
      ) : (
        <Notice>Struk ini tidak mencetak subtotal atau total, jadi cek ulang harganya sebentar.</Notice>
      )}

      <div className="scan-head" aria-hidden="true">
        <span />
        <span>Menu</span>
        <span>Jumlah</span>
        <span>Harga di struk</span>
      </div>
      <ul className="scan-rows">
        {stage.rows.map((row) => (
          <li key={row.key} className="scan-row">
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
              onChange={(e) =>
                updateRow(row.key, { qty: Math.max(1, Math.round(Number(e.target.value)) || 1) })
              }
            />
            <div className="scan-row__price">
              <MoneyInput
                id={`scan-${row.key}`}
                label={`Harga ${row.name}`}
                value={row.lineTotal}
                onChange={(lineTotal) => updateRow(row.key, { lineTotal })}
              />
            </div>
          </li>
        ))}
      </ul>

      {chargeText.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={useCharges} onChange={(e) => setUseCharges(e.target.checked)} />
          <span>Pakai juga dari struk: {chargeText.join(', ')}</span>
        </label>
      )}

      <div className="row wrap">
        <button
          className="btn btn--dark grow"
          type="button"
          disabled={kept.length === 0}
          onClick={() => {
            onApply(
              kept.map((r) => {
                const even = r.lineTotal % r.qty === 0;
                return {
                  id: newId(),
                  name: (even || r.qty === 1 ? r.name : `${r.qty}× ${r.name}`).trim().slice(0, 40),
                  qty: even ? r.qty : 1,
                  price: even ? r.lineTotal / r.qty : r.lineTotal,
                };
              }),
              useCharges && chargeText.length > 0 ? charges : null,
              useCharges ? stage.scan.total : null,
            );
            close();
          }}
        >
          Pakai {kept.length} menu
        </button>
        <button
          className="btn btn--ghost"
          type="button"
          onClick={() => {
            appending.current = { ...stage.scan, items: stage.rows.filter((r) => r.keep) };
            input.current?.click();
          }}
        >
          + Foto bagian berikutnya
        </button>
        <button className="link-btn" type="button" onClick={close}>
          Batal
        </button>
      </div>
      {fileInput}
    </div>
  );
}
