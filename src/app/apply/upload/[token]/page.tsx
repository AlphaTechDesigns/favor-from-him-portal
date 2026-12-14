import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { BrandHeader } from "@/components/BrandHeader";
import { fieldById } from "@/lib/form/logic";
import { InfoUpload } from "@/components/form/InfoUpload";
import type { Field } from "@/lib/form/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Upload documents" };

export default async function UploadPage({ params }: { params: { token: string } }) {
  const t = await db.uploadToken.findUnique({
    where: { tokenHash: sha256(params.token) },
    include: { application: { select: { trackingNumber: true, legalFirstName: true, answers: true, safetyMode: true } } },
  });
  const valid = t && t.expiresAt > new Date();
  const docs = (t?.requestedDocs ?? []).map((id) => fieldById.get(id)).filter(Boolean) as Field[];
  const otherDoc = fieldById.get("doc_other")!;
  const firstName = t ? String((t.application.answers as Record<string, unknown>).preferred_name || t.application.legalFirstName) : "";

  return (
    <div className="min-h-screen bg-white">
      {!t?.application.safetyMode && <BrandHeader subtitle="Secure document upload" />}
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-8">
        {!valid ? (
          <div className="animate-step-in text-center">
            <h1 className="h-display text-[38px]">This link has expired</h1>
            <p className="mt-3 text-[17px]">
              For your security, upload links work for 14 days. Please reply to the email you received, or call 336-355-8169, and we&rsquo;ll send a new one.
            </p>
          </div>
        ) : (
          <InfoUpload
            token={params.token}
            firstName={firstName}
            trackingNumber={t!.application.trackingNumber}
            fields={docs.length ? docs : [otherDoc]}
            expires={t!.expiresAt.toISOString()}
          />
        )}
      </main>
    </div>
  );
}
