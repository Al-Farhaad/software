import { useSyncExternalStore } from "react";
import { ur } from "./ur";

export type Language = "en" | "ur";
const storageKey = "tfms_language";
const listeners = new Set<() => void>();
const readLanguage = (): Language => {
  try { return localStorage.getItem(storageKey) === "ur" ? "ur" : "en"; }
  catch { return "en"; }
};
let language: Language = readLanguage();

export const getLanguage = () => language;
export const getLocale = () => language === "ur" ? "ur-PK" : "en-IN";

const applyDocumentLanguage = () => {
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ur" ? "rtl" : "ltr";
  document.title = language === "ur" ? "طابہ فاؤنڈیشن" : "Taba Foundation";
};

export const setLanguage = (next: Language) => {
  language = next;
  try { localStorage.setItem(storageKey, next); } catch { /* Still works without storage. */ }
  applyDocumentLanguage();
  listeners.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};

export const useLanguage = () => useSyncExternalStore(subscribe, getLanguage);

/** Translate only interface copy; callers keep API enums and user-entered data intact. */
export const formatMessage = (key: string, ...values: Array<string | number>): string =>
  key.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)] ?? ""));

// Messages kept in component state remain in English so switching back is immediate.
const messagePatterns = Object.entries(ur).filter(([key]) => key.includes("{0}")).map(([key, text]) => {
  const slots: number[] = [];
  const pattern = key.split(/(\{\d+\})/).map((part) => {
    if (/^\{\d+\}$/.test(part)) { slots.push(Number(part.slice(1, -1))); return "([\\s\\S]*?)"; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return { expression: new RegExp(`^${pattern}$`), text, slots };
});

export const t = (key: string, ...values: Array<string | number>): string => {
  if (language === "en") return formatMessage(key, ...values);
  if (ur[key]) return formatMessage(ur[key], ...values);
  for (const { expression, text, slots } of messagePatterns) {
    const match = key.match(expression);
    if (match) {
      const replacements: string[] = [];
      slots.forEach((slot, index) => { replacements[slot] = match[index + 1]; });
      return formatMessage(text, ...replacements);
    }
  }
  return formatMessage(key, ...values);
};

if (typeof document !== "undefined") {
  applyDocumentLanguage();
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) {
      language = readLanguage();
      applyDocumentLanguage();
      listeners.forEach((notify) => notify());
    }
  });
}
