import { Dashboard } from "@/components/portal/Dashboard";

export const metadata = { title: "Dashboard" };

export default function PortalHome({ searchParams }: { searchParams: { app?: string } }) {
  return <Dashboard initialAppId={searchParams.app} />;
}
