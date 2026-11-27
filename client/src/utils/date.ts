import { format } from "date-fns";
import { getLanguage, type Language } from "../i18n";

export const formatDate = (date: string | Date, pattern = "dd MMM yyyy", language: Language = getLanguage()): string => {
  const value = new Date(date);
  if (language !== "ur" || !/[MEa]/.test(pattern)) return format(value, pattern);
  const options: Intl.DateTimeFormatOptions = {};
  if (pattern.includes("y")) options.year = "numeric";
  if (pattern.includes("d")) options.day = "numeric";
  if (pattern.includes("MMMM")) options.month = "long";
  else if (pattern.includes("MMM")) options.month = "short";
  else if (pattern.includes("MM")) options.month = "2-digit";
  if (pattern.includes("E")) options.weekday = pattern.includes("EEEE") ? "long" : "short";
  if (pattern.includes("h")) { options.hour = "2-digit"; options.minute = "2-digit"; options.hour12 = true; }
  return new Intl.DateTimeFormat("ur-PK", options).formatToParts(value)
    .map((part) => part.type === "dayPeriod" ? (value.getHours() < 12 ? "صبح" : "شام") : part.value)
    .join("");
};
