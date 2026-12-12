import { body, json, withClient } from "@/lib/api";
import { AnswerSchema, answerQuestion } from "@/lib/services/workspace";

export const POST = withClient(async ({ req, db, ws, params }) => {
  const b = await body(req, AnswerSchema);
  return json(await answerQuestion(db, ws, params.qid!, b, "client_link"));
});
