import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/authorization";
import { AppNavbar } from "@/components/app-navbar";

export const instant = false;

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AppNavbar
        user={{
          name: user.name,
          email: user.email,
          role: user.role,
        }}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
