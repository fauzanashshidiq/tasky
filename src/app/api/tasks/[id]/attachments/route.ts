import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProjectAccess } from "@/lib/authorization";
import { deleteAttachmentFile, validateAndSaveAttachment } from "@/lib/upload";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  const { id: taskId } = await params;

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, projectId: true },
  });

  if (!task) {
    return NextResponse.json(
      { error: "Task tidak ditemukan." },
      { status: 404 },
    );
  }

  const access = await requireProjectAccess(task.projectId);
  if (!access.ok) return access.response;

  let savedStoredName: string | null = null;

  try {
    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "File wajib dilampirkan pada field 'file'." },
        { status: 400 },
      );
    }

    const saved = await validateAndSaveAttachment(fileEntry);
    if (!saved.ok) {
      return NextResponse.json({ error: saved.error }, { status: 400 });
    }

    savedStoredName = saved.storedName;

    const attachment = await prisma.attachment.create({
      data: {
        fileName: saved.fileName,
        storedName: saved.storedName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        taskId,
        uploadedById: access.user.id,
      },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (error) {
    if (savedStoredName) {
      await deleteAttachmentFile(savedStoredName);
    }
    console.error("Upload attachment error:", error);
    return NextResponse.json(
      { error: "Gagal mengunggah file" },
      { status: 500 },
    );
  }
}
