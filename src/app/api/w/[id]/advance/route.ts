import { json, withWorkspace } from "@/lib/api";
import { advance } from "@/lib/pipeline/advance";

export const maxDuration = 30;

export const POST = withWorkspace(async ({ ws }) => json(await advance(ws.id)));
