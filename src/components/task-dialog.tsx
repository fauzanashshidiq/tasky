"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Download,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TaskPriority, TaskStatus } from "@/generated/prisma/client";
import type { ProjectMemberItem } from "./members-dialog";

export type AttachmentItem = {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
};

export type TaskItem = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  assigneeId: string | null;
  assignee: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  attachments: AttachmentItem[];
};

type TaskDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  members: ProjectMemberItem[];
  editingTask: TaskItem | null;
  onSaved: () => Promise<void>;
};

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toDateInputValue(isoString: string): string {
  const date = new Date(isoString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TaskDialog({
  open,
  onOpenChange,
  projectId,
  members,
  editingTask,
  onSaved,
}: TaskDialogProps) {
  const isEdit = Boolean(editingTask);

  const [today, setToday] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [file, setFile] = useState<File | null>(null);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const currentToday = getTodayDateString();
    setToday(currentToday);

    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setAssigneeId(editingTask.assigneeId ?? members[0]?.user.id ?? "");
      setDueDate(toDateInputValue(editingTask.dueDate));
      setPriority(editingTask.priority);
      setAttachments(editingTask.attachments);
      setFile(null);
    } else {
      setTitle("");
      setDescription("");
      setAssigneeId(members[0]?.user.id ?? "");
      setDueDate(currentToday);
      setPriority("MEDIUM");
      setAttachments([]);
      setFile(null);
    }
  }, [editingTask, members, open]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (isEdit && editingTask) {
        const res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description,
            assigneeId,
            dueDate,
            priority,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(
            data.details?.[0]?.message ?? data.error ?? "Gagal memperbarui task"
          );
          return;
        }
        toast.success("Perubahan task disimpan");
      } else {
        const formData = new FormData();
        formData.append("title", title);
        formData.append("description", description);
        formData.append("assigneeId", assigneeId);
        formData.append("dueDate", dueDate);
        formData.append("priority", priority);
        if (file) {
          formData.append("attachment", file);
        }

        const res = await fetch(`/api/projects/${projectId}/tasks`, {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(
            data.details?.[0]?.message ?? data.error ?? "Gagal membuat task"
          );
          return;
        }
        toast.success("Task dibuat");
        window.dispatchEvent(new Event("tasky:projects-changed"));
      }

      onOpenChange(false);
      await onSaved();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUploadExtraFile(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected || !editingTask) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selected);

      const res = await fetch(`/api/tasks/${editingTask.id}/attachments`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal mengunggah lampiran");
        return;
      }

      setAttachments((prev) => [data.attachment, ...prev]);
      toast.success("Lampiran diunggah");
      await onSaved();
    } catch {
      toast.error("Tidak dapat mengunggah file. Periksa koneksi Anda.");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    try {
      const res = await fetch(`/api/attachments/${attachmentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus lampiran");
        return;
      }
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      toast.success("Lampiran dihapus");
      await onSaved();
    } catch {
      toast.error("Tidak dapat menghapus lampiran. Periksa koneksi Anda.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto overscroll-contain sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Task" : "Tambah Task Baru"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Perbarui detail task atau kelola lampiran pendukung."
              : "Task baru otomatis dimulai dari status To Do."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Judul Task</Label>
            <Input
              id="task-title"
              placeholder="Contoh: Implementasi halaman login"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Deskripsi</Label>
            <Textarea
              id="task-desc"
              placeholder="Rincian pekerjaan dan kriteria selesai…"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              minLength={2}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-assignee">Assignee (Anggota Project)</Label>
              <select
                id="task-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                required
                className="flex h-8 w-full rounded-lg border border-input bg-card px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              >
                {members.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.name ?? m.user.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Prioritas</Label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                required
                className="flex h-8 w-full rounded-lg border border-input bg-card px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-due">Due Date (Minimal hari ini)</Label>
            <Input
              id="task-due"
              type="date"
              min={today || undefined}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </div>

          {!isEdit && (
            <div className="space-y-1.5">
              <Label htmlFor="task-file">
                Lampiran Opsional (PDF, PNG, JPG, DOCX — maks 2 MB)
              </Label>
              <Input
                id="task-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.docx"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
          )}

          {isEdit && (
            <div className="space-y-2 rounded-lg border bg-background/40 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums">
                  <Paperclip className="size-3.5 shrink-0" />
                  Lampiran ({attachments.length})
                </span>
                <label className="t-pressable inline-flex cursor-pointer items-center gap-1 rounded-md border bg-card px-2.5 py-1 text-xs font-medium hover:bg-secondary">
                  {isUploading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  Unggah File
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.docx"
                    className="hidden"
                    onChange={handleUploadExtraFile}
                    disabled={isUploading}
                  />
                </label>
              </div>

              {attachments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada lampiran. Format didukung: PDF, PNG, JPG, DOCX (maks 2 MB).
                </p>
              ) : (
                <div className="space-y-1.5">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-card px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium" title={att.fileName}>
                          {att.fileName}
                        </p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {formatBytes(att.fileSize)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/attachments/${att.id}`}
                          className="inline-flex size-7 items-center justify-center rounded-md hover:bg-secondary"
                          aria-label={`Unduh lampiran ${att.fileName}`}
                          title="Unduh lampiran"
                        >
                          <Download className="size-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id)}
                          className="inline-flex size-7 items-center justify-center rounded-md text-destructive hover:bg-destructive/15"
                          aria-label={`Hapus lampiran ${att.fileName}`}
                          title="Hapus lampiran"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button type="submit" className="t-pressable" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              {isEdit ? "Simpan perubahan" : "Buat task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
