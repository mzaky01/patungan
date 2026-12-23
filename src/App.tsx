import { Link } from './components/ui';
import { useLocation } from './lib/router';
import { Home } from './pages/Home';
import { KasPage } from './pages/KasPage';
import { ManagePage } from './pages/ManagePage';
import { ErrorPage, MemberPage } from './pages/MemberPage';
import { NewIuran } from './pages/NewIuran';
import { NewKas } from './pages/NewKas';
import { NewPatungan } from './pages/NewPatungan';
import { RecapPage } from './pages/RecapPage';

function route(path: string) {
  if (path === '/' || path === '') return <Home />;
  if (path === '/baru/patungan') return <NewPatungan />;
  if (path === '/baru/iuran') return <NewIuran />;
  if (path === '/baru/kas') return <NewKas />;
  const k = path.match(/^\/kas\/([a-z2-9]{10})(\/kelola)?\/?$/);
  if (k) return <KasPage key={k[1] + (k[2] ?? '')} id={k[1]} manage={Boolean(k[2])} />;
  const m = path.match(/^\/t\/([a-z2-9]{10})(?:\/(kelola|rekap))?\/?$/);
  if (m) {
    const [, id, view] = m;
    if (view === 'kelola') return <ManagePage key={id} id={id} />;
    if (view === 'rekap') return <RecapPage key={id} id={id} />;
    return <MemberPage key={id} id={id} />;
  }
  return <ErrorPage message="Halaman tidak ditemukan." />;
}

export default function App() {
  const loc = useLocation();
  const path = loc.split('#')[0];

  return (
    <>
      <header className="top">
        <Link to="/" className="top__brand">
          <img src="/favicon.svg" alt="" width={30} height={30} />
          <span>Patungan</span>
        </Link>
      </header>
      <main className="layout">{route(path)}</main>
      <footer className="foot">
        Data tersimpan di server selama dipakai dan terhapus otomatis setelah terakhir diubah: tagihan 90
        hari, kas kelompok 1 tahun. Dibuat oleh{' '}
        <a href="https://zakyrasya.my.id" target="_blank" rel="noopener noreferrer">
          Zaky
        </a>
        .
      </footer>
    </>
  );
}
