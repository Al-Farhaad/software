import { getLocale } from "../i18n";

export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
