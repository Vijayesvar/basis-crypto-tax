import { APP_NAME } from "@/config/app";
import { LegalPage } from "@/components/marketing/LegalPage";

export const metadata = { title: `Terms | ${APP_NAME}` };

export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <h2>Software output, not tax advice</h2>
      <p>{APP_NAME} is software that organizes data you provide. It does not give tax, legal or investment advice. You are responsible for reviewing and approving the results and for what you file. If you are unsure about a treatment, ask a tax professional.</p>
      <h2>Read-only</h2>
      <p>{APP_NAME} reads public addresses and files you upload. It never holds funds, never signs transactions and never asks for private keys.</p>
      <h2>Your data</h2>
      <p>You keep ownership of your data. You can delete your workspace at any time. See the privacy policy.</p>
      <h2>Accuracy</h2>
      <p>Blockchain data, prices and classifications can be incomplete or wrong. Every decision is shown with its reasoning so you can check and change it.</p>
      <h2>Limitation of liability</h2>
      <p>To the extent the law allows, our total liability is limited to the fees you paid us in the 3 months before the claim.</p>
      <h2>Changes</h2>
      <p>Placeholder: describe how terms changes are announced.</p>
    </LegalPage>
  );
}
