import Link from "next/link";
import { Shell } from "@/components/Shell";
import { currentUser } from "@/lib/auth";

export default async function NotFound() {
  const user = await currentUser().catch(() => null);
  return (
    <Shell user={user}>
      <div className="wrap narrow stack">
        <h1>We couldn&rsquo;t find that page</h1>
        <p className="soft">The address may be wrong, or it may be an interview that isn&rsquo;t yours or was deleted.</p>
        <Link className="btn" href={user ? "/history" : "/"}>{user ? "Go to your History" : "Go to the home page"}</Link>
      </div>
    </Shell>
  );
}
