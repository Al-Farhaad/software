import { Languages } from "lucide-react";
import { setLanguage, t, useLanguage, type Language } from "../../i18n";

export const LanguageSwitcher = () => {
  const language = useLanguage();
  return (
    <label className="tf-language-switcher">
      <Languages size={17} aria-hidden="true" />
      <span className="sr-only">{t("Language")}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
        aria-label={t("Language")}
      >
        <option value="en" lang="en">English</option>
        <option value="ur" lang="ur">اردو</option>
      </select>
    </label>
  );
};
