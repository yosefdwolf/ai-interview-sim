import { api } from "@/lib/http";
import { resume } from "@/lib/interviews";

export const POST = api((_req, user, { id }) => resume(user, id));
