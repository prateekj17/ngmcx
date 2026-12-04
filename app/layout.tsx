import "./globals.css";
import TerminalLayout from "@/components/TerminalLayout";
import {ResearchContractProvider} from "@/components/ResearchContract";
export const metadata={title:"MCX Natural Gas | Decision Engine",description:"Research-led MCX Natural Gas futures decision-support dashboard."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><ResearchContractProvider><TerminalLayout>{children}</TerminalLayout></ResearchContractProvider></body></html>}