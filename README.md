# Patungan

Tagih patungan makan, iuran, atau kas bulanan kelompok lewat satu link WhatsApp.

Demo: https://patungan.zaky.workers.dev

![Tampilan Patungan di HP](docs/tampilan.webp)

## Fitur

- Foto struk, menu dan biaya terbaca otomatis (Workers AI, cadangan Tesseract.js di HP)
- Teman centang menunya sendiri, pajak dan servis ikut terbagi
- Bagi rata, traktir yang ulang tahun, pembulatan, pecah menu per porsi
- Iuran kelompok: anggota unggah bukti transfer, bendahara konfirmasi lunas
- Kas bulanan: catat bayar per bulan, bayar di muka, tanda telat
- Pengeluaran terbuka untuk anggota, dengan foto struk bila ada
- Tutup kas: hitungan siapa dapat kembali dan siapa masih kurang
- Pesan pengingat WA dan halaman rekap untuk grup
- Tanpa akun

## Menjalankan

Butuh Node.js 22+.

```bash
npm install
npm run dev:api
npm run dev
```

Baca struk pakai AI butuh akun Cloudflare. Tes: `npm test`.

## Lisensi

MIT
