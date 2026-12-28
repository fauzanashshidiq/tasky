import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProjectAccess } from "@/lib/authorization";
import { isDueDateNotInPast } from "@/lib/task-rules";
import { deleteAttachmentFile, validateAndSaveAttachment } from "@/lib/upload";
import type {
  Prisma,
  TaskPriority,
  TaskStatus,
} from "@/generated/prisma/client";

const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Judul task minimal 2 karakter").max(200),
  description: z.string().trim().min(2, "Deskripsi task wajib diisi").max(5000),
  assigneeId: z.string().trim().min(1, "Assignee wajib dipilih"),
  dueDate: z.coerce.date({ message: "Format due date tidak valid" }),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
});

const VALID_STATUSES = new Set<TaskStatus>(["TODO", "IN_PROGRESS", "DONE"]);
const VALID_PRIORITIES = new Set<TaskPriority>(["LOW", "MEDIUM", "HIGH"]);

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, { params }: RouteContext) {
  const { id: projectId } = await params;
  const access = await requireProjectAccess(projectId);
  if (!access.ok) return access.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim();
  const status = searchParams.get("status") as TaskStatus | null;
  const assigneeId = searchParams.get("assigneeId")?.trim();
  const priority = searchParams.get("priority") as TaskPriority | null;

  const where: Prisma.TaskWhereInput = { projectId };

  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  if (status && VALID_STATUSES.has(status)) {
    where.status = status;
  }

  if (assigneeId) {
    where.assigneeId = assigneeId;
  }

  if (priority && VALID_PRIORITIES.has(priority)) {
    where.priority = priority;
  }

  const tasks = await prisma.task.findMany({
    where,
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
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

  return NextResponse.json({ tasks });
}

export async function POST(request: Request, { params }: RouteContext) {
  const { id: projectId } = await params;
  const access = await requireProjectAccess(projectId);
  if (!access.ok) return access.response;

  let savedStoredName: string | null = null;

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let rawData: Record<string, unknown>;
    let uploadedFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      rawData = {
        title: formData.get("title"),
        description: formData.get("description"),
        assigneeId: formData.get("assigneeId"),
        dueDate: formData.get("dueDate"),
        priority: formData.get("priority"),
      };
      const fileEntry = formData.get("attachment");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        uploadedFile = fileEntry;
      }
    } else {
      rawData = await request.json();
    }

    const parsed = createTaskSchema.safeParse(rawData);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data task tidak valid",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 },
      );
    }

    // Validasi 1: due_date tidak boleh sebelum hari ini
    if (!isDueDateNotInPast(parsed.data.dueDate)) {
      return NextResponse.json(
        { error: "Due date tidak boleh sebelum hari ini." },
        { status: 400 },
      );
    }

    // Validasi 2: assignee wajib anggota (atau owner) dari project ini
    const isAssigneeOwner = parsed.data.assigneeId === access.project.ownerId;
    const assigneeMember = isAssigneeOwner
      ? true
      : Boolean(
          await prisma.projectMember.findUnique({
            where: {
              projectId_userId: {
                projectId,
                userId: parsed.data.assigneeId,
              },
            },
            select: { id: true },
          }),
        );

    if (!assigneeMember) {
      return NextResponse.json(
        { error: "Assignee harus merupakan anggota dari project ini." },
        { status: 400 },
      );
    }

    // Validasi 3: jika ada attachment opsional, validasi & simpan di server
    let attachmentData:
      | {
          fileName: string;
          storedName: string;
          mimeType: string;
          fileSize: number;
          uploadedById: string;
        }
      | undefined;

    if (uploadedFile) {
      const saved = await validateAndSaveAttachment(uploadedFile);
      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 400 });
      }
      savedStoredName = saved.storedName;
      attachmentData = {
        fileName: saved.fileName,
        storedName: saved.storedName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        uploadedById: access.user.id,
      };
    }

    const task = await prisma.task.create({
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate,
        status: "TODO",
        projectId,
        assigneeId: parsed.data.assigneeId,
        createdById: access.user.id,
        ...(attachmentData
          ? {
              attachments: {
                create: attachmentData,
              },
            }
          : {}),
      },
      include: {
        assignee: {
          select: { id: true, name: true, email: true, image: true },
        },
        createdBy: {
          select: { id: true, name: true, email: true },
        },
        attachments: {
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

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    if (savedStoredName) {
      await deleteAttachmentFile(savedStoredName);
    }
    console.error("Create task error:", error);
    return NextResponse.json({ error: "Gagal membuat task" }, { status: 500 });
  }
}
