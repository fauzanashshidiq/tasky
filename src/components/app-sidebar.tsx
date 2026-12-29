"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  CheckSquare,
  Folder,
  FolderKanban,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Role } from "@/generated/prisma/client";

type AppSidebarProps = {
  user: {
    name: string | null;
    email: string;
    role: Role;
  };
};

type QuickProject = {
  id: string;
  name: string;
  _count?: { tasks: number };
};

const STORAGE_KEY = "tasky:sidebar-collapsed";
const STORAGE_EVENT = "tasky:sidebar-storage";

function subscribeSidebarState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function getInitials(name: string | null, email: string): string {
  const source = (name || email).trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AppSidebar({ user }: AppSidebarProps) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    getSidebarServerSnapshot
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [projects, setProjects] = useState<QuickProject[]>([]);

  const toggleCollapsed = useCallback(() => {
    try {
      const next = window.localStorage.getItem(STORAGE_KEY) !== "1";
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        toggleCollapsed();
      }
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleCollapsed, mobileOpen]);

  useEffect(() => {
    let active = true;
    async function fetchQuickProjects() {
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active) setProjects(data.projects ?? []);
      } catch {
        // Abaikan jika gagal memuat daftar pintasan
      }
    }

    void fetchQuickProjects();
    function handleProjectsChanged() {
      void fetchQuickProjects();
    }
    window.addEventListener("tasky:projects-changed", handleProjectsChanged);
    return () => {
      active = false;
      window.removeEventListener(
        "tasky:projects-changed",
        handleProjectsChanged
      );
    };
  }, []);

  const navItems = [
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: FolderKanban,
      show: true,
      active: pathname === "/dashboard",
    },
    {
      href: "/admin/users",
      label: "Kelola User",
      icon: ShieldCheck,
      show: user.role === "ADMIN",
      active: pathname.startsWith("/admin/users"),
    },
  ].filter((item) => item.show);

  const initials = getInitials(user.name, user.email);

  return (
    <>
      {/* Mobile Top Bar (< md) — Pitch Black */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#050608]/95 px-4 text-zinc-100 backdrop-blur-md md:hidden">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 font-semibold tracking-tight text-zinc-100"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <CheckSquare className="size-4" strokeWidth={2.25} />
          </span>
          <span>Tasky</span>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          className="text-zinc-300 hover:bg-white/[0.08] hover:text-white"
          onClick={() => setMobileOpen(true)}
          aria-label="Buka menu navigasi"
          aria-expanded={mobileOpen}
          aria-controls="mobile-sidebar-drawer"
        >
          <Menu className="size-5" />
        </Button>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer — Pitch Black */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          id="mobile-sidebar-drawer"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex h-dvh w-72 max-w-[85%] flex-col border-e border-white/[0.08] bg-[#050608] text-zinc-100 shadow-2xl overscroll-contain">
            <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 font-semibold tracking-tight"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <CheckSquare className="size-4" strokeWidth={2.25} />
                </span>
                <span>Tasky</span>
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu navigasi"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 py-4">
              <nav aria-label="Menu utama" className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Menu
                </p>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`t-pressable flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium ${
                        item.active
                          ? "bg-white/[0.09] text-white"
                          : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                      }`}
                    >
                      <Icon className="size-4 shrink-0" strokeWidth={1.85} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {projects.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Proyek ({projects.length})
                  </p>
                  <div className="space-y-0.5">
                    {projects.slice(0, 10).map((proj) => {
                      const active = pathname === `/projects/${proj.id}`;
                      return (
                        <Link
                          key={proj.id}
                          href={`/projects/${proj.id}`}
                          onClick={() => setMobileOpen(false)}
                          className={`t-pressable flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm ${
                            active
                              ? "bg-white/[0.09] font-medium text-white"
                              : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Folder className="size-3.5 shrink-0" />
                            <span className="truncate">{proj.name}</span>
                          </span>
                          {typeof proj._count?.tasks === "number" && (
                            <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                              {proj._count.tasks}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.08] p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 px-1">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary-foreground">
                  {initials}
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {user.name ?? user.email}
                    </p>
                    <Badge
                      variant={user.role === "ADMIN" ? "default" : "secondary"}
                      className="shrink-0 px-1.5 py-0 text-[10px]"
                    >
                      {user.role}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-zinc-400">{user.email}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="t-pressable w-full justify-start gap-2 border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-destructive/40 hover:bg-destructive/15 hover:text-destructive"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="size-4 shrink-0" />
                Keluar dari akun
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Sidebar (md+) — Pitch Black (#050608), Zero Text Leak When Collapsed */}
      <aside
        aria-label="Sidebar navigasi"
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-e border-white/[0.08] bg-[#050608] text-zinc-100 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {/* Header: Brand + Collapse/Expand Toggle */}
        <div
          className={`flex h-15 shrink-0 items-center border-b border-white/[0.08] px-3 ${
            collapsed ? "justify-center" : "justify-between gap-2"
          }`}
        >
          {!collapsed && (
            <Link
              href="/dashboard"
              className="t-pressable flex min-w-0 items-center gap-2.5 rounded-lg py-1 pe-1"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <CheckSquare className="size-4" strokeWidth={2.25} />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-semibold tracking-tight text-white">
                  Tasky
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  Task Workspace
                </p>
              </div>
            </Link>
          )}

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleCollapsed}
            title={
              collapsed
                ? "Bentangkan sidebar (Ctrl+B)"
                : "Ciutkan sidebar (Ctrl+B)"
            }
            className="t-pressable shrink-0 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
            aria-label={
              collapsed
                ? "Bentangkan sidebar (Ctrl+B)"
                : "Ciutkan sidebar (Ctrl+B)"
            }
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" strokeWidth={1.85} />
            ) : (
              <PanelLeftClose className="size-4" strokeWidth={1.85} />
            )}
          </Button>
        </div>

        {/* Navigation + Quick Projects */}
        <div className="flex-1 space-y-6 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-4">
          <nav aria-label="Menu utama" className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider whitespace-nowrap text-zinc-500 uppercase">
                Menu
              </p>
            )}

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`t-pressable relative flex items-center rounded-lg text-sm font-medium ${
                    collapsed
                      ? "mx-auto size-10 justify-center"
                      : "gap-2.5 px-2.5 py-2"
                  } ${
                    item.active
                      ? "bg-white/[0.1] text-white"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                  }`}
                >
                  {item.active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-primary"
                    />
                  )}
                  <Icon
                    className="size-4 shrink-0"
                    strokeWidth={item.active ? 2.1 : 1.75}
                  />
                  {!collapsed && (
                    <span className="min-w-0 truncate whitespace-nowrap">
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {projects.length > 0 && (
            <div className="space-y-1">
              {!collapsed ? (
                <div className="flex items-center justify-between px-2.5 pb-1">
                  <p className="text-[11px] font-semibold tracking-wider whitespace-nowrap text-zinc-500 uppercase">
                    Proyek
                  </p>
                  <span className="text-[11px] font-medium tabular-nums text-zinc-500">
                    {projects.length}
                  </span>
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="mx-auto my-2 h-px w-6 bg-white/[0.08]"
                />
              )}

              <div className="space-y-1">
                {projects.slice(0, 8).map((proj) => {
                  const active = pathname === `/projects/${proj.id}`;
                  return (
                    <Link
                      key={proj.id}
                      href={`/projects/${proj.id}`}
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? `Proyek ${proj.name}` : undefined}
                      title={proj.name}
                      className={`t-pressable relative flex items-center rounded-lg text-sm ${
                        collapsed
                          ? "mx-auto size-10 justify-center"
                          : "justify-between gap-2 px-2.5 py-1.5"
                      } ${
                        active
                          ? "bg-white/[0.1] font-medium text-white"
                          : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 start-0 w-0.5 rounded-full bg-primary"
                        />
                      )}
                      {collapsed ? (
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.07] text-[10px] font-semibold text-zinc-200">
                          {proj.name.slice(0, 2).toUpperCase()}
                        </span>
                      ) : (
                        <>
                          <span className="flex min-w-0 items-center gap-2">
                            <Folder
                              className="size-3.5 shrink-0"
                              strokeWidth={1.75}
                            />
                            <span className="min-w-0 truncate whitespace-nowrap">
                              {proj.name}
                            </span>
                          </span>
                          {typeof proj._count?.tasks === "number" && (
                            <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px] tabular-nums text-zinc-400">
                              {proj._count.tasks}
                            </span>
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer: User Profile + Sign Out */}
        <div className="shrink-0 border-t border-white/[0.08] p-2.5">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <span
                title={`${user.name ?? user.email} (${user.role})`}
                aria-label={`${user.name ?? user.email} (${user.role})`}
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/25 text-xs font-semibold text-white ring-1 ring-white/[0.1]"
              >
                {initials}
              </span>

              <Button
                variant="ghost"
                size="icon-sm"
                title="Keluar dari akun"
                className="t-pressable text-zinc-400 hover:bg-destructive/20 hover:text-destructive"
                onClick={() => signOut({ callbackUrl: "/login" })}
                aria-label="Keluar dari akun"
              >
                <LogOut className="size-4" strokeWidth={1.75} />
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] p-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/25 text-xs font-semibold text-white ring-1 ring-white/[0.1]">
                  {initials}
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <p
                      className="min-w-0 truncate text-xs font-semibold whitespace-nowrap text-zinc-100"
                      title={user.name ?? user.email}
                    >
                      {user.name ?? user.email}
                    </p>
                    <Badge
                      variant={user.role === "ADMIN" ? "default" : "secondary"}
                      className="shrink-0 px-1.5 py-0 text-[10px]"
                    >
                      {user.role}
                    </Badge>
                  </div>
                  <p
                    className="truncate text-[11px] whitespace-nowrap text-zinc-400"
                    title={user.email}
                  >
                    {user.email}
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="t-pressable w-full justify-start gap-2 border-white/[0.1] bg-white/[0.03] whitespace-nowrap text-zinc-300 hover:border-destructive/40 hover:bg-destructive/15 hover:text-destructive"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="size-4 shrink-0" strokeWidth={1.75} />
                <span>Keluar dari akun</span>
              </Button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
