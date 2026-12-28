import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/authorization";
import { deleteAttachmentFile } from "@/lib/upload";

const updateUserRoleSchema = z.object({
  role: z.enum(["MEMBER", "ADMIN"]),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;

  const { id } = await params;

  try {
    const body = await request.json();
    const parsed = updateUserRoleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Role tidak valid. Gunakan MEMBER atau ADMIN." },
        { status: 400 },
      );
    }

    if (id === admin.user.id && parsed.data.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Anda tidak dapat menurunkan role akun Anda sendiri." },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "User tidak ditemukan." },
        { status: 404 },
      );
    }

    const user = await prisma.user.update({
      where: { id },
      data: { role: parsed.data.role },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ user });
  } catch (error) {
    console.error("Update user role error:", error);
    return NextResponse.json(
      { error: "Gagal mengubah role user" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;

  const { id } = await params;

  if (id === admin.user.id) {
    return NextResponse.json(
      { error: "Anda tidak dapat menghapus akun Anda sendiri." },
      { status: 400 },
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "User tidak ditemukan." },
      { status: 404 },
    );
  }

  try {
    // Bersihkan file fisik attachment dari project yang dimiliki user ini (yang akan ikut terhapus cascade)
    const attachments = await prisma.attachment.findMany({
      where: { task: { project: { ownerId: id } } },
      select: { storedName: true },
    });

    await prisma.user.delete({ where: { id } });

    await Promise.all(
      attachments.map((att) => deleteAttachmentFile(att.storedName)),
    );

    return NextResponse.json({ message: "User berhasil dihapus" });
  } catch (error) {
    console.error("Delete user error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus user" },
      { status: 500 },
    );
  }
}
