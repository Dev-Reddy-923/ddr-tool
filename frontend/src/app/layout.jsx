import "@/index.css";
import "@/App.css";
import Script from "next/script";

export const metadata = {
  title: "Emergent | Fullstack App",
  description: "A product of emergent.sh",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#000000" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <noscript>You need to enable JavaScript to run this app.</noscript>
        {children}

        {/* Emergent integration script (was in CRA public/index.html). */}
        <Script
          src="https://assets.emergent.sh/scripts/emergent-main.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}

