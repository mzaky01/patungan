import { Link, Spinner, StatusPill } from '../components/ui';
import { formatDate, formatRupiah } from '../lib/format';
import { amountsDue, progressOf } from '../lib/split';
import { useBill } from '../lib/useBill';
import { ErrorPage } from './MemberPage';

export function RecapPage({ id }: { id: string }) {
  const { bill, error } = useBill(id);
  if (error && !bill) return <ErrorPage message={error} />;
  if (!bill) return <Spinner label="Memuat rekap" />;

  const due = amountsDue(bill);
  const progress = progressOf(bill);
  const rows = bill.members.filter((m) => !m.isPayee && (due.get(m.id) ?? 0) > 0);

  return (
    <div className="page">
      <header className="page__head">
        <p className="eyebrow">Rekap · diperbarui otomatis</p>
        <h1>{bill.title}</h1>
        <p className="lede">
          Uang ke {bill.payee.name}
          {bill.kind === 'iuran' && `, ${formatRupiah(bill.amount)} per orang`}
          {bill.dueDate ? `, tenggat ${formatDate(bill.dueDate)}` : ''}.
        </p>
        <div className="meter">
          <div className="meter__bar">
            <span
              style={{ width: `${progress.expected ? (progress.collected / progress.expected) * 100 : 0}%` }}
            />
          </div>
          <p>
            <strong className="mono">{formatRupiah(progress.collected)}</strong> dari{' '}
            <span className="mono">{formatRupiah(progress.expected)}</span> · {progress.paidCount}/
            {progress.payingCount} lunas
          </p>
        </div>
      </header>

      <section className="card">
        <table className="recap">
          <caption className="sr-only">Status bayar tiap anggota</caption>
          <thead>
            <tr>
              <th scope="col">Nama</th>
              <th scope="col">Nominal</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <th scope="row">{m.name}</th>
                <td className="mono">{formatRupiah(due.get(m.id) ?? 0)}</td>
                <td>
                  <StatusPill status={m.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">Status lunas diisi {bill.payee.name} setelah mengecek uang yang masuk.</p>
      </section>

      <p className="center">
        <Link to={`/t/${id}`} className="btn btn--dark">
          Bayar bagianku
        </Link>
      </p>
    </div>
  );
}
