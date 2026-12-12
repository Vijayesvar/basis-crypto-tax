import { WorkspaceProvider } from "@/components/app/WorkspaceContext";
import { Shell } from "@/components/app/Shell";

export const metadata = { title: "Workspace | Basis", robots: { index: false } };

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <WorkspaceProvider id={id}>
      <Shell id={id}>{children}</Shell>
    </WorkspaceProvider>
  );
}
