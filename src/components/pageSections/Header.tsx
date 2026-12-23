import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Plain uppercase links; a thin line slides in under the active page. The line
// hangs below the text without padding, so the text stays centred in the header.
const linkClass = (isActive: boolean) =>
  [
    "relative whitespace-nowrap transition-colors duration-300 hover:text-ink",
    "after:absolute after:inset-x-0 after:-bottom-2 after:h-[2px] after:bg-ink/55 after:origin-left after:transition-transform after:duration-300",
    isActive ? "text-ink after:scale-x-100" : "text-ink/75 after:scale-x-0 hover:after:scale-x-100",
  ].join(" ");

function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const { t, i18n } = useTranslation("header");
  const currentLanguage = i18n.resolvedLanguage ?? i18n.language;
  const navItems = [
    { to: "/", label: t("home") },
    { to: "/projects", label: t("project") },
    { to: "/about", label: t("about") },
    { to: "/cv", label: t("cv") },
    { to: "/contact", label: t("contact") },
  ];
  const languages = [
    { code: "no", label: t("switch_to_norwegian") },
    { code: "en", label: t("switch_to_english") },
  ];

  const languageSwitch = (
    <div className="flex items-center gap-2 text-ink/40">
      {languages.map(({ code, label }, index) => (
        <span key={code} className="flex items-center gap-2">
          {index > 0 && <span aria-hidden="true">/</span>}
          <button
            type="button"
            aria-label={label}
            aria-pressed={currentLanguage.startsWith(code)}
            onClick={() => {
              i18n.changeLanguage(code);
              window.localStorage.setItem("language", code);
            }}
            className={`uppercase tracking-[0.2em] transition-colors hover:text-ink ${currentLanguage.startsWith(code) ? "text-ink" : ""}`}
          >
            {code}
          </button>
        </span>
      ))}
    </div>
  );

  return (
    <header data-site-header className="site-header absolute inset-x-0 top-0 z-50 flex h-[var(--header-h)] items-center justify-between px-6 text-ink sm:px-12 drop">
      <Link to="/" aria-label="Kristian Gjertsen" className="text-[1.5rem] font-semibold leading-none tracking-tight">
        Kristian Gjertsen 
      </Link>

      {/* Desktop */}
      <nav className="hidden items-center gap-10 font-display text-[0.8rem] uppercase tracking-[0.2em] md:flex">
        {navItems.map((item) => (
          <NavLink key={item.to} end={item.to === "/"} to={item.to} className={({ isActive }) => linkClass(isActive)}>
            {item.label}
          </NavLink>
        ))}
        <span className="h-4 w-px bg-ink/15" aria-hidden="true" />
        {languageSwitch}
      </nav>

      {/* Mobil: hamburgermeny */}
      <button
        type="button"
        className="flex h-10 w-10 items-center justify-center md:hidden"
        aria-label={isMenuOpen ? t("close_menu") : t("open_menu")}
        aria-expanded={isMenuOpen}
        onClick={() => setIsMenuOpen((prev) => !prev)}
      >
        <span className="flex h-3.5 w-5 flex-col justify-between">
          <span className={`h-px w-full bg-ink transition duration-300 ${isMenuOpen ? "translate-y-[6px] rotate-45" : ""}`} />
          <span className={`h-px w-full bg-ink transition duration-300 ${isMenuOpen ? "opacity-0" : ""}`} />
          <span className={`h-px w-full bg-ink transition duration-300 ${isMenuOpen ? "-translate-y-[7px] -rotate-45" : ""}`} />
        </span>
      </button>

      {isMenuOpen && (
        <div className="absolute inset-x-4 top-full rounded-2xl bg-[#f0f3f6] px-6 py-5 font-display text-[0.8rem] uppercase tracking-[0.2em] shadow-card md:hidden">
          <nav className="flex flex-col items-start gap-4">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                end={item.to === "/"}
                to={item.to}
                className={({ isActive }) => linkClass(isActive)}
                onClick={() => setIsMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-1 border-t border-ink/10 pt-4">{languageSwitch}</div>
          </nav>
        </div>
      )}
    </header>
  );
}

export default Header;
