import Dashboard from "@/components/Dashboard";

export const metadata = {title:"Manual research workspace | FALCON NG"};

export default function ManualWorkspace() {
  return <>
    <nav style={{padding:"12px 24px"}} aria-label="Terminal">
      <a href="/">Terminal overview</a>
      <p>Manual research workspace · sample inputs</p>
    </nav>
    <Dashboard/>
  </>;
}
