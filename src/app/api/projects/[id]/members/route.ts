import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProjectManager } from "@/lib/authorization";

const addMemberSchema = z.object({
  email: z.string().trim().email("Format email tidak valid"),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  const { id: projectId } = await params;
  const manager = await requireProjectManager(projectId);
  if (!manager.ok) return manager.response;

  try {
    const body = await request.json();
    const parsed = addMemberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Email tidak valid" },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const targetUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, image: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: "User dengan email tersebut tidak ditemukan." },
        { status: 404 },
      );
    }

    const existing = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: { projectId, userId: targetUser.id },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "User tersebut sudah menjadi anggota project ini." },
        { status: 409 },
      );
    }

    const membership = await prisma.projectMember.create({
      data: {
        projectId,
        userId: targetUser.id,
      },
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
    });

    return NextResponse.json({ member: membership }, { status: 201 });
  } catch (error) {
    console.error("Add member error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan anggota" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const { id: projectId } = await params;
  const manager = await requireProjectManager(projectId);
  if (!manager.ok) return manager.response;

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");

  if (!userId) {
    return NextResponse.json(
      { error: "Parameter userId wajib diisi." },
      { status: 400 },
    );
  }

  if (userId === manager.project.ownerId) {
    return NextResponse.json(
      { error: "Owner project tidak dapat dikeluarkan dari project." },
      { status: 400 },
    );
  }

  try {
    await prisma.projectMember.delete({
      where: {
        projectId_userId: { projectId, userId },
      },
    });

    return NextResponse.json({ message: "Anggota berhasil dikeluarkan" });
  } catch {
    return NextResponse.json(
      { error: "Anggota tidak ditemukan pada project ini." },
      { status: 404 },
    );
  }
}
