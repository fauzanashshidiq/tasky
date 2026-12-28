import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProjectAccess } from "@/lib/authorization";
import { isDueDateNotInPast, isValidStatusTransition } from "@/lib/task-rules";
import { deleteAttachmentFile } from "@/lib/upload";

const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Judul task minimal 2 karakter")
    .max(200)
    .optional(),
  description: z
    .string()
    .trim()
    .min(2, "Deskripsi task wajib diisi")
    .max(5000)
    .optional(),
  assigneeId: z.string().trim().min(1).optional(),
  dueDate: z.coerce.date({ message: "Format due date tidak valid" }).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  const existing = await prisma.task.findUnique({
    where: { id },
    include: {
      assignee: {
        select: { id: true, name: true, email: true, image: true },
      },
      createdBy: {
        select: { id: true, name: true, email: true },
      },
      attachments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
          createdAt: true,
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Task tidak ditemukan." },
      { status: 404 },
    );
  }

  const access = await requireProjectAccess(existing.projectId);
  if (!access.ok) return access.response;

  return NextResponse.json({ task: existing });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params;

  const existing = await prisma.task.findUnique({
    where: { id },
    select: { id: true, projectId: true, status: true },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Task tidak ditemukan." },
      { status: 404 },
    );
  }

  const access = await requireProjectAccess(existing.projectId);
  if (!access.ok) return access.response;

  try {
    const body = await request.json();
    const parsed = updateTaskSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data update task tidak valid",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 },
      );
    }

    // Validasi 1: Workflow status hanya boleh berurutan
    if (
      parsed.data.status &&
      !isValidStatusTransition(existing.status, parsed.data.status)
    ) {
      return NextResponse.json(
        {
          error: `Perpindahan status dari ${existing.status} ke ${parsed.data.status} tidak diizinkan. Status harus berpindah secara berurutan (To Do -> In Progress -> Done).`,
        },
        { status: 400 },
      );
    }

    // Validasi 2: Jika dueDate diubah, tidak boleh sebelum hari ini
    if (parsed.data.dueDate && !isDueDateNotInPast(parsed.data.dueDate)) {
      return NextResponse.json(
        { error: "Due date tidak boleh sebelum hari ini." },
        { status: 400 },
      );
    }

    // Validasi 3: Jika assignee diubah, wajib anggota project
    if (parsed.data.assigneeId) {
      const isOwner = parsed.data.assigneeId === access.project.ownerId;
      const isMember = isOwner
        ? true
        : Boolean(
            await prisma.projectMember.findUnique({
              where: {
                projectId_userId: {
                  projectId: existing.projectId,
                  userId: parsed.data.assigneeId,
                },
              },
              select: { id: true },
            }),
          );

      if (!isMember) {
        return NextResponse.json(
          { error: "Assignee harus merupakan anggota dari project ini." },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.task.update({
      where: { id },
      data: parsed.data,
      include: {
        assignee: {
          select: { id: true, name: true, email: true, image: true },
        },
        createdBy: {
          select: { id: true, name: true, email: true },
        },
        attachments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            fileSize: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({ task: updated });
  } catch (error) {
    console.error("Update task error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui task" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  const existing = await prisma.task.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      attachments: { select: { storedName: true } },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Task tidak ditemukan." },
      { status: 404 },
    );
  }

  const access = await requireProjectAccess(existing.projectId);
  if (!access.ok) return access.response;

  await prisma.task.delete({ where: { id } });

  await Promise.all(
    existing.attachments.map((att) => deleteAttachmentFile(att.storedName)),
  );

  return NextResponse.json({ message: "Task berhasil dihapus" });
}
