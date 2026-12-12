import { APP_NAME } from "@/config/app";
import { LegalPage } from "@/components/marketing/LegalPage";

export const metadata = { title: `Privacy | ${APP_NAME}` };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <h2>Data we collect</h2>
      <p>Public wallet addresses you add, CSV exports you upload, and the answers you give inside a workspace. If you join the waitlist, your email address and the optional description you pick. Workspaces contain no names or email addresses; waitlist emails are stored separately.</p>
      <h2>What we never collect</h2>
      <p>Private keys, seed phrases or exchange API keys. Input that looks like one is refused and never logged.</p>
      <h2>How we use it</h2>
      <p>Only to produce your reports. Transaction details may be sent to the data providers we use to read blockchains and prices, and to an AI model to classify transactions. Production logs hash wallet addresses.</p>
      <h2>No sale of data</h2>
      <p>We do not sell or rent your data.</p>
      <h2>Deletion</h2>
      <p>You can delete a workspace and everything in it at any time from its settings page. To remove your waitlist email, contact us and we will delete it on request.</p>
      <h2>Contact</h2>
      <p>Placeholder: add a contact address before launch.</p>
    </LegalPage>
  );
}
