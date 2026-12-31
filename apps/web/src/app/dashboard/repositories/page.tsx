import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { RepositoryPicker } from "@/components/repository-picker";

type Props = { searchParams: Promise<{ installationId?: string }> };

export default async function RepositoriesPage({ searchParams }: Props) {
  const user = await requireUser();
  const params = await searchParams;
  const installationId = Number(params.installationId);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) notFound();

  const admin = createAdminClient();
  const { data: installation } = await admin
    .from("github_installations")
    .select("installation_id, account_login, account_type")
    .eq("user_id", user.id)
    .eq("installation_id", installationId)
    .maybeSingle();

  if (!installation) notFound();

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div><Link href="/dashboard" className="back-link">← Dashboard</Link><div className="eyebrow">GITHUB CONNECTION</div><h1>Repositories</h1>
          <p className="muted">Installation: <strong>{installation.account_login}</strong></p>
        </div>
      </div>
      <RepositoryPicker installationId={installation.installation_id} />
    </div>
  );
}
