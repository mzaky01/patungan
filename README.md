# Patungan

Web kecil untuk membagi tagihan makan bareng. Masukkan siapa yang ikut dan apa yang dipesan, lalu Patungan menghitung bagian tiap orang, termasuk servis, pajak, diskon, dan ongkir. Hasilnya bisa langsung dikirim ke grup WhatsApp.

Coba langsung: **https://mzaky01.github.io/patungan/**

![Tampilan Patungan](docs/tampilan.webp)

## Fitur

- Menu bisa dibagi ke semua orang atau hanya ke beberapa orang saja.
- Servis dan pajak dihitung seperti di struk restoran: pajak diambil dari harga menu ditambah servis.
- Diskon dibagi sesuai besar pesanan tiap orang, ongkir dibagi rata.
- Pembulatan ke rupiah utuh tanpa selisih: jumlah bagian semua orang selalu sama dengan total struk.
- Pesan ringkasan untuk WhatsApp, lengkap dengan nama orang yang bayar duluan.
- Data tersimpan di `localStorage`, jadi tidak hilang saat halaman ditutup. Tidak ada server dan tidak ada data yang dikirim ke mana pun.
- Dirancang untuk layar HP dulu, lalu menyesuaikan di laptop.

## Teknologi

- React 19 dan TypeScript
- Vite
- Vitest untuk tes logika perhitungan
- CSS biasa, tanpa framework UI

## Menjalankan di komputer

Butuh Node.js 22 atau lebih baru.

```bash
npm install
npm run dev
```

Perintah lain:

```bash
npm test          # jalankan tes
npm run build     # build ke folder dist
npm run preview   # lihat hasil build
```

## Struktur

```
src/
  lib/split.ts       perhitungan bagian tiap orang
  lib/share.ts       teks ringkasan untuk WhatsApp
  lib/storage.ts     simpan dan muat dari localStorage
  components/        bagian tampilan (orang, menu, biaya, struk)
```

Semua perhitungan ada di `src/lib/split.ts` dan tidak bergantung pada React, jadi mudah dites.

## Lisensi

MIT
