# Roda Undian Rekallindo

Aplikasi Next.js Roda Undian dengan pendaftaran QR, gerbang follow Instagram `@rekallindo`, tampilan tamu (hanya lihat), dan studio admin berbahasa Indonesia.

## Menjalankan Secara Lokal

Membutuhkan **Node.js 22+** (menggunakan `node:sqlite` bawaan Node untuk SQLite lokal).

```bash
npm install
npm run dev
```

- Tampilan tamu (hanya lihat): `http://localhost:3000/watch`
- Studio admin: `http://localhost:3000/admin` (PIN default di `.env.local`: `1234`)

Data disimpan secara persisten di SQLite lokal (`data/qr-spin.db`). Anda dapat mengubah lokasi database dengan variabel lingkungan `SQLITE_PATH`.
