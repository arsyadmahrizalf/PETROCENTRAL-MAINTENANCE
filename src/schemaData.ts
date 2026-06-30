/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DBTable, RelationLink, MockUser, MockEquipment, MockMaintenanceRecord, MockSparePartUsed, MockOperatingHour } from './types';

export const SCHEMA_TABLES: DBTable[] = [
  {
    name: 'users',
    description: 'Menyimpan data pengguna atau staf pemeliharaan (teknisi, supervisor, dan admin) yang bertanggung jawab atas operasi pabrik.',
    simpleIntro: 'Tabel ini seperti daftar karyawan di pabrik. Setiap teknisi memiliki ID unik untuk melacak siapa yang melakukan perbaikan atau mencatat jam operasional mesin.',
    columns: [
      {
        name: 'id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: true,
        isForeignKey: false,
        description: 'ID unik pengguna (Primary Key), biasanya terhubung dengan Supabase Auth.',
        simpleExplanation: 'Kunci Unik berupa baris acak huruf/angka. Diperlukan agar sistem tidak bingung jika ada dua karyawan bernama "Agus".'
      },
      {
        name: 'full_name',
        type: 'VARCHAR(100)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Nama lengkap teknisi atau staf.',
        simpleExplanation: 'Teks nama lengkap, kuota maks 100 karakter. Contoh: "Agus Setiawan".'
      },
      {
        name: 'email',
        type: 'VARCHAR(100)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Alamat email aktif (Unik).',
        simpleExplanation: 'Alamat surat elektronik untuk login dan notifikasi. Harus bersifat unik antar akun.'
      },
      {
        name: 'role',
        type: 'VARCHAR(50)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Peran pengguna di sistem: Technician, Supervisor, atau Admin.',
        simpleExplanation: 'Menentukan hak akses. Teknisi mencatat aktivitas, supervisor menyetujui, dan admin mengatur semuanya.'
      },
      {
        name: 'created_at',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Waktu pembuatan akun secara otomatis.',
        simpleExplanation: 'Mencatat tanggal dan jam presisi kapan akun ini didaftarkan.'
      }
    ]
  },
  {
    name: 'equipment',
    description: 'Menyimpan informasi mesin produksi dan aset manufaktur di dalam pabrik.',
    simpleIntro: 'Tabel ini melacak semua mesin fisik yang ada di pabrik. Tanpa mesin terdaftar di sini, kita tidak bisa menjadwalkan servis ataupun melacak kerusakannya.',
    columns: [
      {
        name: 'id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: true,
        isForeignKey: false,
        description: 'ID unik mesin (Primary Key).',
        simpleExplanation: 'Kode acak unik untuk membedakan mesin satu dengan mesin lainnya, sekalipun namanya sama.'
      },
      {
        name: 'equipment_code',
        type: 'VARCHAR(50)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Kode aset pabrik yang ditempel di fisik mesin (Unik). Contoh: "CNC-01".',
        simpleExplanation: 'Kode singkat identitas mesin di lapangan, mempermudah komunikasi tim lapangan. Harus unik.'
      },
      {
        name: 'name',
        type: 'VARCHAR(100)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Nama mesin/peralatan.',
        simpleExplanation: 'Nama umum perangkat. Contoh: "CNC Milling Machine" atau "Boiler Tekanan Tinggi".'
      },
      {
        name: 'category',
        type: 'VARCHAR(50)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Jenis klasifikasi mesin (e.g., Machining, Assembly, Utility).',
        simpleExplanation: 'Mengelompokkan mesin berdasarkan fungsinya agar analisis performa per departemen lebih mudah.'
      },
      {
        name: 'location',
        type: 'VARCHAR(100)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Lokasi fisik penempatan mesin dalam area pabrik.',
        simpleExplanation: 'Membantu teknisi mengetahui di mana letak mesin berada saat menerima perintah kerja. Contoh: "Lantai 1 - Produksi Utama".'
      },
      {
        name: 'status',
        type: 'VARCHAR(20)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Kondisi mesin saat ini: Operational, Under Maintenance, atau Breakdown.',
        simpleExplanation: 'Status real-time mesin. Hijau berarti menyala operasional, kuning sedang diservis, merah rusak total.'
      },
      {
        name: 'purchase_date',
        type: 'DATE',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal mesin dibeli/diperoleh.',
        simpleExplanation: 'Penting untuk memperkirakan umur ekonomis mesin dan masa garansi suku cadang.'
      },
      {
        name: 'created_at',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal input data mesin ke sistem.',
        simpleExplanation: 'Mencatat otomatis kapan entri mesin ini dibuat.'
      }
    ]
  },
  {
    name: 'maintenance_records',
    description: 'Menyimpan riwayat perawatan, servis, maupun perbaikan darurat mesin.',
    simpleIntro: 'Tabel ini adalah inti dari "Historical Maintenance". Setiap kali mesin diperiksa, dibersihkan, atau diperbaiki, catatan lengkapnya akan disimpan di sini.',
    columns: [
      {
        name: 'id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: true,
        isForeignKey: false,
        description: 'ID unik kegiatan perawatan (Primary Key).',
        simpleExplanation: 'Nomor referensi unik otomatis untuk mewakili setiap aktivitas servis tunggal.'
      },
      {
        name: 'equipment_id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'equipment.id',
        description: 'ID mesin yang diperbaiki (Foreign Key -> equipment.id).',
        simpleExplanation: 'Kunci Tamu. Menghubungkan servis ini dengan mesin target di tabel "equipment". Jadi kita tahu mesin apa yang sedang rusak.'
      },
      {
        name: 'technician_id',
        type: 'UUID',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'users.id',
        description: 'ID staf pemeliharaan (Foreign Key -> users.id).',
        simpleExplanation: 'Kunci Tamu. Menghubungkan servis ke karyawan di tabel "users" agar kita tahu siapa teknisi yang bertanggung jawab.'
      },
      {
        name: 'maintenance_type',
        type: 'VARCHAR(50)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Kategori perawatan (e.g., Preventive, Corrective, Breakdown).',
        simpleExplanation: 'Preventive = Servis rutin pencegahan. Corrective = Perbaikan masalah kecil. Breakdown = Mesin rusak total mendadak.'
      },
      {
        name: 'title',
        type: 'VARCHAR(150)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Masalah utama atau judul pekerjaan.',
        simpleExplanation: 'Judul singkat tugas perawatan. Contoh: "Ganti Oli Pompa Hidrolik".'
      },
      {
        name: 'description',
        type: 'TEXT',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Detail kronologi kerusakan dan tindakan perbaikan.',
        simpleExplanation: 'Catatan teks panjang yang diisi teknisi mengenai kronologis temuan masalah dan detail penanganannya.'
      },
      {
        name: 'scheduled_date',
        type: 'DATE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal rencana pengerjaan.',
        simpleExplanation: 'Tanggal kapan pemeliharaan ini direncanakan dimulai (berguna untuk filter jadwal).'
      },
      {
        name: 'completion_date',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Waktu selesai ditangani secara aktual.',
        simpleExplanation: 'Waktu presisi kapan teknisi menutup berkas perbaikan ini karena mesin sudah sehat kembali.'
      },
      {
        name: 'cost',
        type: 'NUMERIC(12, 2)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Biaya jasa eksternal atau operasional di luar suku cadang.',
        simpleExplanation: 'Angka nominal biaya. e.g., Sewa alat khusus atau ongkos kontraktor luar. Suku cadang dihitung terpisah di tabel berikutnya.'
      },
      {
        name: 'created_at',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Waktu input laporan maintenance ke sistem.',
        simpleExplanation: 'Log sistem mendeteksi kapan pelaporan ini mulai dibuat.'
      }
    ]
  },
  {
    name: 'spare_parts_used',
    description: 'Menyimpan rincian berbagai suku cadang (spare parts) yang digunakan di setiap kegiatan perawatan.',
    simpleIntro: 'Tabel penghubung antara suku cadang dengan tindakan servis. Satu kegiatan perawatan bisa memakai beberapa suku cadang berbeda, rincian harganya dicatat di sini.',
    columns: [
      {
        name: 'id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: true,
        isForeignKey: false,
        description: 'ID unik baris penggunaan log suku cadang (Primary Key).',
        simpleExplanation: 'ID entri rincian pemakaian suku cadang.'
      },
      {
        name: 'maintenance_record_id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'maintenance_records.id',
        description: 'ID laporan perbaikan terkait (Foreign Key -> maintenance_records.id).',
        simpleExplanation: 'Kunci Tamu. Menghubungkan suku cadang ini ke salah satu baris riwayat di "maintenance_records" agar terlacak di pekerjaan mana suku cadang dipasang.'
      },
      {
        name: 'part_name',
        type: 'VARCHAR(100)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Nama resmi suku cadang.',
        simpleExplanation: 'Nama fisik komponen yang dipasang. Contoh: "V-Belt A-48" atau "Gasket Teflon Boiler".'
      },
      {
        name: 'part_number',
        type: 'VARCHAR(50)',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Nomor seri suku cadang dari pabrik pembuat.',
        simpleExplanation: 'Nomor bagian/part number yang tertera di kardus atau nomor katalog agar tidak salah saat memesan lagi. Contoh: "PN-9983-A".'
      },
      {
        name: 'quantity',
        type: 'INTEGER',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Jumlah suku cadang yang digunakan.',
        simpleExplanation: 'Berapa banyak kuantitas item yang terpasang pada satu perbaikan (misal: "4" unit baut atau "2" filter).'
      },
      {
        name: 'unit_cost',
        type: 'NUMERIC(12, 2)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Harga satuan dari suku cadang saat digunakan.',
        simpleExplanation: 'Nilai rupiah per unit barang. Berguna untuk mengkalkulasi harga suku cadang terpakai (Quantity x Unit Cost).'
      },
      {
        name: 'created_at',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal input data log pemakaian.',
        simpleExplanation: 'Catatan waktu internal.'
      }
    ]
  },
  {
    name: 'operating_hours',
    description: 'Menyimpan jam operasional harian atau periodik mesin.',
    simpleIntro: 'Mesin manufaktur dirancang menyala berjam-jam. Tabel ini mencatat akumulasi runtime mesin sehingga sistem bisa meramal kapan waktu terbaik melakukan preventive maintenance (misal: servis berkala setelah mesin menyala 500 jam).',
    columns: [
      {
        name: 'id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: true,
        isForeignKey: false,
        description: 'ID unik log pencatatan jam operasional (Primary Key).',
        simpleExplanation: 'ID entri acak unik untuk data pembacaan jam operasional (hour meter).'
      },
      {
        name: 'equipment_id',
        type: 'UUID',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'equipment.id',
        description: 'ID mesin yang dihitung jam kerjanya (Foreign Key -> equipment.id).',
        simpleExplanation: 'Kunci Tamu. Menunjuk ke mesin di tabel "equipment" yang dicatat odometer jamnya.'
      },
      {
        name: 'reading_date',
        type: 'DATE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal pembacaan meteran / pencatatan.',
        simpleExplanation: 'Hari dilakukannya pembacaan data.'
      },
      {
        name: 'cumulative_hours',
        type: 'NUMERIC(10, 2)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Total akumulasi jam kerja mesin dari awal dibeli hingga tanggal pencatatan.',
        simpleExplanation: 'Sama seperti odometer mobil. Nilai jam total mesin terakumulasi (misal: "8745.2" jam).'
      },
      {
        name: 'daily_runtime',
        type: 'NUMERIC(4, 2)',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Durasi waktu mesin menyala aktif di hari tersebut (dalam satuan jam).',
        simpleExplanation: 'Jumlah jam aktif harian (contoh: "14.5" jam menyala dalam sehari).'
      },
      {
        name: 'recorded_by',
        type: 'UUID',
        isNullable: true,
        isPrimaryKey: false,
        isForeignKey: true,
        foreignKeyTarget: 'users.id',
        description: 'Teknisi yang mengupdate/membaca angka (Foreign Key -> users.id).',
        simpleExplanation: 'Kunci Tamu. Menunjuk ke teknisi ("users") yang mencatat meteran jam kerja ini.'
      },
      {
        name: 'created_at',
        type: 'TIMESTAMP WITH TIME ZONE',
        isNullable: false,
        isPrimaryKey: false,
        isForeignKey: false,
        description: 'Tanggal perekaman data ke database.',
        simpleExplanation: 'Waktu log perekaman masuk ke sistem.'
      }
    ]
  }
];

export const RELATIONS: RelationLink[] = [
  {
    fromTable: 'maintenance_records',
    fromCol: 'equipment_id',
    toTable: 'equipment',
    toCol: 'id',
    description: 'Banyak catatan pemeliharaan merujuk ke satu mesin spesifik. (Many-to-One)'
  },
  {
    fromTable: 'maintenance_records',
    fromCol: 'technician_id',
    toTable: 'users',
    toCol: 'id',
    description: 'Banyak catatan pemeliharaan dikerjakan oleh satu orang teknisi yang sama. (Many-to-One)'
  },
  {
    fromTable: 'spare_parts_used',
    fromCol: 'maintenance_record_id',
    toTable: 'maintenance_records',
    toCol: 'id',
    description: 'Satu riwayat pemeliharaan dapat memakai beberapa jenis suku cadang terpisah. (Many-to-One)'
  },
  {
    fromTable: 'operating_hours',
    fromCol: 'equipment_id',
    toTable: 'equipment',
    toCol: 'id',
    description: 'Satu mesin mengumpulkan log jam operasional berkali-kali untuk pencatatan histori runtime. (Many-to-One)'
  },
  {
    fromTable: 'operating_hours',
    fromCol: 'recorded_by',
    toTable: 'users',
    toCol: 'id',
    description: 'Teknisi yang memverifikasi pembacaan odometer / sensor jam mesin. (Many-to-One)'
  }
];

// --- REALISTIC FACTORY MOCK DATA ---

export const MOCK_USERS: MockUser[] = [
  {
    id: 'u1111111-1111-1111-1111-111111111111',
    full_name: 'Agus Setiawan',
    email: 'agus.setiawan@petrocentral.com',
    role: 'Technician',
    created_at: '2026-01-10T08:00:00Z'
  },
  {
    id: 'u2222222-2222-2222-2222-222222222222',
    full_name: 'Budi Raharjo',
    email: 'budi.raharjo@petrocentral.com',
    role: 'Technician',
    created_at: '2026-01-12T09:30:00Z'
  },
  {
    id: 'u3333333-3333-3333-3333-333333333333',
    full_name: 'Citra Lestari',
    email: 'citra.lestari@petrocentral.com',
    role: 'Supervisor',
    created_at: '2025-12-01T07:15:00Z'
  }
];

export const MOCK_EQUIPMENT: MockEquipment[] = [
  {
    id: 'e1111111-1111-1111-1111-111111111111',
    equipment_code: 'CNC-M101',
    name: 'CNC Milling Machine - Haas VF-2',
    category: 'Machining',
    location: 'Lantai 1 - Bengkel Bubut Utama',
    status: 'Operational',
    purchase_date: '2023-05-15',
    created_at: '2026-01-01T00:00:00Z'
  },
  {
    id: 'e2222222-2222-2222-2222-222222222222',
    equipment_code: 'ROB-A205',
    name: 'Robotic Welding Arm - Fanuc ARC 100',
    category: 'Assembly',
    location: 'Lantai 1 - Jalur Las Otomatis B',
    status: 'Under Maintenance',
    purchase_date: '2024-02-10',
    created_at: '2026-01-01T00:00:00Z'
  },
  {
    id: 'e3333333-3333-3333-3333-333333333333',
    equipment_code: 'BOI-U302',
    name: 'Steam Boiler - Miura LX-200',
    category: 'Utility',
    location: 'Gedung Utilitas Belakang',
    status: 'Breakdown',
    purchase_date: '2021-11-20',
    created_at: '2026-01-01T00:00:00Z'
  },
  {
    id: 'e4444444-4444-4444-4444-444444444444',
    equipment_code: 'PKG-P401',
    name: 'Rotary Box Packaging - Bosch H12',
    category: 'Packaging',
    location: 'Lantai 2 - Gudang Pengemasan Akhir',
    status: 'Operational',
    purchase_date: '2025-06-01',
    created_at: '2026-01-01T00:00:00Z'
  }
];

export const MOCK_RECORDS: MockMaintenanceRecord[] = [
  {
    id: 'm1111111-1111-1111-1111-111111111111',
    equipment_id: 'e1111111-1111-1111-1111-111111111111', // CNC-M101
    technician_id: 'u1111111-1111-1111-1111-111111111111', // Agus
    maintenance_type: 'Preventive',
    title: 'Kalibrasi Spindle & Ganti Cairan Coolant',
    description: 'Pembersihan sumbatan filter cairan pendingin. Kalibrasi sumbu X/Y/Z menggunakan dial indicator presisi 0.01mm. Penggantian cairan coolant tipe sintesis 20 liter.',
    scheduled_date: '2026-06-10',
    completion_date: '2026-06-10T11:45:00Z',
    cost: 1500000,
    created_at: '2026-06-10T07:00:00Z',
    downtime_hours: 4.75,
    root_cause: 'Calibration Drift'
  },
  {
    id: 'm2222222-2222-2222-2222-222222222222',
    equipment_id: 'e2222222-2222-2222-2222-222222222222', // ROB-A205
    technician_id: 'u2222222-2222-2222-2222-222222222222', // Budi
    maintenance_type: 'Corrective',
    title: 'Penggantian Kabel Power Motor Servo Joint 3',
    description: 'Ditemukan kabel sensor dan kelistrikan di Joint-3 mulai retak di pelindung luarnya dan sesekali loss-signal. Kabel baru ditarik lewat pemandu kabel (flex rack). Penyetelan ulang posisi home servo.',
    scheduled_date: '2026-06-12',
    completion_date: '2026-06-13T10:00:00Z',
    cost: 3200000,
    created_at: '2026-06-11T13:00:00Z',
    downtime_hours: 21.0,
    root_cause: 'Electrical Failure'
  },
  {
    id: 'm3333333-3333-3333-3333-333333333333',
    equipment_id: 'e3333333-3333-3333-3333-333333333333', // BOI-U302
    technician_id: 'u1111111-1111-1111-1111-111111111111', // Agus
    maintenance_type: 'Breakdown',
    title: 'Kerusakan Safety Relief Valve Masih Bocor',
    description: 'Boiler mati mendadak setelah alarm batas tekanan berbunyi. Tekanan uap meluap dari Relief Valve yang macet di posisi terbuka. Dibutuhkan bongkar valve dan penggantian gasket dalam secepatnya.',
    scheduled_date: '2026-06-13',
    completion_date: '', // Belum selesai / Overdue
    cost: 5000000,
    created_at: '2026-06-13T08:15:00Z',
    downtime_hours: 36.0,
    root_cause: 'Mechanical Wear'
  },
  {
    id: 'm-ex-4001',
    equipment_id: 'e4444444-4444-4444-4444-444444444444', // PKG-P401
    technician_id: 'u2222222-2222-2222-2222-222222222222', // Budi
    maintenance_type: 'Breakdown',
    title: 'Sensor Proximity Macet Karena Debu Sisa Box',
    description: 'Rotary pack mandek di tengah siklus. Terdeteksi sensor feedback mendeteksi sinyal palsu terus menerus akibat akumulasi residu debu karton. Sensor dibersihkan dan dialihkan posisinya.',
    scheduled_date: '2026-06-05',
    completion_date: '2026-06-05T15:00:00Z',
    cost: 850000,
    created_at: '2026-06-05T12:00:00Z',
    downtime_hours: 3.0,
    root_cause: 'Lack of Maintenance'
  },
  {
    id: 'm-ex-4002',
    equipment_id: 'e1111111-1111-1111-1111-111111111111', // CNC-M101
    technician_id: 'u1111111-1111-1111-1111-111111111111', // Agus
    maintenance_type: 'Breakdown',
    title: 'Patah Gigi Gearbox Spindle Sumbu Z',
    description: 'Spindle terkunci mendadak ketika memotong logam keras S50C. Diperlukan overhaul gearbox utama sumbu Z dan penggantian gigi reduksi rasio 1:4 yang rompal.',
    scheduled_date: '2026-06-02',
    completion_date: '2026-06-04T12:00:00Z',
    cost: 8900000,
    created_at: '2026-06-02T08:00:00Z',
    downtime_hours: 52.0,
    root_cause: 'Mechanical Wear'
  },
  {
    id: 'm-ex-4003',
    equipment_id: 'e2222222-2222-2222-2222-222222222222', // ROB-A205
    technician_id: 'u2222222-2222-2222-2222-222222222222', // Budi
    maintenance_type: 'Breakdown',
    title: 'Limit Switch Joint 1 Tergencet Benda Kerja',
    description: 'Lengan robot menabrak batas penyangga akibat kesalahan koordinat entri program g-code baru. Limit switch bengkok total dan putus arus keselamatan (Emergency Loop).',
    scheduled_date: '2026-06-08',
    completion_date: '2026-06-08T18:00:00Z',
    cost: 1200000,
    created_at: '2026-06-08T10:00:00Z',
    downtime_hours: 8.0,
    root_cause: 'Operator Error'
  },
  {
    id: 'm-ex-4004',
    equipment_id: 'e3333333-3333-3333-3333-333333333333', // BOI-U302
    technician_id: 'u1111111-1111-1111-1111-111111111111', // Agus
    maintenance_type: 'Breakdown',
    title: 'Overheat Kontaktor Pompa Feedwater',
    description: 'Suplai air boiler terputus mendadak karena kontaktor magnetik panel kontrol gosong akibat sambungan mur terminal kendor (loss contact/busur listrik). Ganti unit kontaktor baru.',
    scheduled_date: '2026-05-28',
    completion_date: '2026-05-28T14:45:00Z',
    cost: 1450000,
    created_at: '2026-05-28T09:00:00Z',
    downtime_hours: 5.75,
    root_cause: 'Electrical Failure'
  },
  {
    id: 'm-ex-4005',
    equipment_id: 'e4444444-4444-4444-4444-444444444444', // PKG-P401
    technician_id: 'u2222222-2222-2222-2222-222222222222', // Budi
    maintenance_type: 'Breakdown',
    title: 'Belt Konveyor Utama Sobek / Aus Samping',
    description: 'Konveyor pengemasan bergeser ke kiri terus menerus menyenggol dinding rel pelindung besi hingga sobek 1.5 meter. Dilakukan pemotongan, penyambungan vulcanizing dingin, dan alignment pulley.',
    scheduled_date: '2026-05-25',
    completion_date: '2026-05-26T12:00:00Z',
    cost: 2100000,
    created_at: '2026-05-25T11:00:00Z',
    downtime_hours: 25.0,
    root_cause: 'Mechanical Wear'
  },
  {
    id: 'm-ex-4006',
    equipment_id: 'e2222222-2222-2222-2222-222222222222', // ROB-A205
    technician_id: 'u3333333-3333-3333-3333-333333333333', // Citra
    maintenance_type: 'Breakdown',
    title: 'Short Circuit Board Driver Servo Mitsubishi',
    description: 'Terjadi percikan api kecil dari modul penggerak motor joint nomor 2 akibat kondensasi uap basah saat pembersihan tangki area terdekat. Ganti board penggerak cadangan rakit.',
    scheduled_date: '2026-06-01',
    completion_date: '2026-06-01T21:00:00Z',
    cost: 9200000,
    created_at: '2026-06-01T13:00:00Z',
    downtime_hours: 8.0,
    root_cause: 'Electrical Failure'
  },
  {
    id: 'm-ex-4007',
    equipment_id: 'e1111111-1111-1111-1111-111111111111', // CNC-M101
    technician_id: 'u1111111-1111-1111-1111-111111111111', // Agus
    maintenance_type: 'Breakdown',
    title: 'Overload Macet Pembuang Scrap (Chip Conveyor)',
    description: 'Scrap logam bertumpuk menyumbat engsel rantai penarik scrap hingga motor penggerak proteksi thermal macet. Dilakukan pembongkaran penutup, pengurasan scrap, dan penyetelan torsi pengaman.',
    scheduled_date: '2026-05-20',
    completion_date: '2026-05-20T17:00:00Z',
    cost: 650000,
    created_at: '2026-05-20T11:00:00Z',
    downtime_hours: 6.0,
    root_cause: 'Operator Error'
  }
];

export const MOCK_SPARE_PARTS: MockSparePartUsed[] = [
  {
    id: 's1111111-1111-1111-1111-111111111111',
    maintenance_record_id: 'm1111111-1111-1111-1111-111111111111', // Kalibrasi CNC
    part_name: 'Premium Synthetic Coolant (Canister)',
    part_number: 'SYN-COOL-20L',
    quantity: 1,
    unit_cost: 650000,
    created_at: '2026-06-10T09:00:00Z'
  },
  {
    id: 's2222222-2222-2222-2222-222222222222',
    maintenance_record_id: 'm1111111-1111-1111-1111-111111111111', // Kalibrasi CNC
    part_name: 'Fine Mesh Fluid Mesh Filter',
    part_number: 'FIL-M-342',
    quantity: 2,
    unit_cost: 75000,
    created_at: '2026-06-10T09:10:00Z'
  },
  {
    id: 's3333333-3333-3333-3333-333333333333',
    maintenance_record_id: 'm2222222-2222-2222-2222-222222222222', // Kabel joint robo
    part_name: 'Industrial Flexible Shielded Harness Joint 3',
    part_number: 'CBL-FN-J3',
    quantity: 1,
    unit_cost: 1450000,
    created_at: '2026-06-12T10:30:00Z'
  }
];

export const MOCK_OPERATING_HOURS: MockOperatingHour[] = [
  {
    id: 'o1111111-1111-1111-1111-111111111111',
    equipment_id: 'e1111111-1111-1111-1111-111111111111', // CNC
    reading_date: '2026-06-10',
    cumulative_hours: 3450.5,
    daily_runtime: 8.5,
    recorded_by: 'u1111111-1111-1111-1111-111111111111',
    created_at: '2026-06-10T17:00:00Z'
  },
  {
    id: 'o2222222-2222-2222-2222-222222222222',
    equipment_id: 'e1111111-1111-1111-1111-111111111111', // CNC
    reading_date: '2026-06-11',
    cumulative_hours: 3459.0,
    daily_runtime: 8.5,
    recorded_by: 'u1111111-1111-1111-1111-111111111111',
    created_at: '2026-06-11T17:00:00Z'
  },
  {
    id: 'o3333333-3333-3333-3333-333333333333',
    equipment_id: 'e2222222-2222-2222-2222-222222222222', // Robot Arm
    reading_date: '2026-06-11',
    cumulative_hours: 1205.2,
    daily_runtime: 6.0,
    recorded_by: 'u2222222-2222-2222-2222-222222222222',
    created_at: '2026-06-11T17:15:00Z'
  }
];
