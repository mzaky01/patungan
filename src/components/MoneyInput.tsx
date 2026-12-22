import { formatThousands, parseRupiah } from '../lib/format';

interface Props {
  id: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  label?: string;
  error?: string;
}

export function MoneyInput({ id, value, onChange, placeholder = '0', label, error }: Props) {
  return (
    <div className="money">
      <span className="money__prefix" aria-hidden="true">
        Rp
      </span>
      <input
        id={id}
        className="input money__input"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        placeholder={placeholder}
        value={formatThousands(value)}
        onChange={(e) => onChange(parseRupiah(e.target.value))}
      />
    </div>
  );
}
