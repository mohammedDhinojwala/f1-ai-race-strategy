
// import "./globals.css";
// import SoftwareHeader from "./component/software_header";

// export const metadata = {
//   title: "F1 AI Race Strategist",
//   description: "AI-Powered F1 Strategy Engine",
// };

// export default function RootLayout({ children }) {
//   return (
//     <html lang="en">
//       <body className="min-h-screen bg-[#0a0a0a] text-white font-sans">
//   <SoftwareHeader />
//   {children}
// </body>
//     </html>
//   );
// }



import "./globals.css";
import SoftwareHeader from "./component/software_header";
import { DashboardProvider } from "./component/dashboard_context";

export const metadata = {
  title: "F1 AI Race Strategist",
  description: "AI-Powered F1 Strategy Engine",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0a0a0a] text-white font-sans">
        <DashboardProvider>
          <SoftwareHeader />
          {children}
        </DashboardProvider>
      </body>
    </html>
  );
}
