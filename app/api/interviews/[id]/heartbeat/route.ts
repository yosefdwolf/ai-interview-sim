import { api } from "@/lib/http";
import { heartbeat } from "@/lib/interviews";

export const POST = api((_req, user, { id }) => heartbeat(user, id));
