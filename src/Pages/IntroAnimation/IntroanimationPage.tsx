import { useEffect, useState } from "react";
import type { ReactNode, TransitionEvent } from "react";
import { useTranslation } from "react-i18next";
import FrontPage from "../FrontPage/FrontPage";
import FrontPageError from "../FrontPage/FrontPageError";

type IntroPhase = "typing" | "submitted" | "loading" | "done";
type BackgroundView = "none" | "error" | "final";

type IntroAnimationProps = {
    version?: ReactNode;
};

const introStorageKey = "intro_seen";
const introShowDelayMs = 260;
const errorViewDurationMs = 2500;
const overlayFadeDurationMs = 500;

const hasSeenIntroAlready = () => {
    if (typeof window === "undefined") {
        return false;
    }
    return window.localStorage.getItem(introStorageKey) === "1";
};

function IntroanimationPage({ version }: IntroAnimationProps) {
    const { t } = useTranslation("home", { keyPrefix: "intro" });
    const loadingSteps = t("loading_steps", { returnObjects: true }) as string[];
    const loadingStepCount = loadingSteps.length;

    // Enkel state machine for introen.
    const [initialSeenIntro] = useState(() => hasSeenIntroAlready());
    const [hasSeenIntro, setHasSeenIntro] = useState(initialSeenIntro);
    const [cycle, setCycle] = useState<0 | 1>(initialSeenIntro ? 1 : 0);
    const [phase, setPhase] = useState<IntroPhase>(
        initialSeenIntro ? "done" : "typing"
    );
    const [typedText, setTypedText] = useState("");
    const [loadingIndex, setLoadingIndex] = useState(0);
    const [showOverlay, setShowOverlay] = useState(!initialSeenIntro);
    const [backgroundView, setBackgroundView] = useState<BackgroundView>(
        initialSeenIntro ? "final" : "none"
    );
    const [reduceMotion, setReduceMotion] = useState(false);
    // Må starte som false også ved refresh, slik at linjens skjulte
    // starttilstand rekker å bli tegnet før animasjonen aktiveres.
    const [finalAnimationReady, setFinalAnimationReady] = useState(false);
    // Velg tekst basert på hvilken runde vi er i.
    const activePromptText = cycle === 0 ? t("prompt_first") : t("prompt_second");

    // Skipp animasjonen hvis brukeren foretrekker redusert bevegelse.
    useEffect(() => {
        const media = window.matchMedia("(prefers-reduced-motion: reduce)");
        const handleChange = () => setReduceMotion(media.matches);
        handleChange();
        if (media.addEventListener) {
            media.addEventListener("change", handleChange);
            return () => media.removeEventListener("change", handleChange);
        }
        media.addListener(handleChange);
        return () => media.removeListener(handleChange);
    }, []);

    // Ved redusert bevegelse: gå direkte til sluttresultatet.
    useEffect(() => {
        if (!reduceMotion || phase === "done") {
            return;
        }
        const timer = window.setTimeout(() => {
            if (!hasSeenIntro) {
                window.localStorage.setItem(introStorageKey, "1");
                setHasSeenIntro(true);
            }
            setCycle(1);
            setPhase("done");
            setBackgroundView("final");
            setShowOverlay(false);
            setFinalAnimationReady(true);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [hasSeenIntro, phase, reduceMotion]);

    // Skriver ut prompten ett tegn av gangen.
    useEffect(() => {
        if (reduceMotion || phase !== "typing") {
            return;
        }
        if (typedText.length >= activePromptText.length) {
            return;
        }
        const timer = window.setTimeout(() => {
            setTypedText(activePromptText.slice(0, typedText.length + 1));
        }, 70);
        return () => window.clearTimeout(timer);
    }, [activePromptText, reduceMotion, phase, typedText]);

    // Går til "submitted" når skrivingen er ferdig.
    useEffect(() => {
        if (reduceMotion || phase !== "typing") {
            return;
        }
        if (typedText.length !== activePromptText.length) {
            return;
        }
        const timer = window.setTimeout(() => setPhase("submitted"), 400);
        return () => window.clearTimeout(timer);
    }, [activePromptText, reduceMotion, phase, typedText]);

    // Kort pause før "loading".
    useEffect(() => {
        if (reduceMotion || phase !== "submitted") {
            return;
        }
        const timer = window.setTimeout(() => setPhase("loading"), 1050);
        return () => window.clearTimeout(timer);
    }, [reduceMotion, phase]);

    // Simulerer loading med tekst og progress-bar.
    useEffect(() => {
        if (reduceMotion || phase !== "loading") {
            return;
        }
        const resetTimer = window.setTimeout(() => setLoadingIndex(0), 0);
        const interval = window.setInterval(() => {
            setLoadingIndex((prev) =>
                Math.min(prev + 1, loadingStepCount - 1)
            );
        }, 480);
        const timer = window.setTimeout(() => setPhase("done"), 2500);
        return () => {
            window.clearTimeout(resetTimer);
            window.clearInterval(interval);
            window.clearTimeout(timer);
        };
    }, [loadingStepCount, reduceMotion, phase]);

    // Første runde: vis error-siden kort, så restart animasjonen.
    // Andre runde: vis riktig side og marker introen som sett.
    useEffect(() => {
        if (phase !== "done") {
            return;
        }
        if (cycle === 0) {
            const showErrorTimer = window.setTimeout(() => {
                setBackgroundView("error");
                setShowOverlay(false);
            }, introShowDelayMs);

            const restartTimer = window.setTimeout(() => {
                setTypedText("");
                setLoadingIndex(0);
                setPhase("typing");
                setCycle(1);
                setShowOverlay(true);
            }, introShowDelayMs + errorViewDurationMs);

            return () => {
                window.clearTimeout(showErrorTimer);
                window.clearTimeout(restartTimer);
            };
        }

        // Ved refresh er forsiden allerede synlig og har ingen overlay-fade.
        // Aktiver på neste event-loop, etter at starttilstanden er rendret.
        if (initialSeenIntro) {
            const refreshTimer = window.setTimeout(
                () => setFinalAnimationReady(true),
                0
            );
            return () => window.clearTimeout(refreshTimer);
        }

        const showFinalTimer = window.setTimeout(() => {
            setFinalAnimationReady(false);
            setBackgroundView("final");
            setShowOverlay(false);
            if (!hasSeenIntro) {
                window.localStorage.setItem(introStorageKey, "1");
                setHasSeenIntro(true);
            }
        }, introShowDelayMs);

        return () => window.clearTimeout(showFinalTimer);
    }, [cycle, hasSeenIntro, initialSeenIntro, phase]);

    // Start linjen først når overlay-faden faktisk er ferdig. Timeren er en
    // fallback for nettlesere som ikke sender transitionend.
    useEffect(() => {
        if (
            backgroundView !== "final" ||
            showOverlay ||
            finalAnimationReady ||
            reduceMotion
        ) {
            return;
        }

        const timer = window.setTimeout(
            () => setFinalAnimationReady(true),
            overlayFadeDurationMs + 50
        );
        return () => window.clearTimeout(timer);
    }, [backgroundView, finalAnimationReady, reduceMotion, showOverlay]);

    const progress =
        ((Math.min(loadingIndex + 1, loadingStepCount) / loadingStepCount) *
            100);

    const errorView = <FrontPageError />;
    const finalView = version ?? (
        <FrontPage startIntro={finalAnimationReady} />
    );

    const handleOverlayTransitionEnd = (
        event: TransitionEvent<HTMLDivElement>
    ) => {
        if (
            event.currentTarget === event.target &&
            event.propertyName === "opacity" &&
            !showOverlay &&
            backgroundView === "final"
        ) {
            setFinalAnimationReady(true);
        }
    };

    // Skip-knapp.
    const handleSkip = () => {
        if (!hasSeenIntro) {
            window.localStorage.setItem(introStorageKey, "1");
            setHasSeenIntro(true);
        }
        setCycle(1);
        setPhase("done");
        setFinalAnimationReady(false);
        setBackgroundView("final");
        setShowOverlay(false);
    };

    return (
        <div className={`intro-page relative min-h-[100dvh] text-ink ${backgroundView === "final" ? "" : "bg-paper"}`}>
            <div className="relative z-0">
                <div className="transition-opacity duration-700">
                    {backgroundView === "error" ? errorView : null}
                    {backgroundView === "final" ? finalView : null}
                </div>
            </div>

            <div
                className={`absolute inset-0 z-10 transition-opacity duration-500 ${showOverlay ? "opacity-100" : "pointer-events-none opacity-0"}`}
                onTransitionEnd={handleOverlayTransitionEnd}
            >

                <main className="intro-overlay-content relative flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
                    <div className="w-full max-w-xl rounded-3xl border border-ink/30 bg-ink p-6 text-paper shadow-card motion-safe:animate-throw-in-left">
                        <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em] text-paper/60">
                            <div className="flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-paper/30" />
                                <span className="h-2 w-2 rounded-full bg-paper/50" />
                                <span className="h-2 w-2 rounded-full bg-paper/70" />
                            </div>
                            <span>{t("model")}</span>
                        </div>

                        <div className="mt-6 rounded-2xl border border-paper/15 bg-black/70 p-4 text-left text-base text-paper/85 font-display tracking-[0.02em]">
                            <div className="flex items-start gap-2">
                                <span className="text-paper/40">&gt;</span>
                                <span className="min-h-[1.5rem]">
                                    {typedText}
                                </span>
                                {phase === "typing" && (
                                    <span className="ml-1 inline-block h-4 w-[1px] bg-paper/70 animate-pulse" />
                                )}
                            </div>

                            {phase === "submitted" && (
                                <div className="mt-3 flex items-center gap-2 text-xs text-paper/60">
                                    <span className="rounded border border-paper/30 px-2 py-1 uppercase tracking-[0.2em]">
                                        Enter
                                    </span>
                                    <span>{t("submitting")}</span>
                                </div>
                            )}

                            {phase === "loading" && (
                                <div className="mt-4 space-y-2 text-xs text-paper/60">
                                    {loadingSteps.map((step, index) => (
                                        <div
                                            className={`transition-opacity duration-300 ${index <= loadingIndex
                                                ? "opacity-100"
                                                : "opacity-40"
                                                }`}
                                            key={step}
                                        >
                                            {step}
                                        </div>
                                    ))}
                                    <div className="mt-3 h-1 w-full rounded-full bg-paper/20">
                                        <div
                                            className="h-full rounded-full bg-paper transition-all duration-500"
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {phase === "done" && (
                                <div className="mt-4 text-xs uppercase tracking-[0.3em] text-paper/50">
                                    {t("launching")}
                                </div>
                            )}
                        </div>
                    </div>

                    <button
                        className="mt-6 text-xs uppercase tracking-[0.4em] text-ink/50 transition hover:text-ink"
                        onClick={handleSkip}
                        type="button">
                        {t("skip")}
                    </button>
                </main>
            </div>
        </div>
    );
}

export default IntroanimationPage;
