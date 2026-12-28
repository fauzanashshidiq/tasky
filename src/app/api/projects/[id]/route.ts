import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  requireProjectAccess,
  requireProjectManager,
} from "@/lib/authorization";
import { deleteAttachmentFile } from "@/lib/upload";

const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama project minimal 2 karakter")
    .max(120)
    .optional(),
  description: z.string().trim().max(1000).nullable().optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const access = await requireProjectAccess(id);
  if (!access.ok) return access.response;

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      owner: {
        select: { id: true, name: true, email: true, image: true, role: true },
      },
      members: {
        orderBy: { joinedAt: "asc" },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              role: true,
            },
          },
        },
      },
      _count: {
        select: { tasks: true, members: true },
      },
    },
  });

  return NextResponse.json({
    project,
    isOwnerOrAdmin: access.isOwnerOrAdmin,
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const manager = await requireProjectManager(id);
  if (!manager.ok) return manager.response;

  try {
    const body = await request.json();
    const parsed = updateProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data update project tidak valid",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 },
      );
    }

    const project = await prisma.project.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ project });
  } catch (error) {
    console.error("Update project error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui project" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const manager = await requireProjectManager(id);
  if (!manager.ok) return manager.response;

  try {
    // Bersihkan file attachment fisik milik semua task di project ini
    const attachments = await prisma.attachment.findMany({
      where: { task: { projectId: id } },
      select: { storedName: true },
    });

    await prisma.project.delete({ where: { id } });

    await Promise.all(
      attachments.map((att) => deleteAttachmentFile(att.storedName)),
    );

    return NextResponse.json({ message: "Project berhasil dihapus" });
  } catch (error) {
    console.error("Delete project error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus project" },
      { status: 500 },
    );
  }
}
