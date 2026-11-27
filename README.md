
# PIP Quiz

Aplikasi kuis interaktif untuk pembelajaran **Pengenalan Industri Pangan (PIP)**. Dibangun menggunakan React, Vite, dan Supabase.

## Teknologi
- React
- Vite
- CSS
- Supabase
- Supabase Edge Functions
- Framer Motion

## Persyaratan
Pastikan perangkat sudah memiliki:
- Node.js dan npm
- Git
- Visual Studio Code

## Instalasi dan Menjalankan Aplikasi

1. Clone repository:

   ```bash
   git clone https://github.com/khadafimuammar16/jagoan-pip.git
   ```

2. Masuk ke folder proyek:

   ```bash
   cd jagoan-pip
   ```

3. Instal dependensi:

   ```bash
   npm install
   ```

4. Buat file `.env` di direktori utama proyek, sejajar dengan `package.json`.

5. Isi konfigurasi Supabase:

   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
   ```

   Ganti nilai tersebut dengan URL dan publishable key dari proyek Supabase milikmu.

6. Jalankan aplikasi:

   ```bash
   npm run dev
   ```

7. Buka alamat lokal yang ditampilkan di terminal, biasanya:

   http://localhost:5173

## Supabase

Aplikasi menggunakan Supabase sebagai backend dan database.

Edge Function yang digunakan:

`pip-quiz-api`

Pastikan Edge Function sudah tersedia dan telah di-deploy pada proyek Supabase yang digunakan.

## Build untuk Produksi

Jalankan:

```bash
npm run build
```

Hasil build akan tersimpan di folder `dist`.

Untuk menjalankan preview hasil build:

```bash
npm run preview
```

## Deployment

Aplikasi dapat di-deploy menggunakan Netlify dengan konfigurasi:

- Build command: `npm run build`
- Publish directory: `dist`

Tambahkan variabel lingkungan Supabase pada pengaturan environment variables Netlify.

## Keamanan

- Jangan mengunggah file `.env` ke repository publik.
- Jangan menggunakan Supabase service role key pada frontend.
- Gunakan publishable key untuk konfigurasi frontend.
- Pastikan akses database dan Edge Function dilindungi dengan aturan autentikasi dan otorisasi yang sesuai.

## Pengembang

**Muammar Khadafi**

GitHub: [@khadafimuammar16](https://github.com/khadafimuammar16)