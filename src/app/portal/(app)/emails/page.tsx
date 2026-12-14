import { EmailStudio } from "@/components/email/EmailStudio";
import { currentOwner } from "@/lib/session";

export const metadata = { title: "Email automation" };

export default async function EmailsPage() {
  const owner = await currentOwner();
  return <EmailStudio canEdit={owner?.role === "owner"} ownerEmail={owner?.email ?? ""} />;
}
