import type { Metadata } from "next";
import { ClientQuestions } from "@/components/client/ClientQuestions";

export const metadata: Metadata = { title: "Questions from your accountant | Basis", robots: { index: false } };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClientQuestions id={id} />;
}
