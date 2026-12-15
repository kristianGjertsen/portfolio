import { useTranslation } from "react-i18next";
import PageButton from "../../components/elements/PageButton";

export default function GlassStory() {
    const { t } = useTranslation(["home", "about"]);
    return (
        <>
            <section data-ga-chapter className="ga-chapter ga-about" aria-labelledby="ga-about-heading">
                <div className="ga-story-copy">
                    <p className="ga-eyebrow">02 / {t("story.about")}</p>
                    <h2 id="ga-about-heading" className="font-display text-4xl sm:text-5xl">{t("story.about")}</h2>
                    <p className="mt-4 text-ink/75">{t("lead", { ns: "about" })}</p>
                    <div className="ga-detail-panel mt-6 grid gap-5">
                        {[0, 1, 2].map(index => (
                            <div key={index}>
                                <h3 className="font-display text-xl">{t(`sections.${index}.title`, { ns: "about" })}</h3>
                                <p className="mt-1 text-sm leading-relaxed text-ink/75">{t(`sections.${index}.text`, { ns: "about" })}</p>
                            </div>
                        ))}
                    </div>
                    <div className="mt-7"><PageButton to="/about" variant="white" label={t("cta_about")} /></div>
                </div>
            </section>
            <section data-ga-chapter className="ga-chapter ga-playground" aria-labelledby="ga-playground-heading">
                <div className="ga-story-panel">
                    <p className="ga-eyebrow">03 / Playground</p>
                    <h2 id="ga-playground-heading" className="font-display text-4xl sm:text-5xl">{t("story.playground")}</h2>
                    <p className="mt-4 leading-relaxed text-ink/75">{t("story.experiment")}</p>
                    <div className="mt-6 flex flex-wrap gap-2">
                        {["WebGL 2", "GLSL", "React", "TypeScript"].map(tech => <span key={tech} className="rounded-full border border-white/90 bg-white/60 px-3 py-1 text-xs">{tech}</span>)}
                    </div>
                    <p className="mt-6 text-sm text-ink/70">{t("story.interact")}</p>
                </div>
            </section>
            <section data-ga-chapter className="ga-chapter ga-contact" aria-labelledby="ga-contact-heading">
                <div className="ga-story-copy">
                    <p className="ga-eyebrow">04 / {t("cta_contact")}</p>
                    <h2 id="ga-contact-heading" className="font-display text-4xl sm:text-5xl">{t("story.contact")}</h2>
                    <p className="mt-4 text-ink/75">{t("story.contactText")}</p>
                    <div className="mt-7"><PageButton to="/contact" variant="white" label={t("cta_contact")} /></div>
                </div>
            </section>
        </>
    );
}
