export const FLOW = "signin_flow";

/** The public address of this site. Behind a proxy the request URL can be internal, so prefer a set one. */
export function origin(req: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host")!;
  return `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
}
