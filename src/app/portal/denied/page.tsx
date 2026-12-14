import Link from "next/link";

export const metadata = { title: "Access denied" };

export default function Denied() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="w-full max-w-md animate-step-in rounded-card bg-white p-8 text-center sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF3F2] text-[24px] text-[#9A2A1E]" aria-hidden>
          ✕
        </div>
        <h1 className="h-display mt-5 text-[30px]">This portal is private</h1>
        <p className="mt-3 text-[15px]">
          The Google account you used isn&rsquo;t authorized for the Favor From Him Owner Portal. The attempt has been logged.
        </p>
        <p className="mt-2 text-[15px] text-grey-text">Looking to apply for help? Use the public application instead.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/apply" className="btn-primary">
            Go to the application
          </Link>
          <Link href="/portal/login" className="btn-ghost">
            Try another account
          </Link>
        </div>
      </div>
    </main>
  );
}
