export const FLOW = "signin_flow";

/** The public address of this site. Behind a proxy the request URL can be internal, so prefer APP_URL. */
export function origin(req: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host")!;
  return `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
}
