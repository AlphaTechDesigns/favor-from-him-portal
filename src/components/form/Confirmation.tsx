"use client";

export type SubmitResult =
  | { kind: "ok"; trackingNumber: string; firstName: string; email: string; missingDocuments: string[] }
  | { kind: "duplicate"; message: string };

export function Confirmation({ result }: { result: SubmitResult }) {
  if (result.kind === "duplicate") {
    return (
      <div className="mx-auto max-w-2xl animate-step-in px-4 py-16 text-center sm:px-8">
        <h1 className="h-display text-[40px] leading-tight">
          We already have <span className="text-brand-strong">you</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[18px]">{result.message}</p>
        <p className="mt-6 text-[15px] text-grey-text">
          If something has changed, such as your address, income or housing, reply to any email from us or call 336-355-8169 during office hours.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl animate-step-in px-4 py-14 sm:px-8">
      <div className="text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-tint">
          <svg viewBox="0 0 48 48" className="h-11 w-11" aria-hidden>
            <circle cx="24" cy="24" r="22" fill="none" stroke="#02A3B8" strokeWidth="3" />
            <path d="M14 25l7 7 13-15" fill="none" stroke="#00788A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
              style={{ strokeDasharray: 40, strokeDashoffset: 40, animation: "draw 600ms 200ms ease forwards" }} />
          </svg>
          <style>{`@keyframes draw{to{stroke-dashoffset:0}}`}</style>
        </div>
        <h1 className="h-display mt-6 text-[40px] leading-tight sm:text-[48px]">
          Thank you, <span className="text-brand-strong">{result.firstName}</span>
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[18px]">
          Your application has been received. We&rsquo;re grateful you trusted us with your story.
        </p>
      </div>

      <div className="mt-8 rounded-card bg-cream p-6 text-center">
        <p className="text-[14px] uppercase tracking-[0.12em] text-grey-text">Your tracking number</p>
        <p className="mt-1 font-display font-bold text-[34px] tracking-wide">{result.trackingNumber}</p>
        <p className="mt-2 text-[15px] text-grey-text">
          A confirmation was sent to <strong className="font-normal text-ink">{result.email}</strong>. Please keep this number for your records.
        </p>
      </div>

      {result.missingDocuments.length > 0 && (
        <div className="mt-6 rounded-2xl border border-[#D3DCDF] bg-white p-5">
          <p className="font-display font-bold text-[20px]">Documents still needed</p>
          <p className="mt-1 text-[15px]">You can still be reviewed. We&rsquo;ll email you a secure link to send these:</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px]">
            {result.missingDocuments.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        <h2 className="h-display text-[26px]">
          What happens <span className="text-brand-strong">next</span>
        </h2>
        <ol className="mt-4 space-y-4">
          {[
            ["We review in order", "Applications are reviewed in the order received, alongside urgency, eligibility and available funding."],
            ["We may reach out", "If we need more information, we'll email you a secure upload link. Calling won't speed up review."],
            ["Help goes straight to the provider", "Approved payments are made directly to verified landlords or utility providers."],
          ].map(([h, t], i) => (
            <li key={h} className="flex gap-4">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-brand-strong text-[14px] text-white">{i + 1}</span>
              <div>
                <p className="font-normal">{h}</p>
                <p className="text-[15px] text-grey-text">{t}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <figure className="mt-12 border-t border-grey-soft pt-8 text-center">
        <blockquote className="font-display font-bold text-[22px] italic leading-snug">
          &ldquo;The LORD bless thee, and keep thee: the LORD make his face shine upon thee, and be gracious unto thee.&rdquo;
        </blockquote>
        <figcaption className="mt-2 text-[14px] text-grey-text">Numbers 6:24–25 (KJV)</figcaption>
      </figure>

      <p className="mt-10 text-center text-[14px] text-grey-text">
        Applying does not guarantee placement or payment. We are not an emergency service. In an emergency call 911; for housing crisis help any time, dial 211.
      </p>
      <div className="mt-6 text-center">
        <a href="https://www.favorfromhim.org" target="_top" className="btn-ghost">
          Return to favorfromhim.org
        </a>
      </div>
    </div>
  );
}
