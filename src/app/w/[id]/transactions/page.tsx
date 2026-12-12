import { TransactionsPage } from "@/components/app/TransactionsPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TransactionsPage id={(await params).id} />;
}
