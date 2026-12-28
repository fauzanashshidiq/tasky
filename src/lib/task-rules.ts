import type { TaskStatus } from "@/generated/prisma/client";

const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["TODO", "DONE"],
  DONE: ["IN_PROGRESS"],
};

/**
 * Mengecek apakah perpindahan status sah (hanya boleh berurutan 1 langkah,
 * atau tetap di status yang sama saat mengedit field lain).
 */
export function isValidStatusTransition(
  currentStatus: TaskStatus,
  nextStatus: TaskStatus,
): boolean {
  if (currentStatus === nextStatus) return true;
  return ALLOWED_TRANSITIONS[currentStatus].includes(nextStatus);
}

export function getAllowedNextStatuses(
  currentStatus: TaskStatus,
): TaskStatus[] {
  return ALLOWED_TRANSITIONS[currentStatus];
}

/**
 * Mengecek apakah dueDate tidak sebelum hari ini (awal hari 00:00:00).
 */
export function isDueDateNotInPast(dueDate: Date): boolean {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const target = new Date(dueDate);
  target.setHours(0, 0, 0, 0);

  return target.getTime() >= todayStart.getTime();
}
