import Link from "next/link";
import {NO_TRADE} from "@/lib/research-decision";
export default function Scanner(){
 return <main className="ft-module"><h1>Opportunity Scanner</h1><section className="ft-panel">
 <h2 role="status">{NO_TRADE}</h2><p>Signal scanning is pending independent qualification and execution evidence.</p>
 <Link className="ft-inline-link" href="/directional-research">Review LONG and SHORT research evidence</Link>
 </section></main>;
}
