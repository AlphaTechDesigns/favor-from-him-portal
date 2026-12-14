import Image from "next/image";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { currentOwner } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner sign-in" };

export default async function LoginPage() {
  if (await currentOwner()) redirect("/portal");
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="w-full max-w-md animate-step-in rounded-card bg-white p-8 text-center shadow-[0_1px_0_#eee] sm:p-10">
        <div className="mx-auto flex w-fit items-center gap-3 rounded-2xl bg-navy px-5 py-3">
          <Image src="/emblem.webp" alt="" width={32} height={54} priority />
          <span className="font-brand text-[22px] font-bold tracking-[0.03em] text-brand-teal">Favor From Him</span>
        </div>
        <h1 className="h-display mt-6 text-[34px] leading-tight">
          Owner <span className="text-brand-strong">Portal</span>
        </h1>
        <p className="mt-3 text-[15px] text-grey-text">Private to Favor From Him staff. Sign in with your authorized Google account.</p>
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/portal" });
          }}
        >
          <button type="submit" className="btn mt-8 w-full border border-grey bg-white text-ink hover:border-brand-strong">
            <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Sign in with Google
          </button>
        </form>
        <p className="mt-6 text-[13px] text-grey-text">Sign-ins from any other Google account are refused and logged.</p>
      </div>
    </main>
  );
}
