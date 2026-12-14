import Link from "next/link";
import type { User } from "@/lib/auth";
import { Brand } from "./Brand";
import { Nav } from "./Nav";

export function Shell({ user, children }: { user: User | null; children: React.ReactNode }) {
  const links: [string, string][] = user?.noticeAccepted
    ? [["/setup", "New interview"], ["/history", "History"], ...(user.isStaff ? [["/team", "Team view"] as [string, string]] : []), ["/guide", "Guide"]]
    : [["/example", "Sample report"], ["/guide", "Guide"]];
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Link className="brand" href="/">
            <Brand />
          </Link>
          <nav aria-label="Main">
            <Nav links={links} />
            {user ? (
              <form action="/auth/signout" method="post">
                <button className="linkbtn" title={`Signed in as ${user.email}`}>
                  Sign out
                </button>
              </form>
            ) : (
              <Link href="/signin">Sign in</Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <div className="wrap row between">
          <span>For practice. It doesn&rsquo;t replace a real interviewer.</span>
          <span className="row">
            <Link href="/example">Sample report</Link>
            <Link href="/guide">Guide</Link>
            <Link href="/privacy">Privacy</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
