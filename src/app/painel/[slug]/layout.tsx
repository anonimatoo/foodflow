import { notFound } from "next/navigation";
import { mayEditMenu } from "@/lib/access";
import { mayUseKitchen } from "@/lib/kitchen";
import { WorkspaceNav } from "./workspace-nav";
import { workspaceAccess } from "./workspace-access";

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await workspaceAccess(slug);
  if (!access) notFound();
  return <div className="workbench">
    <WorkspaceNav slug={slug} name={access.tenant.tradeName} catalog={mayEditMenu(access.role)}
      kitchen={mayUseKitchen(access.role)} owner={access.role === "owner"} />
    <div className="workbench-content" id="workspace-content">{children}</div>
  </div>;
}
