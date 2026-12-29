# Tasky - Team Project & Task Management

Aplikasi fullstack manajemen proyek dan tugas tim berbasis **Next.js (App Router) + TypeScript** dan **PostgreSQL**.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript
- **Database & ORM:** PostgreSQL 16 (Docker) + Prisma ORM v7
- **Authentication:** Auth.js (NextAuth v5) — Google OAuth & Email/Password (`bcryptjs`)
- **UI & Validasi:** Tailwind CSS v4, shadcn/ui, Zod

---

## Arsitektur & Alur Sistem

```mermaid
flowchart LR
    UI["Client UI (Next.js)"] --> Proxy["Route Guard (proxy.ts)"]
    UI --> API["API Route Handlers"]
    API --> RBAC["Server RBAC & Zod Validation"]
    RBAC --> Prisma["Prisma ORM v7"]
    Prisma --> DB[("PostgreSQL")]
    API --> Files[("Private Uploads (./uploads)")]
```

**Poin utama alur sistem:**

- **Authentication:** Mendukung login via Google OAuth maupun Email & Password. Sesi disimpan menggunakan cookie `httpOnly`. Halaman privat otomatis redirect ke `/login` melalui `src/proxy.ts`.
- **Authorization (RBAC Server-Side):**
  - `MEMBER`: Membuat project (otomatis jadi _owner_), mengelola task & lampiran di project yang diikuti, serta hanya bisa melihat project miliknya/yang diikuti.
  - `ADMIN`: Melihat seluruh project & task, mengubah role user (`MEMBER`/`ADMIN`), dan menghapus data apa pun.
  - Kelola anggota (via email) dan hapus project hanya diizinkan untuk **Owner project atau Admin**.
- **Aturan Task & Lampiran:**
  - `assignee` wajib anggota project dan `dueDate` minimal hari ini.
  - Workflow status hanya boleh berpindah berurutan: **`To Do` (default) → `In Progress` → `Done`** (tidak bisa loncat langsung dari `To Do` ke `Done`).
  - Lampiran mendukung **PDF, PNG, JPG, DOCX** (maks **2 MB**), divalidasi di server, disimpan di folder privat `./uploads/` (di luar `public/`), dan hanya dapat diunduh oleh anggota project atau Admin.

---

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ accounts : "oauth"
    users ||--o{ sessions : "sessions"
    users ||--o{ projects : "owns"
    users ||--o{ project_members : "joins"
    users ||--o{ tasks : "assigned"
    users ||--o{ attachments : "uploads"
    projects ||--o{ project_members : "members"
    projects ||--o{ tasks : "tasks"
    tasks ||--o{ attachments : "files"

    users {
        string id PK
        string name
        string email UK
        string passwordHash
        enum role "MEMBER | ADMIN"
    }
    projects {
        string id PK
        string name
        string description
        string ownerId FK
    }
    project_members {
        string id PK
        string projectId FK
        string userId FK
    }
    tasks {
        string id PK
        string title
        string description
        enum status "TODO | IN_PROGRESS | DONE"
        enum priority "LOW | MEDIUM | HIGH"
        datetime dueDate
        string projectId FK
        string assigneeId FK
    }
    attachments {
        string id PK
        string fileName
        string storedName UK
        string mimeType
        int fileSize
        string taskId FK
    }
```

---

## Panduan Instalasi

### 1. Clone & Install Package

```bash
git clone https://github.com/fauzanashshidiq/tasky.git
cd tasky
npm install
```

### 2. Jalankan PostgreSQL (Docker Compose)

```bash
docker compose up -d
```

_(Container PostgreSQL berjalan pada port `55432`.)_

### 3. Setup `.env`

Salin `.env.example` menjadi `.env`, lalu isi variabel berikut:

```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:55432/tasky?schema=public"
AUTH_SECRET="isi-random-secret-atau-jalankan-npx-auth-secret"
AUTH_GOOGLE_ID="google-oauth-client-id"
AUTH_GOOGLE_SECRET="google-oauth-client-secret"
```

_(Untuk Google OAuth, set Authorized Redirect URI ke `http://localhost:3000/api/auth/callback/google`.)_

### 4. Jalankan Migration & Seeder

```bash
npx prisma migrate dev
npx prisma generate
npx prisma db seed
```

### 5. Jalankan Aplikasi

```bash
npm run dev
```

Buka `http://localhost:3000`.

---

## Akun Demo (Hasil Seeder)

Password untuk semua akun demo: **`Password123!`**

| Role       | Email             | Keterangan                                          |
| ---------- | ----------------- | --------------------------------------------------- |
| **ADMIN**  | `admin@tasky.dev` | Akses penuh ke semua project & halaman Kelola User  |
| **MEMBER** | `alice@tasky.dev` | Owner & anggota project _Website Redesign_          |
| **MEMBER** | `budi@tasky.dev`  | Anggota _Website Redesign_ & Owner _Mobile App MVP_ |

---

## Dokumentasi API

File koleksi Postman siap import tersedia di [`docs/postman_collection.json`](./docs/postman_collection.json).

| Method             | Endpoint                      | Akses                   | Fungsi                                             |
| ------------------ | ----------------------------- | ----------------------- | -------------------------------------------------- |
| `POST`             | `/api/auth/register`          | Publik                  | Registrasi user baru (`MEMBER`)                    |
| `GET/POST`         | `/api/auth/[...nextauth]`     | Publik                  | Login Google OAuth, Credentials, & Session Auth.js |
| `GET`              | `/api/projects`               | Login                   | Daftar project sesuai hak akses                    |
| `POST`             | `/api/projects`               | Login                   | Buat project baru                                  |
| `GET/PATCH/DELETE` | `/api/projects/[id]`          | Anggota / Owner / Admin | Detail, edit, atau hapus project                   |
| `POST/DELETE`      | `/api/projects/[id]/members`  | Owner / Admin           | Tambah anggota (via email) / keluarkan anggota     |
| `GET/POST`         | `/api/projects/[id]/tasks`    | Anggota / Admin         | List/search/filter task & buat task baru           |
| `GET/PATCH/DELETE` | `/api/tasks/[id]`             | Anggota / Admin         | Detail, update (status berurutan), & hapus task    |
| `POST`             | `/api/tasks/[id]/attachments` | Anggota / Admin         | Upload file lampiran (PDF/PNG/JPG/DOCX ≤ 2 MB)     |
| `GET/DELETE`       | `/api/attachments/[id]`       | Anggota / Admin         | Download terproteksi & hapus lampiran              |
| `GET`              | `/api/admin/users`            | Admin                   | Daftar seluruh user                                |
| `PATCH/DELETE`     | `/api/admin/users/[id]`       | Admin                   | Ubah role user & hapus user                        |

---

## Struktur Direktori

```text
tasky/
├── docs/
│   └── postman_collection.json      # Koleksi Postman v2.1 siap import
├── prisma/
│   ├── migrations/                  # Riwayat migrasi SQL PostgreSQL
│   ├── schema.prisma                # Skema relasional database & enum
│   └── seed.ts                      # Seeder idempotent (1 Admin, 2 Member, 2 Project, 6 Task)
├── src/
│   ├── app/
│   │   ├── (app)/                   # Area terproteksi dengan collapsible sidebar
│   │   │   ├── admin/users/         # Halaman kelola user (khusus Admin)
│   │   │   ├── dashboard/           # Dashboard daftar project & statistik
│   │   │   ├── projects/[id]/       # Detail project (Kanban board, tabel, search & filter)
│   │   │   └── layout.tsx           # Server auth boundary (Suspense + RBAC shell)
│   │   ├── api/                     # REST API Route Handlers
│   │   │   ├── admin/users/         # Endpoint manajemen user khusus Admin
│   │   │   ├── attachments/[id]/    # Endpoint download & hapus attachment privat
│   │   │   ├── auth/                # Auth.js catch-all & endpoint registrasi
│   │   │   ├── projects/            # Endpoint CRUD project, member, & daftar task
│   │   │   └── tasks/[id]/          # Endpoint detail/update/delete task & upload file
│   │   ├── login/                   # Halaman login (Google OAuth + Credentials + Demo quick-fill)
│   │   ├── register/                # Halaman registrasi (Google OAuth + Email/Password)
│   │   ├── globals.css              # Tema OKLCH Soft Slate Dark & motion tokens
│   │   └── layout.tsx               # Root layout & Toaster
│   ├── components/
│   │   ├── ui/                      # Komponen dasar shadcn/ui
│   │   ├── app-sidebar.tsx          # Collapsible pitch-black sidebar + mobile drawer
│   │   ├── members-dialog.tsx       # Modal kelola anggota project via email
│   │   └── task-dialog.tsx          # Modal tambah/edit task & manajemen lampiran
│   ├── lib/
│   │   ├── authorization.ts         # Helper RBAC server-side real-time DB check
│   │   ├── prisma.ts                # Singleton PrismaClient v7 (@prisma/adapter-pg)
│   │   ├── task-rules.ts            # Validasi state machine status & due date
│   │   └── upload.ts                # Validasi ukuran, MIME, magic bytes, & private storage
│   ├── types/
│   │   └── next-auth.d.ts           # Augmentasi tipe Session & User Auth.js
│   ├── auth.ts                      # Konfigurasi utama Auth.js v5
│   └── proxy.ts                     # Route protection guard Next.js 16
├── uploads/                         # Folder penyimpanan privat lampiran runtime (di-ignore Git)
├── .env.example                     # Template konfigurasi environment variables
├── docker-compose.yml               # Konfigurasi container PostgreSQL 16 lokal
└── prisma7.config.ts                # Konfigurasi CLI, migration, & seed Prisma v7
```
