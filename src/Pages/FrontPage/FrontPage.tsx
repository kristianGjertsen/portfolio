import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import PageButton from "../../components/elements/PageButton";
import Layout from "../../components/elements/Layout";
import { GlassArc, type GlassArcConfig } from "../../components/glass-arc";
import FeaturedProjects from "./FeaturedProjects";
import GlassStory from "./GlassStory";
import glassArcConfig from "./glassArcConfig.json";

import bg_noIcon from "../../assets/back3_overlay_fill.png";
import lineOnly from "../../assets/back3LineOnly.png";

type FrontPageProps = {
    /** Glassbåndet tegnes først når introen er ferdig og overlayet har fadet ut. */
    startIntro?: boolean;
};

// Modulkonstant: stabil referanse, så debugjusteringer ikke overskrives ved re-render.
// Juster i debugpanelet (kun i dev) og lim inn eksportert JSON i glassArcConfig.json.
const GLASS_ARC_CONFIG: Partial<GlassArcConfig> = glassArcConfig;

// Det gamle bakgrunnsbildet brukes som statisk fallback uten WebGL 2.
const fallbackLayerStyle = {
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat",
} as const;

function FrontPage({ startIntro = true }: FrontPageProps) {
    const { t } = useTranslation("home");
    const heroRef = useRef<HTMLDivElement>(null);

    // Heroen sticker under den sticky headeren. Høyden varierer med skjermbredde,
    // så den måles og sendes til glass-arc som CSS-variabel.
    useEffect(() => {
        const wrapper = heroRef.current;
        const header = document.querySelector<HTMLElement>("[data-site-header]");
        if (!wrapper || !header) return;

        const update = () => {
            wrapper.style.setProperty("--ga-offset-top", `${header.offsetHeight}px`);
        };
        update();

        const observer = new ResizeObserver(update);
        observer.observe(header);
        return () => observer.disconnect();
    }, []);

    const tagline = t("tagline");

    return (
        <Layout
            className="relative flex min-h-[100dvh] flex-col bg-[#d1e0ec] text-ink"
            mainClassName="relative"
        >
            <div ref={heroRef}>
                <GlassArc
                    config={GLASS_ARC_CONFIG}
                    debug={import.meta.env.DEV}
                    startIntro={startIntro}
                    sectionId="selected-projects"
                    scrollLabel={`${t("scroll_cue")} ↓`}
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
                        <div className="flex w-full max-w-2xl flex-col items-center">
                            {tagline ? (
                                <p className="mb-6 text-xs uppercase tracking-[0.4em] text-ink/60">
                                    {tagline}
                                </p>
                            ) : null}

                            <h1 className="text-5xl tracking-[-0.02em] sm:text-6xl lg:text-7xl">
                                {t("title")}
                            </h1>

                            <p className="mt-4 max-w-xl text-lg text-ink/80">
                                {t("description")}
                            </p>

                            <div className="mt-8 grid w-full grid-cols-2 gap-3 min-[520px]:grid-cols-4 sm:gap-4">
                                <PageButton
                                    to="/projects"
                                    variant="white"
                                    label={t("cta_project")}
                                    className="!min-w-0 !px-3"
                                />
                                <PageButton
                                    to="/about"
                                    variant="white"
                                    label={t("cta_about")}
                                    className="!min-w-0 !px-3"
                                />
                                <PageButton
                                    to="/cv"
                                    variant="white"
                                    label="CV"
                                    className="!min-w-0 !px-3"
                                />
                                <PageButton
                                    to="/contact"
                                    variant="white"
                                    label={t("cta_contact")}
                                    className="!min-w-0 !px-3"
                                />
                            </div>
                        </div>
                    }
                >
                    <div data-ga-chapter className="ga-chapter ga-project-chapter"><FeaturedProjects /></div>
                    <GlassStory />
                </GlassArc>
            </div>
        </Layout>
    );
}

export default FrontPage;
