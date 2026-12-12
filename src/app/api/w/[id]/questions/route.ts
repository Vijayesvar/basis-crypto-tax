import { json, withWorkspace } from "@/lib/api";
import { listQuestions } from "@/lib/services/workspace";

export const GET = withWorkspace(async ({ db, ws }) => json({ questions: await listQuestions(db, ws) }));
