import { json, withClient } from "@/lib/api";
import { clientView } from "@/lib/services/workspace";

export const GET = withClient(async ({ db, ws }) => json(await clientView(db, ws)));
