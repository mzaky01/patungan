import { formatThousands, parseRupiah } from '../lib/format';

interface Props {
  id: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  label?: string;
}

export function MoneyInput({ id, value, onChange, placeholder = '0', label }: Props) {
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
        placeholder={placeholder}
        value={formatThousands(value)}
        onChange={(e) => onChange(parseRupiah(e.target.value))}
      />
    </div>
  );
}
