import Image from "next/image";

/** Mirrors the favorfromhim.org header: grey cross logo (66px) + Playfair wordmark in brand teal. */
export function BrandHeader({ subtitle, compact = false, right }: { subtitle?: string; compact?: boolean; right?: React.ReactNode }) {
  return (
    <header className="border-b border-grey-soft bg-white">
      <div className={`mx-auto flex max-w-6xl items-center gap-3 px-4 sm:px-8 ${compact ? "py-2" : "py-3"}`}>
        <a href="https://www.favorfromhim.org" className="flex items-center gap-3" aria-label="Favor From Him Inc home">
          <Image src="/logo.png" alt="" width={compact ? 44 : 56} height={compact ? 44 : 56} priority />
          <span className="flex flex-col leading-tight">
            {/* Wordmark uses the exact site teal; logotypes are exempt from text-contrast rules. */}
            <span className="font-display text-[22px] font-normal tracking-[0.5px] text-brand-teal sm:text-[25px]">Favor From Him Inc</span>
            {subtitle && <span className="text-[13px] font-normal text-grey-text">{subtitle}</span>}
          </span>
        </a>
        <div className="ml-auto">{right}</div>
      </div>
    </header>
  );
}
