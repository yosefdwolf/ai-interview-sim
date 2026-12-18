import { api } from "@/lib/http";
import { interviewDetail, makeReport } from "@/lib/interviews";


export const POST = api((req, user, { id }) => makeReport(user, id, new URL(req.url).searchParams.get("again") === "1"));
export const GET = api(async (_req, user, { id }) => ({ status: (await interviewDetail(user, id)).reportStatus }));
