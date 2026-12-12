import { body, json, withWorkspace } from "@/lib/api";
import { AnswerSchema, answerQuestion } from "@/lib/services/workspace";

export const POST = withWorkspace(async ({ req, db, ws, params }) => {
  const b = await body(req, AnswerSchema);
  return json(await answerQuestion(db, ws, params.qid!, b));
});
