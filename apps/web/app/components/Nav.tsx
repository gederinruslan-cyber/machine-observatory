import Link from "next/link";

// Shared masthead. "The log" is a placeholder (the feed capability isn't built);
// it renders as a disabled "soon" chip rather than a broken link.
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
        <span className="nav-soon" title="Coming soon">
          The Log <i>soon</i>
        </span>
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
