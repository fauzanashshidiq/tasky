"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  AlertCircle,
  Loader2,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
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
import type { Role } from "@/generated/prisma/client";

type AdminUserItem = {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  createdAt: string;
  _count: {
    ownedProjects: number;
    projectMemberships: number;
    assignedTasks: number;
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

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [userPendingDelete, setUserPendingDelete] =
    useState<AdminUserItem | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat daftar user");
      }
      setUsers(data.users ?? []);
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
        const res = await fetch("/api/admin/users", { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          throw new Error(data.error ?? "Gagal memuat daftar user");
        }
        setUsers(data.users ?? []);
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

  async function handleRoleChange(userId: string, nextRole: Role) {
    setBusyUserId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal mengubah role user");
        await fetchUsers();
        return;
      }

      toast.success(`Role ${data.user.email} diubah menjadi ${nextRole}`);
      await fetchUsers();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function confirmDeleteUser() {
    if (!userPendingDelete) return;
    const target = userPendingDelete;
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus user");
        return;
      }

      toast.success("Akun user dihapus");
      setUserPendingDelete(null);
      window.dispatchEvent(new Event("tasky:projects-changed"));
      await fetchUsers();
    } catch {
      toast.error("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="t-panel-in space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-balance">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <ShieldCheck className="size-4" strokeWidth={2} />
            </span>
            Kelola User
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">
            Atur role pengguna (Admin / Member) atau hapus akun dari sistem.
          </p>
        </div>
        <Badge
          variant="secondary"
          className="gap-1.5 self-start tabular-nums sm:self-auto"
        >
          <Users className="size-3.5" />
          {users.length} user
        </Badge>
      </div>

      {isLoading && (
        <Card className="t-surface">
          <CardContent className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </CardContent>
        </Card>
      )}

      {!isLoading && error && (
        <Card className="border-destructive/40">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <AlertCircle className="size-8 text-destructive" />
            <p className="font-medium">{error}</p>
            <Button variant="outline" onClick={fetchUsers}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && (
        <Card className="t-surface bg-card">
          <CardContent className="p-0">
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Tabel daftar user"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-right">Project Dimiliki</TableHead>
                    <TableHead className="text-right">Task Ditugaskan</TableHead>
                    <TableHead>Terdaftar</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isBusy = busyUserId === u.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                              {getInitials(u.name, u.email)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">
                                {u.name ?? "Tanpa Nama"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <select
                            aria-label={`Role untuk ${u.email}`}
                            value={u.role}
                            disabled={isBusy}
                            onChange={(e) =>
                              handleRoleChange(u.id, e.target.value as Role)
                            }
                            className={`h-8 rounded-lg border border-input px-2.5 text-base font-semibold outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-xs ${
                              u.role === "ADMIN"
                                ? "bg-accent text-accent-foreground"
                                : "bg-background text-foreground"
                            }`}
                          >
                            <option value="MEMBER">MEMBER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {u._count.ownedProjects}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {u._count.assignedTasks}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                          {format(new Date(u.createdAt), "d MMM yyyy", {
                            locale: idLocale,
                          })}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="t-pressable"
                            disabled={isBusy}
                            onClick={() => setUserPendingDelete(u)}
                            aria-label={`Hapus akun ${u.email}`}
                          >
                            {isBusy ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Trash2 className="size-4 text-destructive" />
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Konfirmasi Hapus User */}
      <Dialog
        open={Boolean(userPendingDelete)}
        onOpenChange={(open) => {
          if (!open) setUserPendingDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Hapus akun &ldquo;
              {userPendingDelete?.name ?? userPendingDelete?.email}&rdquo;?
            </DialogTitle>
            <DialogDescription>
              Akun ini beserta {userPendingDelete?._count.ownedProjects ?? 0}{" "}
              project yang dimilikinya akan dihapus permanen dan tidak dapat
              dipulihkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setUserPendingDelete(null)}
              disabled={Boolean(busyUserId)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="t-pressable"
              onClick={confirmDeleteUser}
              disabled={Boolean(busyUserId)}
            >
              {busyUserId && <Loader2 className="mr-2 size-4 animate-spin" />}
              Hapus akun
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
