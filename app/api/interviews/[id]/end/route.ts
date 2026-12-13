import { api } from "@/lib/http";
import { endInterview } from "@/lib/interviews";

export const POST = api((_req, user, { id }) => endInterview(user, id));
