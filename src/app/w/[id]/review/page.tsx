import { ReviewPage } from "@/components/app/ReviewPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewPage id={(await params).id} />;
}
