import Link from "next/link";
import { BrandHeader } from "@/components/BrandHeader";
import { requireOwner } from "@/lib/session";
import { signOut } from "@/auth";
import { PortalNav } from "@/components/portal/PortalNav";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const owner = await requireOwner(); // re-checks the allow-list on every request
  return (
    <div className="min-h-screen bg-[#F2F6F7]">
      <BrandHeader
        compact
        subtitle="Owner Portal"
        right={
          <div className="flex items-center gap-3 text-[14px]">
            <span className="hidden text-grey-text sm:inline">{owner.email}</span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/portal/login" });
              }}
            >
              <button className="btn-ghost btn-sm">Sign out</button>
            </form>
          </div>
        }
      />
      <div className="border-b border-grey-soft bg-white">
        <div className="mx-auto flex max-w-[1400px] items-center gap-1 px-4 sm:px-8">
          <PortalNav />
          <Link href="/apply" target="_blank" className="ml-auto py-3 text-[14px] text-brand-strong underline-offset-2 hover:underline">
            View public form ↗
          </Link>
        </div>
      </div>
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8">{children}</main>
    </div>
  );
}
