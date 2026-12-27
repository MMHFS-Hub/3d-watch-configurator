import { Closing } from "@/components/closing";
import { Experience } from "@/components/experience";

const CODE = "https://github.com/MMHFS-Hub/3d-watch-configurator";
const PROJECTS = "https://github.com/MMHFS-Hub";

export default function Page() {
  return (
    <Experience>
      <Closing
        title="Want this for your product?"
        text="Lamha is an invented brand. The watch and this page were made by Muhammad Hammad, full stack developer."
      >
        <a href={CODE} className="button button-main">
          See the code
        </a>
        <a href={PROJECTS} className="text-link py-1">
          More projects
        </a>
      </Closing>
    </Experience>
  );
}
