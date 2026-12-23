import { useState } from 'react';
import { Link } from '../components/ui';
import { store } from '../lib/store';

export function Home() {
  const [own, setOwn] = useState(store.ownBills);

  return (
    <div className="page page--home">
      <header className="hero">
        <h1>
          Nagih teman itu sungkan.
          <br />
          Biar link ini yang nagih.
        </h1>
        <p className="lede">
          Bagi tagihan makan, kumpulkan iuran, atau kelola kas bulanan, lalu kirim satu link ke grup WhatsApp.
          Teman bayar ke rekening atau QRIS kamu, dan kamu tinggal lihat siapa yang sudah lunas. Tanpa
          install, tanpa daftar.
        </p>
      </header>

      <nav className="modes" aria-label="Mulai">
        <Link to="/baru/patungan" className="mode mode--patungan">
          <span className="mode__label">Patungan bareng teman</span>
          <span className="mode__desc">
            Foto struk, tiap teman centang menunya sendiri, pajak dan servis ikut terbagi.
          </span>
          <span className="mode__go" aria-hidden="true">
            →
          </span>
        </Link>
        <Link to="/baru/iuran" className="mode mode--iuran">
          <span className="mode__label">Iuran kelompok</span>
          <span className="mode__desc">
            Kas kelas, kantor, komunitas, atau arisan. Anggota unggah bukti, kamu tinggal centang.
          </span>
          <span className="mode__go" aria-hidden="true">
            →
          </span>
        </Link>
        <Link to="/baru/kas" className="mode mode--kas">
          <span className="mode__label">Kas kelompok bulanan</span>
          <span className="mode__desc">
            Catat siapa bayar bulan apa, pengeluaran terbuka untuk anggota, dan tutup kas dengan hitungan
            adil.
          </span>
          <span className="mode__go" aria-hidden="true">
            →
          </span>
        </Link>
      </nav>

      {own.length > 0 && (
        <section className="history" aria-labelledby="history">
          <h2 id="history">Yang kamu buat</h2>
          <ul>
            {own.map((b) => (
              <li key={b.id}>
                <Link to={`/${b.kind === 'kas' ? 'kas' : 't'}/${b.id}/kelola`}>
                  <span>{b.title}</span>
                  <small>
                    {{ kas: 'Kas', iuran: 'Iuran', patungan: 'Patungan' }[b.kind]} ·{' '}
                    {new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(
                      new Date(b.createdAt),
                    )}
                  </small>
                </Link>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Sembunyikan ${b.title} dari daftar`}
                  onClick={() => {
                    store.forgetOwnBill(b.id);
                    setOwn(store.ownBills());
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">Daftar ini hanya tersimpan di HP ini.</p>
        </section>
      )}

      <section className="how" aria-labelledby="how">
        <h2 id="how">Cara kerjanya</h2>
        <ol>
          <li>
            <strong>Buat tagihan.</strong> Foto struk atau isi nominal iuran, lalu isi rekening atau QRIS-mu.
          </li>
          <li>
            <strong>Kirim link ke grup.</strong> Teman memilih namanya, melihat bagiannya, lalu transfer.
          </li>
          <li>
            <strong>Cek dan tandai lunas.</strong> Bukti transfer dibaca otomatis, kamu tinggal mencocokkan
            dengan mutasi rekening. Yang belum bayar diingatkan lewat pesan WA yang sopan.
          </li>
        </ol>
      </section>
    </div>
  );
}
