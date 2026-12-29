import { NextResponse } from "next/server";
import { io } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/generated/prisma/client";

export type AuthUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
};

type AuthSuccess<T> = { ok: true } & T;
type AuthFailure = { ok: false; response: NextResponse };

export async function getCurrentUser(): Promise<AuthUser | null> {
  await io();
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
    },
  });

  return user;
}

export async function requireAuth(): Promise<
  AuthSuccess<{ user: AuthUser }> | AuthFailure
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized. Silakan login terlebih dahulu." },
        { status: 401 },
      ),
    };
  }
  return { ok: true, user };
}

export async function requireAdmin(): Promise<
  AuthSuccess<{ user: AuthUser }> | AuthFailure
> {
  const authResult = await requireAuth();
  if (!authResult.ok) return authResult;

  if (authResult.user.role !== "ADMIN") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Akses khusus Admin." },
        { status: 403 },
      ),
    };
  }

  return authResult;
}

export async function requireProjectAccess(projectId: string): Promise<
  | AuthSuccess<{
      user: AuthUser;
      project: { id: string; ownerId: string };
      isOwnerOrAdmin: boolean;
    }>
  | AuthFailure
> {
  const authResult = await requireAuth();
  if (!authResult.ok) return authResult;

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      members: {
        where: { userId: authResult.user.id },
        select: { id: true },
      },
    },
  });

  if (!project) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Project tidak ditemukan." },
        { status: 404 },
      ),
    };
  }

  const isAdmin = authResult.user.role === "ADMIN";
  const isOwner = project.ownerId === authResult.user.id;
  const isMember = project.members.length > 0;

  if (!isAdmin && !isOwner && !isMember) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Anda bukan anggota project ini." },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    user: authResult.user,
    project: { id: project.id, ownerId: project.ownerId },
    isOwnerOrAdmin: isAdmin || isOwner,
  };
}

export async function requireProjectManager(projectId: string): Promise<
  | AuthSuccess<{
      user: AuthUser;
      project: { id: string; ownerId: string };
    }>
  | AuthFailure
> {
  const access = await requireProjectAccess(projectId);
  if (!access.ok) return access;

  if (!access.isOwnerOrAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Hanya Owner project atau Admin yang diizinkan." },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    user: access.user,
    project: access.project,
  };
}
