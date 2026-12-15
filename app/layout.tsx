import "./admin.css";
import "./globals.css";
import "./marketplace.css";
import "./account.css";
import "./dark-theme.css";
import "./passport-type.css";
import "./tester.css";
export const metadata = {
  title: "ByteBridge — комплектующие для ПК",
  description:
    "Маркетплейс б/у комплектующих с цифровыми паспортами и конфигуратором ПК.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
