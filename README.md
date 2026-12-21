# Patungan

Web untuk menagih uang bersama tanpa harus menagih sendiri. Bisa untuk patungan makan antarteman maupun iuran kelompok seperti kas kelas, kantor, komunitas, atau arisan. Satu link dikirim ke grup WhatsApp, lalu tiap orang melihat bagiannya, membayar ke rekening atau QRIS, dan menekan tombol sudah transfer.

Coba langsung: **https://patungan.zaky.workers.dev**

![Tampilan Patungan di HP](docs/tampilan.webp)

## Untuk siapa

- **Yang nalangin makan bareng.** Satu orang membayar dulu di kasir, lalu harus menghitung dan menagih teman satu per satu.
- **Bendahara kelompok.** Bendahara kelas, kantor, komunitas, RT, atau bandar arisan yang tiap periode menagih iuran dan mencocokkan bukti transfer dari grup WA.

## Masalah

Menagih uang kecil ke teman itu sungkan. Takut dianggap pelit, jadi sering ditunda atau direlakan. Bendahara juga kerepotan: bukti transfer tenggelam di grup, lupa siapa yang sudah bayar, dan harus japri satu per satu.

Fitur split bill di dompet digital biasanya mengharuskan semua orang memakai aplikasi yang sama. Kenyataannya teman-teman memakai bank dan e-wallet yang berbeda-beda.

## Sebelum dan sesudah

| Sebelum                                                               | Sesudah                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Menghitung bagian tiap orang di kalkulator, termasuk pajak dan servis | Foto struk, menu dan biaya terisi sendiri dan dicek ke total struk |
| Menebak siapa memesan apa                                             | Tiap teman mencentang menunya sendiri lewat link                   |
| Menulis nomor rekening berulang kali di grup                          | Link berisi nominal, rekening, dan QRIS yang tinggal disalin       |
| Menggulir grup mencari bukti transfer                                 | Bukti diunggah ke link, nominalnya dibaca otomatis                 |
| Japri satu per satu untuk menagih                                     | Pesan pengingat sopan sudah tertulis, tinggal kirim lewat WhatsApp |
| Anggota curiga uang kas                                               | Halaman rekap baca-saja untuk seluruh grup                         |

## Demo

1. Buka https://patungan.zaky.workers.dev dan pilih **Patungan bareng teman** atau **Iuran kelompok**.
2. Foto struk atau isi nominal iuran, lalu isi rekening atau unggah QRIS.
3. Buka link anggota di HP lain atau jendela samaran, pilih nama, lalu tandai sudah transfer.
4. Kembali ke halaman kelola untuk mengonfirmasi lunas.

## Fitur

**Patungan antarteman**

- Foto struk dibaca AI di server, lalu jumlahnya dicocokkan dengan subtotal dan total yang tercetak. Kalau tidak cocok, aplikasi memberi tahu supaya dicek. Struk panjang bisa difoto per bagian.
- Foto yang buram terdeteksi sebelum dikirim, dan pengguna disarankan foto ulang.
- Kalau AI sedang tidak bisa dipakai, struk bisa dibaca langsung di HP dengan Tesseract.js, atau diisi manual.
- Cara bagi: sesuai pesanan atau bagi rata, traktir yang ulang tahun, dan pembulatan ke atas Rp500 atau Rp1.000. Menu berporsi banyak bisa dipecah per porsi.
- Servis, pajak, dan diskon dibagi sesuai besar pesanan. Ongkir hanya dibagi ke yang ikut pesan.
- Pajak dan servis diisi sesuai angka di struk, bukan ditebak. Tombol bantu 10% mengikuti batas tarif pajak restoran (PBJT) di UU No. 1 Tahun 2022 Pasal 58 ayat (1). Tarif pastinya ditetapkan perda tiap daerah.
- Menu yang belum diambil siapa pun ditandai, supaya penalang tidak menanggung tanpa sadar.

**Iuran kelompok**

- Tempel daftar nama dari grup WA. Nomor urut dan tanda strip dibuang otomatis.
- Anggota mengunggah bukti transfer. Nominal, jam, dan bank dibaca otomatis, lalu dibandingkan dengan tagihan. Bendahara tetap yang memutuskan lunas setelah mencocokkan dengan mutasi rekening, karena bukti transfer bisa dipalsukan.
- Bisa juga ditandai bayar tunai.

**Untuk keduanya**

- Pesan WhatsApp siap kirim lewat `wa.me`: ajakan ke grup, rekap siapa yang belum bayar, dan pengingat japri yang sopan.
- Halaman rekap baca-saja untuk grup.
- Riwayat tagihan yang pernah dibuat di HP itu.
- Tanpa akun. Pembuat tagihan memegang kunci kelola yang tersimpan di HP-nya.

## Data dan privasi

- Data tagihan berisi judul, nama panggilan anggota, menu, nominal, dan rekening penerima. Data ini disimpan di Cloudflare Durable Objects, satu objek per tagihan.
- Tagihan terhapus otomatis 90 hari setelah terakhir diubah, atau saat pembuatnya menekan Hapus tagihan.
- Foto bukti transfer hanya bisa dilihat pembuat tagihan. Foto dihapus begitu ditandai lunas atau ditolak, dan paling lama 7 hari setelah diunggah.
- Foto struk tidak disimpan. Foto hanya dikirim ke model AI untuk dibaca, lalu dibuang.
- Tidak ada nomor HP atau email yang diminta.
- Kunci kelola disimpan di server dalam bentuk hash SHA-256.

## Perlindungan dari bot dan spam

Batas kecepatan, kuota harian, dan verifikasi bot memakai fitur resmi Cloudflare, bukan buatan sendiri.

- **Batas kecepatan per IP** dengan [Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) Workers: maksimal 20 permintaan per 10 detik, 60 perubahan per menit, dan 300 bacaan per menit. Baca struk dan unggah bukti dihitung lebih berat.
- **Batas harian per IP** yang dijaga Durable Object: 20 tagihan baru, 40 nama baru, dan 15 kali pemakaian AI.
- **Batas AI untuk seluruh situs:** 40 kali per hari, supaya tetap di bawah jatah gratis Workers AI. Kalau habis, pengguna diminta mencoba besok atau membaca struk di HP saja.
- **[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/)** saat membuat tagihan, menulis nama baru, dan memakai AI. Token diperiksa di server lewat Siteverify, termasuk nama aksi dan nama host. Turnstile aktif begitu kuncinya terpasang di Worker.
- **Permintaan dari situs lain ditolak** dengan memeriksa header `Origin`.
- **Ukuran data dibatasi:** isian JSON paling besar 100 KB dan unggahan foto paling besar 1,1 MB. Foto juga dicek benar-benar JPG, PNG, atau WebP.
- **Isi tagihan dibatasi:** paling banyak 60 anggota dan 80 menu, dan setiap teks dipangkas panjangnya.

## Cara kerja

```
HP pengguna ──► Worker Cloudflare (worker/index.ts)
                 ├─ pemeriksaan awal   → asal halaman, ukuran data, Rate Limiting per IP
                 ├─ /api/tagihan/...   → Durable Object "Tagihan" (SQLite), satu per tagihan
                 ├─ /api/baca-struk    → Workers AI, model visi Mistral Small 3.1
                 │                        (cadangan: Llama 4 Scout)
                 └─ file tampilan      → hasil build di branch gh-pages
```

## Menjalankan di komputer

Butuh Node.js 22 atau lebih baru.

```bash
npm install
npm run dev:api      # Worker dan penyimpanan lokal di http://localhost:8787
npm run dev          # buka http://localhost:5173, /api diteruskan ke Worker lokal
```

Membaca struk dengan AI butuh akun Cloudflare, karena Workers AI selalu berjalan di Cloudflare. Tanpa akun, bagian lain tetap jalan dan struk bisa diisi manual.

Perintah lain:

```bash
npm test             # tes hitungan bagi, pembulatan, status bayar, pesan WA, validasi
npm run typecheck    # cek tipe tampilan dan Worker
npm run deploy       # wrangler deploy
```

## Struktur

```
src/
  shared/model.ts       bentuk data yang dipakai tampilan dan Worker
  shared/validate.ts    pembersihan input dan jawaban AI
  lib/split.ts          hitungan bagian tiap orang, pembulatan, progres bayar
  lib/receipt.ts        cek hasil bacaan struk ke subtotal dan total
  lib/wa.ts             teks pesan WhatsApp
  lib/image.ts          kompres foto dan cek ketajaman
  lib/ocr.ts            pembaca struk cadangan di HP (Tesseract.js)
  pages/                beranda, buat tagihan, halaman anggota, kelola, rekap
  components/           bagian tampilan
worker/index.ts         API dan Durable Objects
wrangler.jsonc          konfigurasi Worker
```

## Teknologi

- React 19, TypeScript, Vite
- Cloudflare Workers, Durable Objects (SQLite), Workers AI
- Tesseract.js sebagai cadangan pembaca struk
- Vitest
- CSS biasa, tanpa framework UI

## Lisensi

MIT
