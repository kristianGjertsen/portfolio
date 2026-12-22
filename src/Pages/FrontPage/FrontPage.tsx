import { useTranslation } from "react-i18next";

import Layout from "../../components/elements/Layout";
import { GlassArc, type GlassArcConfig } from "../../components/glass-arc";
import glassArcConfig from "./glassArcConfig.json";

import bg_noIcon from "../../assets/back3_overlay_fill.png";
import lineOnly from "../../assets/back3LineOnly.png";

type FrontPageProps = {
    startIntro?: boolean;
};

const GLASS_ARC_CONFIG: Partial<GlassArcConfig> = glassArcConfig;

const fallbackLayerStyle = {
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat",
} as const;

function FrontPage({ startIntro = true }: FrontPageProps) {
    const { t } = useTranslation("home");

    return (
        <Layout
            className="relative flex h-[100dvh] flex-col overflow-hidden [&>header]:shrink-0 bg-header text-ink"
            mainClassName="relative min-h-0"
            hideFooter
        >
            <div className="h-full">
                <GlassArc
                    config={GLASS_ARC_CONFIG}
                    startIntro={startIntro}
                    fallback={
                        <>
                            <div
                                className="absolute inset-0"
                                style={{ ...fallbackLayerStyle, backgroundImage: `url(${bg_noIcon})` }}
                            />
                            <div
                                className="absolute inset-0"
                                style={{ ...fallbackLayerStyle, backgroundImage: `url(${lineOnly})` }}
                            />
                        </>
                    }
                    heroContent={
                        <div className="flex w-full flex-col items-center">
                            <h1 className="text-6xl sm:text-6xl lg:text-[100px]" >
                                {t("title")}
                            </h1>

                            <p className="mt-4 max-w-xl text-xl text-ink/80">
                                {t("description")}
                            </p>

                        </div>
                    }
                />
            </div>
        </Layout>
    );
}

export default FrontPage;
