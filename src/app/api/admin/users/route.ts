import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/authorization";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;

  const users = await prisma.user.findMany({
    orderBy: [{ role: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      createdAt: true,
      _count: {
        select: {
          ownedProjects: true,
          projectMemberships: true,
          assignedTasks: true,
        },
      },
    },
  });

  return NextResponse.json({ users });
}
