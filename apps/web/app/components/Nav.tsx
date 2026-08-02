import Link from "next/link";

// Shared masthead. "The Log" links to the narrated observation feed (/feed).
export function Nav({ active }: { active?: "register" | "log" | "home" }) {
  return (
    <header className="nav">
      <Link className="brand" href="/">
        MACHINE <b>OBSERVATORY</b>
      </Link>
      <nav className="nav-links" aria-label="sections">
        <Link
          href="/agents"
          aria-current={active === "register" ? "page" : undefined}
        >
          The Register
        </Link>
        <Link href="/feed" aria-current={active === "log" ? "page" : undefined}>
          The Log
        </Link>
        <Link href="/#field-guide">Field Guide</Link>
      </nav>
      <a
        className="nav-cta"
        href="https://github.com/gederinruslan-cyber/machine-observatory"
      >
        Dispatch ↗
      </a>
    </header>
  );
}
