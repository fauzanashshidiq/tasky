"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  AlertCircle,
  ArrowRight,
  FolderKanban,
  ListTodo,
  Loader2,
  Plus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ProjectItem = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  owner: {
    id: string;
    name: string | null;
    email: string;
  };
  _count: {
    members: number;
    tasks: number;
  };
};

function getInitials(name: string | null, email: string): string {
  const source = (name || email).trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchProjects = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat daftar project");
      }
      setProjects(data.projects ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          throw new Error(data.error ?? "Gagal memuat daftar project");
        }
        setProjects(data.projects ?? []);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memuat data"
        );
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateProject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(
          data.details?.[0]?.message ?? data.error ?? "Gagal membuat project"
        );
        return;
      }

      toast.success(`Project "${data.project.name}" dibuat`);
      setName("");
      setDescription("");
      setCreateOpen(false);
      window.dispatchEvent(new Event("tasky:projects-changed"));
      await fetchProjects();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setIsSubmitting(false);
    }
  }

  const totalTasks = projects.reduce((sum, p) => sum + p._count.tasks, 0);
  const totalMemberships = projects.reduce((sum, p) => sum + p._count.members, 0);

  return (
    <div className="t-panel-in space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-balance">
            Dashboard Project
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">
            Kelola proyek, anggota tim, dan progres tugas Anda di satu tempat.
          </p>
        </div>

        <Button className="t-pressable" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" strokeWidth={2} />
          Buat Project
        </Button>
      </div>

      {/* Ringkasan Statistik */}
      {!isLoading && !error && projects.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="t-surface flex items-center gap-3 rounded-xl border bg-card p-4">
            <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <FolderKanban className="size-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Total Project
              </p>
              <p className="text-xl font-bold tabular-nums">{projects.length}</p>
            </div>
          </div>

          <div className="t-surface flex items-center gap-3 rounded-xl border bg-card p-4">
            <div className="flex size-10 items-center justify-center rounded-lg bg-status-progress-bg text-status-progress">
              <ListTodo className="size-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Total Task
              </p>
              <p className="text-xl font-bold tabular-nums">{totalTasks}</p>
            </div>
          </div>

          <div className="t-surface flex items-center gap-3 rounded-xl border bg-card p-4">
            <div className="flex size-10 items-center justify-center rounded-lg bg-status-done-bg text-status-done">
              <Users className="size-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Total Keanggotaan
              </p>
              <p className="text-xl font-bold tabular-nums">{totalMemberships}</p>
            </div>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-1/3" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <Card className="border-destructive/40">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <AlertCircle className="size-8 text-destructive" />
            <div className="space-y-1">
              <p className="font-medium">Gagal memuat project</p>
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
            <Button variant="outline" onClick={fetchProjects}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!isLoading && !error && projects.length === 0 && (
        <Card className="t-surface">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <FolderKanban className="size-6" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold">Belum ada project</p>
              <p className="text-sm text-muted-foreground">
                Buat project pertamamu untuk mulai menambahkan anggota dan task.
              </p>
            </div>
            <Button className="t-pressable" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Buat Project Pertama
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Project Grid */}
      {!isLoading && !error && projects.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Card
              key={project.id}
              className="t-surface t-card-interactive flex flex-col justify-between bg-card"
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle
                    className="min-w-0 line-clamp-1 text-base tracking-tight"
                    title={project.name}
                  >
                    {project.name}
                  </CardTitle>
                  <Badge
                    variant="secondary"
                    className="shrink-0 text-[11px] font-normal tabular-nums"
                  >
                    {format(new Date(project.createdAt), "d MMM yyyy", {
                      locale: idLocale,
                    })}
                  </Badge>
                </div>
                <CardDescription className="line-clamp-2 min-h-[2.5rem] leading-relaxed">
                  {project.description || "Tidak ada deskripsi project."}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground">
                    {getInitials(project.owner.name, project.owner.email)}
                  </span>
                  <span className="truncate">
                    Owner:{" "}
                    <span className="font-medium text-foreground">
                      {project.owner.name ?? project.owner.email}
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5" strokeWidth={1.75} />
                    {project._count.members} anggota
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ListTodo className="size-3.5" strokeWidth={1.75} />
                    {project._count.tasks} task
                  </span>
                </div>
              </CardContent>

              <CardFooter className="border-t pt-3">
                <Link
                  href={`/projects/${project.id}`}
                  className="t-arrow-nudge inline-flex w-full items-center justify-between text-sm font-medium text-primary hover:underline"
                >
                  <span>Buka Project</span>
                  <ArrowRight className="t-arrow-right size-4" />
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Buat Project */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="overscroll-contain sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Buat Project Baru</DialogTitle>
            <DialogDescription>
              Anda otomatis menjadi Owner dan anggota dari project ini.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="project-name">Nama Project</Label>
              <Input
                id="project-name"
                placeholder="Contoh: Redesign Landing Page"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-desc">Deskripsi (Opsional)</Label>
              <Textarea
                id="project-desc"
                placeholder="Ringkasan tujuan atau ruang lingkup project..."
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="t-pressable"
                disabled={isSubmitting}
              >
                {isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
                Simpan Project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
