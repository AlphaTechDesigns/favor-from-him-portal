import { BrandHeader } from "@/components/BrandHeader";
import { FormWizard } from "@/components/form/FormWizard";

export const metadata = { title: "Housing Assistance Application" };
export const dynamic = "force-dynamic"; // reads FORM_TEST_MODE at request time

/** FORM_TEST_MODE=true shows a banner on every screen: the link is for internal testing only. */
function TestBanner() {
  return (
    <div role="note" className="bg-[#7A271A] px-4 py-2 text-center text-[14px] font-normal text-white">
      TEST VERSION — for Favor From Him staff only. Please don&rsquo;t enter real personal information. Submissions may be deleted.
    </div>
  );
}

// /apply           → full page on the subdomain (apply.favorfromhim.org)
// /apply?embed=1   → compact chrome for the Wix iframe; reports its height to the parent page
export default function ApplyPage({ searchParams }: { searchParams: { embed?: string } }) {
  const embedded = searchParams.embed === "1";
  const testMode = process.env.FORM_TEST_MODE === "true";
  return (
    <div className={embedded ? "bg-white" : "min-h-screen bg-white"}>
      {testMode && <TestBanner />}
      {!embedded && <BrandHeader />}
      <main>
        <FormWizard embedded={embedded} />
      </main>
      {!embedded && (
        <footer className="bg-navy text-ondark">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-[14px] sm:flex-row sm:justify-between sm:px-8">
            <p>
              © 2026 Favor From Him Inc. · 501(c)(3) nonprofit ·{" "}
              <a className="text-ondark underline hover:text-white" href="tel:+13363558169">
                336-355-8169
              </a>{" "}
              ·{" "}
              <a className="text-ondark underline hover:text-white" href="mailto:djparnell@favorfromhim.org">
                djparnell@favorfromhim.org
              </a>
            </p>
            <p className="text-ondark-2">Mon, Tue, Thu 9 AM–4 PM · Wed &amp; Fri 9 AM–12 PM</p>
          </div>
        </footer>
      )}
    </div>
  );
}
