import { useEffect, useState } from 'react';
import type { Payee } from '../shared/model';
import { FieldError } from './ui';

type PayeeInput = Omit<Payee, 'hasQris'>;

interface Props {
  value: PayeeInput;
  onChange: (value: PayeeInput) => void;
  nameLabel: string;
  qris: Blob | null;
  onQris: (file: Blob | null) => void;
  savedQris?: string | null;
  onRemoveSavedQris?: () => void;
  nameError?: string;
}

const BANKS = [
  'BRI',
  'BCA',
  'Mandiri',
  'BNI',
  'BSI',
  'BTN',
  'CIMB Niaga',
  'Permata',
  'Bank Jago',
  'SeaBank',
  'blu by BCA Digital',
  'DANA',
  'GoPay',
  'OVO',
  'ShopeePay',
  'LinkAja',
];

export function PayeeFields({
  value,
  onChange,
  nameLabel,
  qris,
  onQris,
  savedQris,
  onRemoveSavedQris,
  nameError,
}: Props) {
  const set = (key: keyof PayeeInput, v: string) => onChange({ ...value, [key]: v });
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!qris) return setPreview(null);
    const url = URL.createObjectURL(qris);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [qris]);

  const shown = preview ?? savedQris ?? null;

  return (
    <div className="payee">
      <div className="field">
        <label htmlFor="payee-name">{nameLabel}</label>
        <input
          id="payee-name"
          className="input"
          autoComplete="given-name"
          maxLength={40}
          value={value.name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? 'payee-name-error' : undefined}
          onChange={(e) => set('name', e.target.value)}
        />
        {nameError && <FieldError id="payee-name-error">{nameError}</FieldError>}
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="payee-bank">Bank atau e-wallet</label>
          <input
            id="payee-bank"
            className="input"
            list="bank-list"
            maxLength={30}
            placeholder="mis. BRI atau DANA"
            value={value.bank}
            onChange={(e) => set('bank', e.target.value)}
          />
          <datalist id="bank-list">
            {BANKS.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="payee-number">Nomor rekening atau HP</label>
          <input
            id="payee-number"
            className="input mono"
            inputMode="numeric"
            maxLength={30}
            value={value.number}
            onChange={(e) => set('number', e.target.value.replace(/[^\d\s-]/g, ''))}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="payee-holder">Atas nama</label>
        <input
          id="payee-holder"
          className="input"
          maxLength={40}
          placeholder="Nama di rekening"
          value={value.holder}
          onChange={(e) => set('holder', e.target.value)}
        />
      </div>

      <div className="qris-field">
        {shown ? (
          <figure className="qris-thumb">
            <img src={shown} alt="QRIS yang akan ditampilkan ke anggota" />
            <figcaption>
              <span>QRIS ini ikut tampil di link tagihan.</span>
              <button
                type="button"
                className="chip-btn chip-btn--danger"
                onClick={() => (qris ? onQris(null) : onRemoveSavedQris?.())}
              >
                Hapus QRIS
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
                if (file) onQris(file);
                e.target.value = '';
              }}
            />
            <span className="upload__plus" aria-hidden="true">
              +
            </span>
            <span>
              <strong>Unggah QRIS (boleh dilewati)</strong>
              <small>Screenshot QRIS dari aplikasi bank atau e-wallet kamu.</small>
            </span>
          </label>
        )}
      </div>
    </div>
  );
}

export const emptyPayee = (): PayeeInput => ({ name: '', bank: '', number: '', holder: '' });
