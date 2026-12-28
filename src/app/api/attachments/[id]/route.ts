import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProjectAccess } from "@/lib/authorization";
import { deleteAttachmentFile, getAttachmentFullPath } from "@/lib/upload";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  const attachment = await prisma.attachment.findUnique({
    where: { id },
    include: {
      task: {
        select: { projectId: true },
      },
    },
  });

  if (!attachment) {
    return NextResponse.json(
      { error: "Attachment tidak ditemukan." },
      { status: 404 },
    );
  }

  // Wajib anggota project atau Admin untuk mengunduh file
  const access = await requireProjectAccess(attachment.task.projectId);
  if (!access.ok) return access.response;

  try {
    const fullPath = getAttachmentFullPath(attachment.storedName);
    const fileBuffer = await fs.readFile(fullPath);

    const safeFileName = attachment.fileName.replace(/["\r\n]/g, "_");

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(fileBuffer.length),
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "File fisik tidak ditemukan di server." },
      { status: 404 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  const attachment = await prisma.attachment.findUnique({
    where: { id },
    include: {
      task: {
        select: { projectId: true },
      },
    },
  });

  if (!attachment) {
    return NextResponse.json(
      { error: "Attachment tidak ditemukan." },
      { status: 404 },
    );
  }

  const access = await requireProjectAccess(attachment.task.projectId);
  if (!access.ok) return access.response;

  await prisma.attachment.delete({ where: { id } });
  await deleteAttachmentFile(attachment.storedName);

  return NextResponse.json({ message: "Attachment berhasil dihapus" });
}
