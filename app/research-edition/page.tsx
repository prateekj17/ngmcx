import { NO_TRADE } from "@/lib/research-decision";

export const metadata = {title:"FALCON NG V1 Research Edition"};

export default function ResearchEdition(){
  return <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
    <nav className="flex flex-wrap gap-5" aria-label="Research edition">
      <a href="/intelligence">Market intelligence</a>
      <a href="/market-events">Market events</a>
      <a href="/vault">Data health</a>
    </nav>
    <header className="space-y-2">
      <p>V1 release candidate</p>
      <h1 className="text-3xl font-semibold">FALCON NG Research Edition</h1>
      <p className="font-semibold" role="status">{NO_TRADE}</p>
    </header>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Market data and observations</h2>
      <p>Review contract coverage and publication dates before using a data point in research.</p>
      <ul className="list-disc space-y-2 pl-5">
        <li><a href="/intelligence">Contract archive, market overview and CFTC positioning</a></li>
        <li><a href="/weather-intelligence">Weather vintages and freshness</a></li>
        <li><a href="/storage-intelligence">Reported EIA inventory and calculated changes</a></li>
        <li><a href="/supply-demand">Published supply and demand</a></li>
      </ul>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Research and risk</h2>
      <p>Historical comparisons are exploratory. Prospective qualification is pending. The reconciled legacy research has 169 expiry-boundary exits and six dataset-end exceptions across strategy and horizon cases.</p>
      <div className="flex flex-wrap gap-5">
        <a href="/lab">Open strategy research</a>
        <a href="/directional-research">Open directional research</a>
      </div>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Release checks pending</h2>
      <p>Hosted scheduler receipts, database utilization, verified historical roll prices and dated margin coverage still require evidence.</p>
    </section>
  </main>;
}
