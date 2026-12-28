"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { AlertCircle, Loader2, ShieldCheck, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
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

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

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
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat data",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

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
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDeleteUser(user: AdminUserItem) {
    if (
      !window.confirm(
        `Yakin ingin menghapus user "${user.name ?? user.email}"? Project yang dimiliki user ini juga akan terhapus.`,
      )
    ) {
      return;
    }

    setBusyUserId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghapus user");
        return;
      }

      toast.success("User berhasil dihapus");
      await fetchUsers();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ShieldCheck className="size-6 text-primary" />
            Kelola User
          </h1>
          <p className="text-sm text-muted-foreground">
            Atur role pengguna (Admin / Member) atau hapus akun dari sistem.
          </p>
        </div>
        <Badge variant="secondary" className="gap-1">
          <Users className="size-3.5" />
          {users.length} user
        </Badge>
      </div>

      {isLoading && (
        <Card>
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
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Project Dimiliki</TableHead>
                    <TableHead>Task Ditugaskan</TableHead>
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
                          <div>
                            <p className="font-medium">
                              {u.name ?? "Tanpa Nama"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {u.email}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <select
                            aria-label={`Ubah role ${u.email}`}
                            value={u.role}
                            disabled={isBusy}
                            onChange={(e) =>
                              handleRoleChange(u.id, e.target.value as Role)
                            }
                            className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium outline-none focus-visible:border-ring"
                          >
                            <option value="MEMBER">MEMBER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        </TableCell>
                        <TableCell className="text-sm">
                          {u._count.ownedProjects}
                        </TableCell>
                        <TableCell className="text-sm">
                          {u._count.assignedTasks}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(u.createdAt), "d MMM yyyy", {
                            locale: idLocale,
                          })}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={isBusy}
                            onClick={() => handleDeleteUser(u)}
                            aria-label={`Hapus ${u.email}`}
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
    </div>
  );
}
