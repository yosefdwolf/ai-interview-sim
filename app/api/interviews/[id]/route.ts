import { api } from "@/lib/http";
import { interviewState, removeFromHistory } from "@/lib/interviews";

export const GET = api((_req, user, { id }) => interviewState(user, id));
export const DELETE = api((_req, user, { id }) => removeFromHistory(user, id));
