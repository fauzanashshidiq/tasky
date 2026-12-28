"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Download,
  Kanban,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Table as TableIcon,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  MembersDialog,
  type ProjectMemberItem,
} from "@/components/members-dialog";
import { TaskDialog, type TaskItem } from "@/components/task-dialog";
import type { TaskPriority, TaskStatus } from "@/generated/prisma/client";

type ProjectDetail = {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  owner: {
    id: string;
    name: string | null;
    email: string;
  };
  members: ProjectMemberItem[];
};

const COLUMNS: { status: TaskStatus; label: string; accent: string }[] = [
  { status: "TODO", label: "To Do", accent: "bg-slate-500" },
  { status: "IN_PROGRESS", label: "In Progress", accent: "bg-amber-500" },
  { status: "DONE", label: "Done", accent: "bg-emerald-500" },
];

const PRIORITY_STYLE: Record<
  TaskPriority,
  { label: string; variant: "secondary" | "outline" | "destructive" }
> = {
  LOW: { label: "Low", variant: "secondary" },
  MEDIUM: { label: "Medium", variant: "outline" },
  HIGH: { label: "High", variant: "destructive" },
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [isOwnerOrAdmin, setIsOwnerOrAdmin] = useState(false);
  const [tasks, setTasks] = useState<TaskItem[]>([]);

  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"board" | "table">("board");

  // Modal state
  const [membersOpen, setMembersOpen] = useState(false);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);

  const fetchProject = useCallback(async () => {
    setIsLoadingProject(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat detail project");
      }
      setProject(data.project);
      setIsOwnerOrAdmin(Boolean(data.isOwnerOrAdmin));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat detail project",
      );
    } finally {
      setIsLoadingProject(false);
    }
  }, [projectId]);

  const fetchTasks = useCallback(async () => {
    setIsLoadingTasks(true);
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set("search", search.trim());
      if (statusFilter !== "ALL") query.set("status", statusFilter);
      if (assigneeFilter !== "ALL") query.set("assigneeId", assigneeFilter);

      const res = await fetch(
        `/api/projects/${projectId}/tasks?${query.toString()}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat task");
      }
      setTasks(data.tasks ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat task");
    } finally {
      setIsLoadingTasks(false);
    }
  }, [projectId, search, statusFilter, assigneeFilter]);

  useEffect(() => {
    fetchProject();
  }, [fetchProject]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTasks();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchTasks]);

  async function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    setUpdatingTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Gagal mengubah status task");
        return;
      }
      toast.success(`Status diubah ke ${STATUS_LABEL[nextStatus]}`);
      await fetchTasks();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function handleDeleteTask(taskId: string, taskTitle: string) {
    if (!window.confirm(`Hapus task "${taskTitle}"?`)) return;

    setUpdatingTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus task");
        return;
      }
      toast.success("Task berhasil dihapus");
      await fetchTasks();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function handleDeleteProject() {
    if (!project) return;
    if (
      !window.confirm(
        `Yakin ingin menghapus project "${project.name}" beserta seluruh task di dalamnya?`,
      )
    ) {
      return;
    }

    setIsDeletingProject(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus project");
        return;
      }
      toast.success("Project berhasil dihapus");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setIsDeletingProject(false);
    }
  }

  if (isLoadingProject) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <Card className="border-destructive/40">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <AlertCircle className="size-8 text-destructive" />
          <p className="font-medium">{error ?? "Project tidak ditemukan"}</p>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-primary hover:underline"
          >
            ← Kembali ke Dashboard
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Kembali ke Dashboard
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">
              {project.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {project.description || "Tidak ada deskripsi project."}
            </p>
            <p className="text-xs text-muted-foreground">
              Owner:{" "}
              <span className="font-medium text-foreground">
                {project.owner.name ?? project.owner.email}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMembersOpen(true)}
            >
              <Users className="size-4" />
              Anggota ({project.members.length})
            </Button>

            <Button
              size="sm"
              onClick={() => {
                setEditingTask(null);
                setTaskDialogOpen(true);
              }}
            >
              <Plus className="size-4" />
              Tambah Task
            </Button>

            {isOwnerOrAdmin && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteProject}
                disabled={isDeletingProject}
              >
                {isDeletingProject ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
                Hapus Project
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Search, Filter & View Toggle */}
      <div className="flex flex-col gap-3 rounded-xl border bg-background p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari judul atau deskripsi task..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>

          <select
            aria-label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
          >
            <option value="ALL">Semua Status</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </select>

          <select
            aria-label="Filter Assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
          >
            <option value="ALL">Semua Assignee</option>
            {project.members.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.name ?? m.user.email}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 self-end md:self-auto">
          <Button
            variant={viewMode === "board" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("board")}
          >
            <Kanban className="size-4" />
            Board
          </Button>
          <Button
            variant={viewMode === "table" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("table")}
          >
            <TableIcon className="size-4" />
            Tabel
          </Button>
        </div>
      </div>

      {/* Task Content */}
      {isLoadingTasks ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
          ))}
        </div>
      ) : viewMode === "board" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-3"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${col.accent}`} />
                    <h2 className="text-sm font-semibold">{col.label}</h2>
                  </div>
                  <Badge variant="secondary">{colTasks.length}</Badge>
                </div>

                {colTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                    Tidak ada task di {col.label}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => {
                      const isBusy = updatingTaskId === task.id;
                      const prio = PRIORITY_STYLE[task.priority];
                      return (
                        <Card key={task.id} className="shadow-xs">
                          <CardHeader className="space-y-1.5 pb-2">
                            <div className="flex items-start justify-between gap-2">
                              <Badge
                                variant={prio.variant}
                                className="text-[10px]"
                              >
                                {prio.label}
                              </Badge>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => {
                                    setEditingTask(task);
                                    setTaskDialogOpen(true);
                                  }}
                                  aria-label="Edit task"
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() =>
                                    handleDeleteTask(task.id, task.title)
                                  }
                                  disabled={isBusy}
                                  aria-label="Hapus task"
                                >
                                  <Trash2 className="size-3.5 text-destructive" />
                                </Button>
                              </div>
                            </div>
                            <CardTitle className="text-sm leading-snug">
                              {task.title}
                            </CardTitle>
                          </CardHeader>

                          <CardContent className="space-y-3 text-xs">
                            <p className="line-clamp-2 text-muted-foreground">
                              {task.description}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <User className="size-3.5" />
                                {task.assignee?.name ??
                                  task.assignee?.email ??
                                  "Belum ditugaskan"}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="size-3.5" />
                                {format(new Date(task.dueDate), "d MMM yyyy", {
                                  locale: idLocale,
                                })}
                              </span>
                            </div>

                            {task.attachments.length > 0 && (
                              <div className="space-y-1 border-t pt-2">
                                {task.attachments.map((att) => (
                                  <a
                                    key={att.id}
                                    href={`/api/attachments/${att.id}`}
                                    className="flex items-center justify-between rounded bg-muted/60 px-2 py-1 text-[11px] hover:bg-muted"
                                  >
                                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                                      <Paperclip className="size-3 shrink-0" />
                                      <span className="truncate">
                                        {att.fileName}
                                      </span>
                                    </span>
                                    <Download className="size-3 shrink-0 text-muted-foreground" />
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Tombol Transisi Status Berurutan */}
                            <div className="flex items-center justify-between gap-1.5 border-t pt-2">
                              {task.status === "TODO" && (
                                <Button
                                  variant="outline"
                                  size="xs"
                                  className="w-full"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStatusChange(task.id, "IN_PROGRESS")
                                  }
                                >
                                  Mulai Kerjakan
                                  <ArrowRight className="size-3" />
                                </Button>
                              )}

                              {task.status === "IN_PROGRESS" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusChange(task.id, "TODO")
                                    }
                                  >
                                    <ArrowLeft className="size-3" />
                                    To Do
                                  </Button>
                                  <Button
                                    variant="default"
                                    size="xs"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusChange(task.id, "DONE")
                                    }
                                  >
                                    Selesai
                                    <ArrowRight className="size-3" />
                                  </Button>
                                </>
                              )}

                              {task.status === "DONE" && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="w-full"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStatusChange(task.id, "IN_PROGRESS")
                                  }
                                >
                                  <ArrowLeft className="size-3" />
                                  Kembalikan ke In Progress
                                </Button>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <Card>
          <CardContent className="p-0">
            {tasks.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Tidak ada task yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Judul</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Prioritas</TableHead>
                      <TableHead>Assignee</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Lampiran</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tasks.map((task) => (
                      <TableRow key={task.id}>
                        <TableCell className="font-medium">
                          {task.title}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {STATUS_LABEL[task.status]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={PRIORITY_STYLE[task.priority].variant}
                          >
                            {PRIORITY_STYLE[task.priority].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {task.assignee?.name ?? task.assignee?.email ?? "-"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {format(new Date(task.dueDate), "d MMM yyyy", {
                            locale: idLocale,
                          })}
                        </TableCell>
                        <TableCell className="text-xs">
                          {task.attachments.length} file
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => {
                                setEditingTask(task);
                                setTaskDialogOpen(true);
                              }}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() =>
                                handleDeleteTask(task.id, task.title)
                              }
                            >
                              <Trash2 className="size-3.5 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modals */}
      <MembersDialog
        open={membersOpen}
        onOpenChange={setMembersOpen}
        projectId={project.id}
        ownerId={project.ownerId}
        isOwnerOrAdmin={isOwnerOrAdmin}
        members={project.members}
        onUpdated={fetchProject}
      />

      <TaskDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        projectId={project.id}
        members={project.members}
        editingTask={editingTask}
        onSaved={fetchTasks}
      />
    </div>
  );
}
