# Patungan

Web buat nagih patungan makan atau iuran kelompok lewat satu link. Link dikirim ke grup WA, tiap orang lihat bagiannya, transfer ke rekening atau QRIS, lalu tandai sudah bayar.

Demo: https://patungan.zaky.workers.dev

![Tampilan Patungan di HP](docs/tampilan.webp)

## Untuk siapa

Orang yang nalangin bayar di kasir waktu makan bareng, dan bendahara kelas, kantor, komunitas atau arisan yang tiap bulan nagih iuran.

## Masalah

Nagih teman itu sungkan, jadi sering ditunda atau direlakan. Bendahara juga repot: bukti transfer tenggelam di grup dan harus japri satu-satu. Fitur split bill di e-wallet biasanya minta semua orang pakai aplikasi yang sama, padahal bank dan e-wallet tiap orang beda.

## Sebelum dan sesudah

| Sebelum                                                         | Sesudah                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------- |
| Hitung bagian tiap orang plus pajak dan servis pakai kalkulator | Foto struk, menu dan biaya terisi lalu dicek ke total struk |
| Nebak siapa pesan apa                                           | Tiap orang centang menunya sendiri                          |
| Cari bukti transfer di chat grup                                | Bukti diunggah ke link, bendahara tinggal konfirmasi        |
| Japri satu-satu                                                 | Pesan pengingat sudah jadi, tinggal kirim ke WA             |

## Demo

1. Buka demo, pilih Patungan bareng teman atau Iuran kelompok.
2. Foto struk atau isi nominal iuran, lalu isi rekening.
3. Buka link anggota di HP lain atau tab samaran, pilih nama, tandai sudah transfer.
4. Balik ke halaman kelola untuk konfirmasi lunas.

## Fitur

- Baca struk pakai Workers AI, hasilnya dicocokkan dengan subtotal dan total di struk. Kalau AI lagi tidak bisa, struk dibaca di HP pakai Tesseract.js atau diisi manual.
- Bagi sesuai pesanan atau rata, traktir yang ulang tahun, pembulatan Rp500/Rp1.000, pecah menu per porsi.
- Servis, pajak dan diskon dibagi sesuai besar pesanan. Ongkir cuma dibagi ke yang ikut pesan.
- Pajak diisi sesuai struk. Tarif pajak restoran (PBJT) paling tinggi 10% menurut UU No. 1 Tahun 2022 Pasal 58 ayat (1), tarif pastinya ikut perda daerah masing-masing.
- Iuran: tempel daftar nama dari grup WA, anggota unggah bukti transfer, bendahara yang memutuskan lunas.
- Halaman rekap baca-saja untuk grup dan riwayat tagihan di HP.
- Tanpa akun. Pembuat tagihan pegang kunci kelola yang tersimpan di HP-nya.

## Data

Tagihan disimpan di Cloudflare Durable Objects dan terhapus 90 hari setelah terakhir diubah. Foto bukti transfer cuma bisa dilihat pembuat tagihan dan dihapus setelah dikonfirmasi atau paling lama 7 hari. Foto struk tidak disimpan.

## Batasan pemakaian

API dibatasi per IP pakai Rate Limiting Workers, ada kuota harian untuk buat tagihan, nama baru dan pemakaian AI, dan kuota AI untuk seluruh situs supaya tidak melewati jatah gratis. Permintaan dari situs lain dan kiriman yang terlalu besar ditolak. Turnstile sudah disiapkan dan aktif kalau `TURNSTILE_SITEKEY` dan `TURNSTILE_SECRET` diisi.

## Menjalankan

Butuh Node.js 22+.

```bash
npm install
npm run dev:api   # worker lokal di :8787
npm run dev       # vite di :5173
```

Baca struk pakai AI butuh akun Cloudflare. Tanpa itu, fitur lain tetap jalan.

```bash
npm test
npm run typecheck
npm run deploy
```

## Lisensi

MIT
