import { api } from "@/lib/http";
import { interviewDetail, makeReport } from "@/lib/interviews";

export const maxDuration = 150;

export const POST = api((_req, user, { id }) => makeReport(user, id));
export const GET = api(async (_req, user, { id }) => ({ status: (await interviewDetail(user, id)).reportStatus }));
