export type HelpTopic = 'flow' | 'arch' | 'stack' | 'export'

export interface HelpContent {
  title: string
  purpose: string
  steps: string[]
  tips: string[]
  legend?: { name: string; text: string }[]
}

export const HELP: Record<HelpTopic, HelpContent> = {
  flow: {
    title: 'Flow',
    purpose: 'Memetakan alur bisnis per aktor. Satu lane adalah satu aktor atau role, satu node adalah satu langkah. Hasilnya menjadi spesifikasi yang dibaca AI agent dan klien.',
    steps: [
      'Mulai cepat: pilih "Dari template…" di atas kanvas, atau tambah langkah dengan tombol + di pojok kanan atas.',
      'Hubungkan langkah dengan menarik dari titik di sisi kanan sebuah node ke titik di sisi kiri node lain. Tombol + kecil muncul di ujung kanan node untuk langsung menambah langkah berikutnya.',
      'Seret node ke lane aktor lain untuk memindahkan tanggung jawab. Kelola aktor di Pengaturan > Aktor.',
      'Klik node untuk mengisi rincian: deskripsi, input/output, aturan bisnis, penanganan kesalahan, referensi teknis, dan SLA.',
      'Duplikat step dengan Ctrl+D (atau tombol Duplikat). Salin dengan Ctrl+C dan tempel dengan Ctrl+V; koneksi di antara step yang dipilih ikut tersalin. Pilih beberapa step dengan Ctrl+klik atau Shift+seret.',
      'Rapikan menata ulang posisi. Undo / Redo lewat tombol atau Ctrl+Z dan Ctrl+Shift+Z. Esc menutup panel.',
    ],
    tips: [
      'Satu flow = satu proses bisnis (checkout, refund, onboarding), bukan satu layar.',
      'Isi "Referensi teknis" dengan format METHOD /path (mis. POST /orders) agar OpenAPI dan matriks izin terbentuk otomatis.',
      'Untuk Decision, sambungan pertama otomatis berlabel Ya dan kedua Tidak.',
      'Tulis aturan bisnis dan kasus gagal di tiap langkah sistem. Itu bagian yang paling sering terlewat saat implementasi.',
    ],
    legend: [
      { name: 'Start', text: 'Pemicu flow' },
      { name: 'Aksi', text: 'Dikerjakan manusia / role' },
      { name: 'Decision', text: 'Percabangan Ya / Tidak' },
      { name: 'Sistem', text: 'Proses otomatis (API, job, worker)' },
      { name: 'Data', text: 'Baca atau tulis database' },
      { name: 'Eksternal', text: 'Layanan pihak ketiga (gateway, kurir, email)' },
      { name: 'End', text: 'Hasil akhir, sukses atau gagal' },
    ],
  },
  arch: {
    title: 'Arsitektur',
    purpose: 'Mencatat data yang mendukung flow: dashboard per role, skema database, pola key Redis, dan topic Kafka. Dari sini dihasilkan diagram ER, migrasi SQL, dan schema ORM.',
    steps: [
      'Dashboard: tulis layar monitoring per role, termasuk tempat melihat transaksi, widget, dan sumber datanya.',
      'Database: satu kolom per baris dengan format nama|tipe|constraint. Tulis relasi sebagai FK tabel.kolom.',
      'Redis: pola key, tipe data, TTL, dan fungsinya. Redis hanya cache atau koordinasi, bukan sumber kebenaran.',
      'Kafka: topic, producer, consumer, key partisi, dan payload.',
    ],
    tips: [
      'Tipe yang dikenali: uuid, varchar(n), text, bigint, int, numeric(p,s), timestamptz, jsonb, boolean, date.',
      'Template bisa membawa arsitektur sekaligus, jadi periksa dulu sebelum mengisi dari nol.',
      'Tabel yang diisi di sini langsung masuk ke folder generated/ saat export.',
    ],
  },
  stack: {
    title: 'Stack & folder',
    purpose: 'Memilih teknologi project dan melihat perintah scaffold serta struktur folder yang disarankan. Pilihan ikut masuk ke dokumen untuk AI agent.',
    steps: [
      'Pilih satu opsi per kategori: web, mobile, backend, database, infrastruktur.',
      'Atur pilihan turunan yang muncul, mis. state management, router, adapter HTTP, ORM, atau library CSS.',
      'Centang kapabilitas tambahan (auth, Redis, Kafka, ledger, observability, dan lainnya).',
    ],
    tips: [
      'Semua perintah scaffold memakai @latest. Jangan mengunci versi dari ingatan; biarkan lockfile yang mengunci.',
      'Pilihan backend dan ORM menentukan file apa yang dibuat di generated/orm.',
      'Kapabilitas yang dicentang memengaruhi saran otomatis dan estimasi di dokumen klien.',
    ],
  },
  export: {
    title: 'Export',
    purpose: 'Mengubah project menjadi dokumen: folder ai/ untuk AI agent, kode turunan di generated/, BRD untuk klien, serta berkas project untuk disimpan.',
    steps: [
      'Baca "Ringkasan & saran" dulu. Selesaikan temuan Wajib sebelum mengekspor.',
      'Download folder ai/ (zip) lalu letakkan di root repo. AI agent membaca AGENTS.md lebih dulu.',
      'Isi data klien lalu Download BRD (.docx) untuk dokumen kebutuhan dan estimasi.',
      'Simpan .yaml atau .json bila ingin melanjutkan nanti atau menyimpannya di git.',
    ],
    tips: [
      'Isi folder generated/ adalah kerangka awal. Tinjau tipe data dan constraint sebelum dipakai.',
      'Estimasi di BRD bersifat heuristik; kalibrasi dengan faktor produktivitas.',
      'Pratinjau semua file ada di bawah, jadi kamu bisa memeriksa isinya sebelum mengunduh.',
    ],
  },
}
