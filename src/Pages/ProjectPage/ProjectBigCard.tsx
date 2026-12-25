import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "../../components/elements/Button";
import type { ProjectItem } from "./ProjectPage.types";
import {
  formatProjectLanguages,
  getProjectCopy,
  getProjectImageSrc,
  getProjectLinks,
  getProjectPreviewUrl,
  PROJECT_IMAGE_FALLBACK_SRC,
} from "./ProjectPage.utils";

type ProjectBigCardProps = {
  project: ProjectItem;
  onClose: () => void;
};

type ProjectItemWithPreviewChoice = ProjectItem & {
  aksForUseWebsite?: boolean;
};

function ProjectBigCard({ project, onClose }: ProjectBigCardProps) {
  const { t, i18n } = useTranslation("projects");
  const language = i18n.resolvedLanguage ?? i18n.language;
  const copy = getProjectCopy(project, language);
  const links = getProjectLinks(project, language, copy);
  const previewUrl = getProjectPreviewUrl(project);
  const titleId = `project-modal-title-${project.id}`;
  const layout = previewUrl
    ? {
        card: "h-[calc(100dvh-2rem)] sm:h-[calc(100dvh-3rem)]",
        media: "flex-1",
        description: "max-h-[min(16dvh,8rem)] shrink-0",
      }
    : {
        card: "",
        media: "h-[min(42dvh,30rem)] shrink-0",
        description: "max-h-[24dvh] flex-auto",
      };
  const shouldAskForUseWebsite = Boolean(
    (project as ProjectItemWithPreviewChoice).aksForUseWebsite
  );
  const [showPreviewChoice, setShowPreviewChoice] = useState(
    shouldAskForUseWebsite && Boolean(previewUrl)
  );

  useEffect(() => {
    // Pages scroll inside .page-panel (see PageTransitions), not on the body.
    const panels = [...document.querySelectorAll<HTMLElement>(".page-panel")];
    const previousOverflows = panels.map((panel) => panel.style.overflow);
    const viewport = document.querySelector<HTMLElement>(".page-viewport");
    const activeElement = document.activeElement;

    if (activeElement instanceof HTMLElement) {
      activeElement.blur();
    }

    panels.forEach((panel) => {
      panel.style.overflow = "hidden";
    });
    // Leave the GPU to the preview while the glass arc is covered.
    if (viewport) viewport.dataset.gaPaused = "true";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      panels.forEach((panel, index) => {
        panel.style.overflow = previousOverflows[index];
      });
      if (viewport) delete viewport.dataset.gaPaused;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  // Portal: the transform on .page-panel would otherwise anchor "fixed" to the panel.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-ink/65 p-4 text-ink sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className={`flex max-h-[calc(100dvh-2rem)] w-full max-w-7xl flex-col overflow-hidden rounded-[2rem] border border-sand/80 bg-card shadow-card sm:max-h-[calc(100dvh-3rem)] ${layout.card}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-sand/80 px-6 py-5 sm:px-8">
          <div>
            <p className="text-[0.7rem] uppercase tracking-[0.32em] text-ink/55">
              {project.year}
              {project.languages.length > 0
                ? ` - ${formatProjectLanguages(project.languages)}`
                : ""}
            </p>
            <h2
              id={titleId}
              className="mt-3 font-display text-3xl sm:text-4xl"
            >
              {copy.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="hover:bg-sand/50 hover:text-ink/90 hover:rounded-full p-1"
            aria-label={t("close_details")}
          >
            <X size={30} aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-0 flex-auto flex-col overflow-hidden">
          <div className={`min-h-0 px-4 pt-4 ${layout.media}`}>
            <div className="relative h-full overflow-hidden rounded-2xl border border-sand/80 bg-white">
              {previewUrl ? (
                <>
                  {showPreviewChoice ? (
                    <div className="absolute inset-0 z-10 flex overflow-y-auto overscroll-contain bg-card/95 p-4 text-center">
                      <div className="m-auto max-w-md shrink-0 rounded-2xl border border-sand/80 bg-card p-6 shadow-card">
                        <p className="text-sm leading-relaxed text-ink/75 sm:text-base">
                          {t("preview_external_notice")}
                        </p>

                        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                          <Button
                            href={previewUrl}
                            ariaLabel={t("preview_external_visit")}
                            rel="noreferrer"
                            target="_blank"
                            type="button"
                          >
                            {t("preview_external_visit")}
                          </Button>

                          <Button
                            ariaLabel={t("preview_external_continue")}
                            type="button"
                            onClick={() => setShowPreviewChoice(false)}
                          >
                            {t("preview_external_continue")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <iframe
                      className="h-full w-full bg-white"
                      src={previewUrl}
                      title={t("preview_title", { title: copy.title })}
                    />
                  )}
                </>
              ) : (
                <img
                  className="h-full w-full object-contain"
                  src={getProjectImageSrc(project.img)}
                  alt={project.imgAlt ?? copy.title}
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = PROJECT_IMAGE_FALLBACK_SRC;
                  }}
                />
              )}
            </div>
          </div>

          <div
            className={`min-h-0 overflow-y-auto overscroll-contain px-6 py-4 sm:px-8 ${layout.description}`}
            role="region"
            aria-labelledby={titleId}
            tabIndex={0}
          >
            <p className="text-sm leading-relaxed text-ink/75 sm:text-base">{copy.longText}</p>
          </div>
        </div>

        {links.length > 0 ? (
          <footer className="flex shrink-0 flex-wrap justify-center gap-2 border-t border-sand/80 px-6 py-3 sm:px-8">
            {links.map((link) => (
              <Button
                key={`${project.id}-${link.href}-${link.label}`}
                href={link.href}
                ariaLabel={link.ariaLabel}
                className="shrink-0 whitespace-nowrap"
                rel="noreferrer"
                target="_blank"
              >
                {link.label}
              </Button>
            ))}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

export default ProjectBigCard;
