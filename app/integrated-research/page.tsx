import {parents} from "@/lib/scientific-readiness";
import IntegratedResearchTerminal from "@/components/IntegratedResearchTerminal";
import lifecycle from "@/docs/evidence/qr-sprint-001/expected.json";

export default function Page(){
  return <IntegratedResearchTerminal parents={parents} lifecycle={lifecycle}/>;
}
