import { QuestionsPage } from "@/components/app/QuestionsPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <QuestionsPage id={(await params).id} />;
}
