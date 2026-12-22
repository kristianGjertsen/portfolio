import { useContext, type ReactNode } from "react";
import { PageTransitionContext } from "../page-transitions/context";
import Header from "../pageSections/Header";
import Footer from "../pageSections/Footer";

type LayoutProps = {
  children: ReactNode;
  className?: string;
  mainClassName?: string;
  hideHeader?: boolean;
  hideFooter?: boolean;
};

function Layout({
  children,
  className = "",
  mainClassName = "",
  hideHeader = false,
  hideFooter = false,
}: LayoutProps) {
  const shared = useContext(PageTransitionContext);
  return (
    <div className={`page-layout ${className}`}>
      {!hideHeader && !shared && <Header />}

      <main className={`flex-1 ${mainClassName}`}>
        {children}
      </main>

      {!hideFooter && <Footer />}
    </div>
  );
}

export default Layout;
