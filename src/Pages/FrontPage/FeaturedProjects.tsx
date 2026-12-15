import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import PageButton from "../../components/elements/PageButton";
import ProjectBigCard from "../ProjectPage/ProjectBigCard";
import ProjectSmallCard from "../ProjectPage/ProjectSmallCard";
import type { ProjectItem } from "../ProjectPage/ProjectPage.types";
import { PROJECTS } from "../ProjectPage/ProjectPage.utils";

const FEATURED_COUNT = 3;

const getProjectTime = (project: ProjectItem) =>
    new Date(project.sortDate ?? `${project.year}-01-01`).getTime();

/** De nyeste prosjektene. Seksjonen scroller opp over glass-heroen på forsiden. */
function FeaturedProjects() {
    const { t } = useTranslation("home", { keyPrefix: "featured" });
    const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);

    // Array.sort er stabil, så prosjekter med samme dato beholder rekkefølgen fra PROJECTS.
    const featuredProjects = useMemo(
        () =>
            [...PROJECTS]
                .sort((a, b) => getProjectTime(b) - getProjectTime(a))
                .slice(0, FEATURED_COUNT),
        []
    );

    const closeSelectedProject = useCallback(() => setSelectedProject(null), []);

    return (
        <div className="ga-featured mx-auto w-full max-w-6xl px-6 pb-14 pt-14 sm:pt-20">
            <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                    <p className="text-xs uppercase tracking-[0.4em] text-ink/55">
                        {t("tagline")}
                    </p>
                    <h2 className="mt-3 font-display text-4xl sm:text-5xl">
                        {t("title")}
                    </h2>
                </div>

                <PageButton to="/projects" variant="white" label={t("view_all")} />
            </div>

            <div className="mt-10 flex flex-wrap gap-6">
                {featuredProjects.map((project) => (
                    <ProjectSmallCard
                        key={project.id}
                        project={project}
                        onOpen={() => setSelectedProject(project)}
                    />
                ))}
            </div>

            {/* Portal: heroen har egen stacking context, og modalen må ligge over headeren. */}
            {selectedProject
                ? createPortal(
                      <ProjectBigCard
                          project={selectedProject}
                          onClose={closeSelectedProject}
                      />,
                      document.body
                  )
                : null}
        </div>
    );
}

export default FeaturedProjects;
