import type { Metadata } from "next";
import { Closing } from "@/components/closing";
import { Experience } from "@/components/experience";

/** The same page without links to other sites, for portfolios that don't allow them. */
export const metadata: Metadata = { robots: { index: false } };

export default function Showcase() {
  return (
    <Experience>
      <Closing
        title="Imagine your product like this"
        text="A shoe, a lamp or a machine can come apart and change its colours in the same way. Lamha is an invented brand, and this page is an original project."
      >
        <a href="#design" className="button button-main">
          Back to the designer
        </a>
        <a href="#start" className="text-link py-1">
          Start again
        </a>
      </Closing>
    </Experience>
  );
}
