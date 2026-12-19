# Patungan

Web kecil untuk membagi tagihan makan bareng. Masukkan siapa yang ikut dan apa yang dipesan, lalu Patungan menghitung bagian tiap orang, termasuk servis, pajak, diskon, dan ongkir. Hasilnya bisa langsung dikirim ke grup WhatsApp.

Coba langsung: **https://patungan.zaky.workers.dev**

![Tampilan Patungan](docs/tampilan.webp)

## Fitur

- **Scan struk:** foto struk atau unggah screenshot pesanan, lalu menu, jumlah, dan harga terisi otomatis. Servis, pajak, diskon, dan ongkir di struk juga ikut terbaca. Hasilnya bisa dicek dan diubah dulu sebelum dimasukkan.
- Menu bisa dibagi ke semua orang atau hanya ke beberapa orang saja.
- Servis dan pajak dihitung seperti di struk restoran: pajak diambil dari harga menu ditambah servis.
- Diskon dibagi sesuai besar pesanan tiap orang, ongkir dibagi rata.
- Pembulatan ke rupiah utuh tanpa selisih: jumlah bagian semua orang selalu sama dengan total struk.
- Pesan ringkasan untuk WhatsApp, lengkap dengan nama orang yang bayar duluan.
- Data tersimpan di `localStorage`, jadi tidak hilang saat halaman ditutup. Tidak ada server dan tidak ada data yang dikirim ke mana pun.
- Dirancang untuk layar HP dulu, lalu menyesuaikan di laptop.

## Cara kerja scan struk

Semua proses terjadi di browser, foto tidak diunggah ke server.

1. Foto diperbesar, dijadikan abu-abu, lalu bayangan dan cahaya yang tidak rata diratakan (`src/lib/ocr.ts`).
2. Tulisan dibaca dengan [Tesseract.js](https://github.com/naptha/tesseract.js) memakai model bahasa Indonesia dan Inggris.
3. Teks hasil bacaan diurai menjadi menu, jumlah, dan harga, sekaligus mengenali baris subtotal, servis, pajak, diskon, ongkir, dan total (`src/lib/receipt.ts`).
4. Kalau jumlah semua menu tidak sama dengan subtotal di struk, aplikasi memberi tanda supaya dicek ulang.

Hasilnya paling bagus untuk struk cetak yang difoto lurus dan terang, atau screenshot pesanan dari aplikasi. Struk yang kusut, miring jauh, atau tulisannya pudar bisa salah baca, jadi tetap cek sebelum dimasukkan.

## Teknologi

- React 19 dan TypeScript
- Vite
- Tesseract.js untuk membaca struk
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
  lib/ocr.ts         menyiapkan foto dan membaca tulisan
  lib/receipt.ts     mengurai teks struk jadi daftar menu
  lib/share.ts       teks ringkasan untuk WhatsApp
  lib/storage.ts     simpan dan muat dari localStorage
  components/        bagian tampilan (orang, menu, biaya, struk)
```

Perhitungan dan pengurai struk tidak bergantung pada React, jadi mudah dites.

## Lisensi

MIT
