import Image from "next/image";

/**
 * Mirrors the Favor From Him Wix Headless site header: navy bar, cross emblem,
 * Cinzel "Favor From Him" wordmark in teal, italic "Grace Through Sacrifice" tagline.
 */
export function BrandHeader({ subtitle, compact = false, right }: { subtitle?: string; compact?: boolean; right?: React.ReactNode }) {
  const site = process.env.SITE_URL || "https://www.favorfromhim.org";
  return (
    <header className="sticky top-0 z-40 border-b border-navy-3 bg-navy">
      <div className={`mx-auto flex max-w-6xl items-center gap-3 px-4 sm:px-8 ${compact ? "py-2.5" : "py-3.5"}`}>
        <a href={site} className="flex items-center gap-3 text-white no-underline" aria-label="Favor From Him home">
          <Image src="/emblem.webp" alt="" width={32} height={54} className={compact ? "h-[44px] w-auto" : "h-[54px] w-auto"} priority />
          <span className="flex flex-col leading-[1.1]">
            <span className="font-brand text-[20px] font-bold tracking-[0.03em] text-brand-teal sm:text-[22px]">Favor From Him</span>
            <span className="mt-[3px] font-serif text-[13px] italic text-[#C3C2C2]">{subtitle ?? "Grace Through Sacrifice"}</span>
          </span>
        </a>
        <div className="ml-auto">
          {right ?? (
            <a href={site} className="text-[15px] font-semibold text-ondark hover:text-white">
              <span aria-hidden>←</span> Back to website
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
