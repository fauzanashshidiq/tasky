import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  Role,
  TaskPriority,
  TaskStatus,
} from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(17, 0, 0, 0);
  return date;
}

async function main() {
  console.log("Seeding database...");

  const defaultPasswordHash = await bcrypt.hash("Password123!", 10);

  // Users (1 Admin dan 2 Members)
  const admin = await prisma.user.upsert({
    where: { email: "admin@tasky.dev" },
    update: {},
    create: {
      name: "Admin Tasky",
      email: "admin@tasky.dev",
      passwordHash: defaultPasswordHash,
      role: Role.ADMIN,
    },
  });

  const fauzan = await prisma.user.upsert({
    where: { email: "fauzan@tasky.dev" },
    update: {},
    create: {
      name: "Fauzan",
      email: "fauzan@tasky.dev",
      passwordHash: defaultPasswordHash,
      role: Role.MEMBER,
    },
  });

  const ashshidiq = await prisma.user.upsert({
    where: { email: "ashshidiq@tasky.dev" },
    update: {},
    create: {
      name: "Ashshidiq",
      email: "ashshidiq@tasky.dev",
      passwordHash: defaultPasswordHash,
      role: Role.MEMBER,
    },
  });

  // Projects (2 Projects)
  const projectWeb = await prisma.project.upsert({
    where: { id: "seed-project-web" },
    update: {},
    create: {
      id: "seed-project-web",
      name: "Website Redesign",
      description: "Pembaruan tampilan landing page dan dashboard pelanggan.",
      ownerId: fauzan.id,
    },
  });

  const projectMobile = await prisma.project.upsert({
    where: { id: "seed-project-mobile" },
    update: {},
    create: {
      id: "seed-project-mobile",
      name: "Mobile App MVP",
      description:
        "Pengembangan aplikasi mobile versi awal untuk tim internal.",
      ownerId: ashshidiq.id,
    },
  });

  // Project Members
  const memberships = [
    { projectId: projectWeb.id, userId: fauzan.id },
    { projectId: projectWeb.id, userId: ashshidiq.id },
    { projectId: projectMobile.id, userId: ashshidiq.id },
  ];

  for (const m of memberships) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: m.projectId,
          userId: m.userId,
        },
      },
      update: {},
      create: m,
    });
  }

  // Tasks di semua status (TODO, IN_PROGRESS, DONE)
  const tasks = [
    {
      id: "seed-task-1",
      title: "Desain wireframe halaman utama",
      description: "Buat wireframe responsif untuk versi desktop dan mobile.",
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      dueDate: daysFromNow(2),
      projectId: projectWeb.id,
      assigneeId: fauzan.id,
      createdById: fauzan.id,
    },
    {
      id: "seed-task-2",
      title: "Implementasi navbar & autentikasi",
      description: "Integrasikan navigasi utama dengan status login pengguna.",
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      dueDate: daysFromNow(4),
      projectId: projectWeb.id,
      assigneeId: ashshidiq.id,
      createdById: fauzan.id,
    },
    {
      id: "seed-task-3",
      title: "Optimasi SEO & metadata halaman",
      description: "Tambahkan OpenGraph, sitemap, dan meta description.",
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      dueDate: daysFromNow(7),
      projectId: projectWeb.id,
      assigneeId: ashshidiq.id,
      createdById: fauzan.id,
    },
    {
      id: "seed-task-4",
      title: "Setup proyek & struktur navigasi",
      description: "Inisialisasi routing dasar dan layout screen utama.",
      status: TaskStatus.DONE,
      priority: TaskPriority.MEDIUM,
      dueDate: daysFromNow(3),
      projectId: projectMobile.id,
      assigneeId: ashshidiq.id,
      createdById: fauzan.id,
    },
    {
      id: "seed-task-5",
      title: "Integrasi API daftar task",
      description: "Hubungkan screen daftar task dengan endpoint backend.",
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      dueDate: daysFromNow(5),
      projectId: projectMobile.id,
      assigneeId: ashshidiq.id,
      createdById: fauzan.id,
    },
    {
      id: "seed-task-6",
      title: "Tambahkan notifikasi pengingat deadline",
      description: "Kirim notifikasi lokal 1 hari sebelum due date task.",
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      dueDate: daysFromNow(10),
      projectId: projectMobile.id,
      assigneeId: ashshidiq.id,
      createdById: fauzan.id,
    },
  ];

  for (const task of tasks) {
    await prisma.task.upsert({
      where: { id: task.id },
      update: {},
      create: task,
    });
  }

  console.log("Seeding selesai!");
  console.log("Akun demo (password semua: Password123!):");
  console.log(`- Admin  : ${admin.email}`);
  console.log(`- Member : ${fauzan.email}`);
  console.log(`- Member : ${ashshidiq.email}`);
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
