import { api } from "@/lib/http";
import { abandon } from "@/lib/interviews";

export const POST = api((_req, user, { id }) => abandon(user, id));
