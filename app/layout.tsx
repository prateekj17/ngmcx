import "./globals.css";
import TerminalLayout from "@/components/TerminalLayout";
export const metadata={title:"MCX Natural Gas | Decision Engine",description:"Research-led MCX Natural Gas futures decision-support dashboard."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><TerminalLayout>{children}</TerminalLayout></body></html>}