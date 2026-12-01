import {readFileSync} from "node:fs";
import {join} from "node:path";
import ResearchEvidence from "@/components/ResearchEvidence";
import {NO_TRADE} from "@/lib/research-decision";

export const metadata={title:"Directional futures research | FALCON NG"};

const directions=[
  {name:"Bullish opportunities",status:"LONG qualification pending",
    evidence:"The five-session long-only momentum replay lost money in examined 2026."},
  {name:"Bearish opportunities",status:"SHORT qualification pending",
    evidence:"Resistance rejection is an exploratory hypothesis. The examined sample does not support qualification."},
];

export default function DirectionalResearch(){
  return <main className="ft-module space-y-6">

    <header className="space-y-2">
      <h1 className="text-3xl font-semibold">Directional futures research</h1>
      <p>MCX Natural Gas and Natural Gas Mini</p>
    </header>
    <div className="grid gap-4 sm:grid-cols-2">
      {directions.map(direction=><section key={direction.name} className="space-y-2 rounded-lg border p-4">
        <h2 className="text-xl font-semibold">{direction.name}</h2>
        <p className="font-semibold">{direction.status}</p>
        <p>{direction.evidence}</p>
      </section>)}
    </div>
    <section className="space-y-2 rounded-lg border p-4">
      <h2 className="text-xl font-semibold" role="status">{NO_TRADE}</h2>
      <p>Independent forward evidence, dated margins and executable fill records are required for either side.</p>
      <p>Historical research compares long-only, short-only and combined runs with always-long, always-short and cash.</p>
    </section>
  <ResearchEvidence csv={readFileSync(join(process.cwd(),"docs/BIDIRECTIONAL_SUMMARY.csv"),"utf8")}/>
  </main>;
}
