import type { ReactNode } from "react";
import Footer from "../pageSections/Footer";

type LayoutProps = {
  children: ReactNode;
  className?: string;
  mainClassName?: string;
  hideFooter?: boolean;
};

function Layout({
  children,
  className = "",
  mainClassName = "",
  hideFooter = false,
}: LayoutProps) {
  return (
    <div className={`page-layout ${className}`}>
      <main className={`flex-1 ${mainClassName}`}>
        {children}
      </main>

      {!hideFooter && <Footer />}
    </div>
  );
}

export default Layout;
