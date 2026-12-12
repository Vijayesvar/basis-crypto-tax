import { json, withWorkspace } from "@/lib/api";
import { reviewData } from "@/lib/services/workspace";

export const GET = withWorkspace(async ({ db, ws }) => json(await reviewData(db, ws)));
