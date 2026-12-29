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
  RotateCcw,
  Search,
  Table as TableIcon,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

const COLUMNS: {
  status: TaskStatus;
  label: string;
  dotClass: string;
  pillClass: string;
}[] = [
  {
    status: "TODO",
    label: "To Do",
    dotClass: "bg-status-todo",
    pillClass: "bg-status-todo-bg text-status-todo",
  },
  {
    status: "IN_PROGRESS",
    label: "In Progress",
    dotClass: "bg-status-progress",
    pillClass: "bg-status-progress-bg text-status-progress",
  },
  {
    status: "DONE",
    label: "Done",
    dotClass: "bg-status-done",
    pillClass: "bg-status-done-bg text-status-done",
  },
];

const PRIORITY_STYLE: Record<TaskPriority, { label: string; className: string }> =
  {
    LOW: {
      label: "Low",
      className: "bg-priority-low-bg text-priority-low",
    },
    MEDIUM: {
      label: "Medium",
      className: "bg-priority-medium-bg text-priority-medium",
    },
    HIGH: {
      label: "High",
      className: "bg-priority-high-bg text-priority-high",
    },
  };

const STATUS_STYLE: Record<TaskStatus, { label: string; className: string }> = {
  TODO: { label: "To Do", className: "bg-status-todo-bg text-status-todo" },
  IN_PROGRESS: {
    label: "In Progress",
    className: "bg-status-progress-bg text-status-progress",
  },
  DONE: { label: "Done", className: "bg-status-done-bg text-status-done" },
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

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"board" | "table">("board");

  const [membersOpen, setMembersOpen] = useState(false);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  // Destructive confirmation modals (better-writing: verb+object, explicit consequence)
  const [confirmDeleteProjectOpen, setConfirmDeleteProjectOpen] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [taskPendingDelete, setTaskPendingDelete] = useState<TaskItem | null>(
    null
  );

  const hasActiveFilter =
    Boolean(search.trim()) ||
    statusFilter !== "ALL" ||
    assigneeFilter !== "ALL";

  function resetFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setAssigneeFilter("ALL");
  }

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
        err instanceof Error ? err.message : "Gagal memuat detail project"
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
        { cache: "no-store" }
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
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          throw new Error(data.error ?? "Gagal memuat detail project");
        }
        setProject(data.project);
        setIsOwnerOrAdmin(Boolean(data.isOwnerOrAdmin));
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat detail project"
        );
      } finally {
        if (active) setIsLoadingProject(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [projectId]);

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
      toast.success(`Status diubah ke ${STATUS_STYLE[nextStatus].label}`);
      await fetchTasks();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function confirmDeleteTask() {
    if (!taskPendingDelete) return;
    const target = taskPendingDelete;
    setUpdatingTaskId(target.id);
    try {
      const res = await fetch(`/api/tasks/${target.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus task");
        return;
      }
      toast.success("Task dihapus");
      setTaskPendingDelete(null);
      window.dispatchEvent(new Event("tasky:projects-changed"));
      await fetchTasks();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function confirmDeleteProject() {
    if (!project) return;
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
      toast.success("Project dihapus");
      setConfirmDeleteProjectOpen(false);
      window.dispatchEvent(new Event("tasky:projects-changed"));
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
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
    <div className="t-panel-in space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/dashboard"
          className="t-arrow-nudge inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="t-arrow-left size-3.5" />
          Kembali ke Dashboard
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-balance">
              {project.name}
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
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
              className="t-pressable bg-card tabular-nums"
              onClick={() => setMembersOpen(true)}
            >
              <Users className="size-4" strokeWidth={1.75} />
              Kelola anggota ({project.members.length})
            </Button>

            {isOwnerOrAdmin && (
              <Button
                variant="destructive"
                size="sm"
                className="t-pressable"
                onClick={() => setConfirmDeleteProjectOpen(true)}
                disabled={isDeletingProject}
              >
                <Trash2 className="size-4" strokeWidth={1.75} />
                Hapus project
              </Button>
            )}

            <Button
              size="sm"
              className="t-pressable"
              onClick={() => {
                setEditingTask(null);
                setTaskDialogOpen(true);
              }}
            >
              <Plus className="size-4" strokeWidth={2} />
              Tambah task
            </Button>
          </div>
        </div>
      </div>

      {/* Search, Filter & Segmented View Toggle */}
      <div className="t-surface flex flex-col gap-3 rounded-xl border bg-card p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Cari judul atau deskripsi task"
              placeholder="Contoh: Wireframe landing page"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-8"
            />
          </div>

          <select
            aria-label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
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
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            <option value="ALL">Semua Assignee</option>
            {project.members.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.name ?? m.user.email}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="t-pressable shrink-0 text-muted-foreground"
              onClick={resetFilters}
            >
              <RotateCcw className="size-3.5" />
              Reset filter
            </Button>
          )}
        </div>

        <div
          role="group"
          aria-label="Mode tampilan task"
          className="inline-flex items-center gap-1 self-end rounded-lg bg-muted p-1 md:self-auto"
        >
          <button
            type="button"
            aria-pressed={viewMode === "board"}
            onClick={() => setViewMode("board")}
            className={`t-pressable inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
              viewMode === "board"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Kanban className="size-3.5" />
            Board
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "table"}
            onClick={() => setViewMode("table")}
            className={`t-pressable inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
              viewMode === "table"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TableIcon className="size-3.5" />
            Tabel
          </button>
        </div>
      </div>

      {/* Filtered Empty State (better-writing: names query & offers Clear filters) */}
      {!isLoadingTasks && tasks.length === 0 && hasActiveFilter ? (
        <Card className="t-surface bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="font-medium">
              {search.trim()
                ? `Tidak ada task untuk "${search.trim()}"`
                : "Tidak ada task yang sesuai filter"}
            </p>
            <p className="text-sm text-muted-foreground">
              Ubah kata kunci pencarian atau reset filter untuk melihat seluruh task.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="t-pressable"
              onClick={resetFilters}
            >
              <RotateCcw className="size-3.5" />
              Reset filter
            </Button>
          </CardContent>
        </Card>
      ) : isLoadingTasks ? (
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
                className="flex min-w-0 flex-col gap-3 rounded-xl border bg-muted p-3"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${col.dotClass}`} />
                    <h2 className="text-sm font-semibold tracking-tight">
                      {col.label}
                    </h2>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${col.pillClass}`}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed bg-card/35 py-8 text-center text-xs text-muted-foreground">
                    Belum ada task di {col.label}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => {
                      const isBusy = updatingTaskId === task.id;
                      const prio = PRIORITY_STYLE[task.priority];
                      return (
                        <Card
                          key={task.id}
                          className="t-surface t-card-interactive rounded-lg bg-card"
                        >
                          <CardHeader className="space-y-1.5 pb-2">
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${prio.className}`}
                              >
                                {prio.label}
                              </span>
                              <div className="flex items-center gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => {
                                    setEditingTask(task);
                                    setTaskDialogOpen(true);
                                  }}
                                  aria-label={`Edit task ${task.title}`}
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => setTaskPendingDelete(task)}
                                  disabled={isBusy}
                                  aria-label={`Hapus task ${task.title}`}
                                >
                                  <Trash2 className="size-3.5 text-destructive" />
                                </Button>
                              </div>
                            </div>
                            <CardTitle className="text-sm leading-snug tracking-tight">
                              {task.title}
                            </CardTitle>
                          </CardHeader>

                          <CardContent className="space-y-3 text-xs">
                            <p className="line-clamp-2 leading-relaxed text-muted-foreground text-pretty">
                              {task.description}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                              <span className="inline-flex min-w-0 items-center gap-1">
                                <User className="size-3.5 shrink-0" strokeWidth={1.75} />
                                <span className="truncate">
                                  {task.assignee?.name ??
                                    task.assignee?.email ??
                                    "Belum ditugaskan"}
                                </span>
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                                <Calendar className="size-3.5 shrink-0" strokeWidth={1.75} />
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
                                    title={att.fileName}
                                    className="t-pressable flex items-center justify-between gap-2 rounded-md bg-muted px-2 py-1 text-[11px] hover:bg-accent hover:text-accent-foreground"
                                  >
                                    <span className="inline-flex min-w-0 items-center gap-1">
                                      <Paperclip className="size-3 shrink-0" />
                                      <span className="truncate">
                                        {att.fileName}
                                      </span>
                                    </span>
                                    <Download className="size-3 shrink-0 opacity-70" />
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
                                  className="t-pressable t-arrow-nudge w-full bg-background/40"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStatusChange(task.id, "IN_PROGRESS")
                                  }
                                >
                                  Mulai kerjakan
                                  <ArrowRight className="t-arrow-right size-3" />
                                </Button>
                              )}

                              {task.status === "IN_PROGRESS" && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    className="t-pressable t-arrow-nudge"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusChange(task.id, "TODO")
                                    }
                                  >
                                    <ArrowLeft className="t-arrow-left size-3" />
                                    To Do
                                  </Button>
                                  <Button
                                    variant="default"
                                    size="xs"
                                    className="t-pressable t-arrow-nudge"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleStatusChange(task.id, "DONE")
                                    }
                                  >
                                    Tandai selesai
                                    <ArrowRight className="t-arrow-right size-3" />
                                  </Button>
                                </>
                              )}

                              {task.status === "DONE" && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  className="t-pressable t-arrow-nudge w-full"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStatusChange(task.id, "IN_PROGRESS")
                                  }
                                >
                                  <ArrowLeft className="t-arrow-left size-3" />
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
        <Card className="t-surface bg-card">
          <CardContent className="p-0">
            {tasks.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Belum ada task pada project ini.
              </div>
            ) : (
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Tabel daftar task"
              >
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
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[task.status].className}`}
                          >
                            {STATUS_STYLE[task.status].label}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PRIORITY_STYLE[task.priority].className}`}
                          >
                            {PRIORITY_STYLE[task.priority].label}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">
                          {task.assignee?.name ?? task.assignee?.email ?? "–"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums whitespace-nowrap">
                          {format(new Date(task.dueDate), "d MMM yyyy", {
                            locale: idLocale,
                          })}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {task.attachments.length} file
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Edit task ${task.title}`}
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
                              aria-label={`Hapus task ${task.title}`}
                              onClick={() => setTaskPendingDelete(task)}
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

      {/* Konfirmasi Hapus Task */}
      <Dialog
        open={Boolean(taskPendingDelete)}
        onOpenChange={(open) => {
          if (!open) setTaskPendingDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus task &ldquo;{taskPendingDelete?.title}&rdquo;?</DialogTitle>
            <DialogDescription>
              Task ini beserta {taskPendingDelete?.attachments.length ?? 0} file
              lampirannya akan dihapus permanen dan tidak dapat dipulihkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTaskPendingDelete(null)}
              disabled={Boolean(updatingTaskId)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="t-pressable"
              onClick={confirmDeleteTask}
              disabled={Boolean(updatingTaskId)}
            >
              {updatingTaskId && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Hapus task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Hapus Project */}
      <Dialog
        open={confirmDeleteProjectOpen}
        onOpenChange={setConfirmDeleteProjectOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus project &ldquo;{project.name}&rdquo;?</DialogTitle>
            <DialogDescription>
              Seluruh task, riwayat progres, dan file lampiran pada project ini
              akan dihapus permanen dan tidak dapat dipulihkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteProjectOpen(false)}
              disabled={isDeletingProject}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="t-pressable"
              onClick={confirmDeleteProject}
              disabled={isDeletingProject}
            >
              {isDeletingProject && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Hapus project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
