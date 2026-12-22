import { useContext, useEffect } from "react";
import { PageTransitionContext } from "../../components/page-transitions/context";
import { useTranslation } from "react-i18next";

import Layout from "../../components/elements/Layout";

type FrontPageProps = {
    startIntro?: boolean;
};

function FrontPage({ startIntro = true }: FrontPageProps) {
    const { t } = useTranslation("home");
    const shared = useContext(PageTransitionContext);
    useEffect(() => { if (shared && startIntro) shared.startIntro(); }, [shared, startIntro]);
    const hero = (
        <div className="flex w-full flex-col items-center">
            <h1 className="text-6xl sm:text-6xl lg:text-[100px]">{t("title")}</h1>
            <p className="mt-4 max-w-xl text-xl text-ink/80">{t("description")}</p>
        </div>
    );

    return (
        <Layout
            className="hero-layout relative flex h-[100dvh] flex-col overflow-hidden bg-header text-ink"
            mainClassName="relative min-h-0"
            hideFooter
        >
            <div className="h-full">
                <div className="shared-hero"><div className="ga-title">{hero}</div></div>
            </div>
        </Layout>
    );
}

export default FrontPage;
