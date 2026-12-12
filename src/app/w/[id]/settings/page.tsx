import { SettingsPage } from "@/components/app/SettingsPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SettingsPage id={(await params).id} />;
}
