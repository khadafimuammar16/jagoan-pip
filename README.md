# PIP Quiz - VS Code

## Cara menjalankan
1. Ekstrak ZIP ini.
2. Buka folder `pip-quiz-vscode` di VS Code.
3. Buka Terminal > New Terminal.
4. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
5. Buka alamat yang muncul, biasanya http://localhost:5173.

## Login admin demo
Password: `PIPADMIN2026`

## Mengganti soal
Edit array `quizData` di bagian atas `src/App.jsx`.
`answer` menggunakan indeks: 0=A, 1=B, 2=C, 3=D.

## Stiker
Letakkan file PNG transparan di:
`public/stickers/perfect-1.png` sampai `perfect-5.png`.

## Catatan
Ini prototype lokal. Hasil disimpan di LocalStorage browser yang sama. Password admin demo tertanam di frontend dan bukan keamanan produksi. Untuk dipakai satu kelas melalui internet, sambungkan ke backend/database (misalnya Supabase) dengan autentikasi dan aturan akses yang aman.
