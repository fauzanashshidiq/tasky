"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Crown, Loader2, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type ProjectMemberItem = {
  id: string;
  userId: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    role: string;
  };
};

type MembersDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  ownerId: string;
  isOwnerOrAdmin: boolean;
  members: ProjectMemberItem[];
  onUpdated: () => Promise<void>;
};

export function MembersDialog({
  open,
  onOpenChange,
  projectId,
  ownerId,
  isOwnerOrAdmin,
  members,
  onUpdated,
}: MembersDialogProps) {
  const [email, setEmail] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function handleAddMember(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsAdding(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal menambahkan anggota");
        return;
      }

      toast.success("Anggota berhasil ditambahkan!");
      setEmail("");
      await onUpdated();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setIsAdding(false);
    }
  }

  async function handleRemoveMember(userId: string) {
    setRemovingId(userId);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/members?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Gagal mengeluarkan anggota");
        return;
      }

      toast.success("Anggota dikeluarkan dari project");
      await onUpdated();
    } catch {
      toast.error("Terjadi kesalahan jaringan");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Anggota Project ({members.length})</DialogTitle>
          <DialogDescription>
            Hanya anggota project yang dapat di-assign ke task dan mengunduh
            lampiran.
          </DialogDescription>
        </DialogHeader>

        {isOwnerOrAdmin && (
          <form onSubmit={handleAddMember} className="flex gap-2">
            <Input
              type="email"
              placeholder="Tambah anggota via email..."
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" disabled={isAdding}>
              {isAdding ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              Tambah
            </Button>
          </form>
        )}

        <div className="max-h-72 space-y-2 overflow-y-auto overscroll-contain pr-1">
          {members.map((m) => {
            const isOwner = m.user.id === ownerId;
            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border p-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-medium">
                      {m.user.name ?? m.user.email}
                    </p>
                    {isOwner && (
                      <Badge variant="secondary" className="gap-1 text-[10px]">
                        <Crown className="size-3" />
                        Owner
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {m.user.email}
                  </p>
                </div>

                {isOwnerOrAdmin && !isOwner && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleRemoveMember(m.user.id)}
                    disabled={removingId === m.user.id}
                    aria-label="Keluarkan anggota"
                  >
                    {removingId === m.user.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4 text-destructive" />
                    )}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
