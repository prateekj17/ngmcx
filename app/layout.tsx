import {connection} from "next/server";
import {isSyntheticPreview} from "@/lib/research-preview";
import "./globals.css";
import TerminalLayout from "@/components/TerminalLayout";
import {ResearchContractProvider} from "@/components/ResearchContract";
export const metadata={title:"MCX Natural Gas | Decision Engine",description:"Research-led MCX Natural Gas futures decision-support dashboard."};
export default async function RootLayout({children}:{children:React.ReactNode}){await connection();return <html lang="en"><body><ResearchContractProvider><TerminalLayout isolated={isSyntheticPreview()}>{children}</TerminalLayout></ResearchContractProvider></body></html>}