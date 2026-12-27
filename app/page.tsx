import { Closing } from "@/components/closing";
import { Experience } from "@/components/experience";

const CODE = "https://github.com/MMHFS-Hub/3d-watch-configurator";
const FIVERR = "https://www.fiverr.com/hammadwebexpert";

export default function Page() {
  return (
    <Experience>
      <Closing
        title="Want this for your product?"
        text="Lamha is an invented brand. The watch and this page are a demo by Muhammad Hammad, full stack developer."
      >
        <a href={FIVERR} className="button button-main">
          Message me on Fiverr
        </a>
        <a href={CODE} className="text-link py-1">
          See the code
        </a>
      </Closing>
    </Experience>
  );
}
