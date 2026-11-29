import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import "@fontsource/noto-nastaliq-urdu/400.css";
import { authStorage } from "./api";
import type { Donation } from "../types/donation";
import { formatDate } from "../utils/date";

const receiptFileName = (donation: Donation) => `taba-receipt-${donation._id}.pdf`;
const receiptTemplatePath = "/receipt-template-extracted.jpg";
const managerSignaturePath = "/Manager_Sign.png";
const managerStampPath = "/stamp.png";

const pageSize = {
  width: 1969,
  height: 1262,
};

const pdfSize = {
  width: 472.3058,
  height: 302.5219,
};

const maxReceiptPdfBytes = 2_000_000;

const createCompressedReceiptPdf = (canvas: HTMLCanvasElement): jsPDF => {
  let image = canvas;
  while (true) {
    for (const quality of [0.85, 0.7, 0.55]) {
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: [pdfSize.height, pdfSize.width],
        compress: true,
      });
      doc.addImage(image.toDataURL("image/jpeg", quality), "JPEG", 0, 0, pdfSize.width, pdfSize.height);
      // Check the complete PDF, including its overhead, before saving or sharing.
      if (doc.output("arraybuffer").byteLength <= maxReceiptPdfBytes) return doc;
    }

    if (image.width <= 800) throw new Error("Could not compress receipt below 2 MB.");
    const smallerImage = document.createElement("canvas");
    smallerImage.width = Math.max(800, Math.floor(image.width * 0.8));
    smallerImage.height = Math.round(canvas.height * smallerImage.width / canvas.width);
    const context = smallerImage.getContext("2d");
    if (!context) throw new Error("Could not compress receipt image.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, smallerImage.width, smallerImage.height);
    image = smallerImage;
  }
};

const colors = {
  page: "#dfeaf4",
  ink: "#414b96",
  accent: "#b13b39",
};

const receiptFontFamily = '"DM Sans", "Segoe UI", Arial, sans-serif';
const urduFontFamily = '"Noto Nastaliq Urdu", "Noto Naskh Arabic", "Segoe UI", sans-serif';
const urduCharacterPattern = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u;

const containsUrduText = (value: string) => urduCharacterPattern.test(value);

const normalizeValue = (value?: string) => (value && value.trim() ? value.trim() : "");

const sanitizeReceiptText = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/[()]/g, "")
    .trim();

const formatAmountFigure = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);

const amountBelowTwenty = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const tensWords = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const convertBelowThousand = (value: number): string => {
  if (value === 0) {
    return "";
  }

  if (value < 20) {
    return amountBelowTwenty[value];
  }

  if (value < 100) {
    const tens = tensWords[Math.floor(value / 10)];
    const unit = amountBelowTwenty[value % 10];
    return unit ? `${tens} ${unit}` : tens;
  }

  const hundreds = `${amountBelowTwenty[Math.floor(value / 100)]} Hundred`;
  const remainder = convertBelowThousand(value % 100);
  return remainder ? `${hundreds} ${remainder}` : hundreds;
};

const convertIntegerToWords = (value: number): string => {
  if (value === 0) {
    return "Zero";
  }

  const parts: string[] = [];
  const crore = Math.floor(value / 10000000);
  const lakh = Math.floor((value % 10000000) / 100000);
  const thousand = Math.floor((value % 100000) / 1000);
  const hundred = value % 1000;

  if (crore) {
    parts.push(`${convertBelowThousand(crore)} Crore`);
  }
  if (lakh) {
    parts.push(`${convertBelowThousand(lakh)} Lakh`);
  }
  if (thousand) {
    parts.push(`${convertBelowThousand(thousand)} Thousand`);
  }
  if (hundred) {
    parts.push(convertBelowThousand(hundred));
  }

  return parts.join(" ").trim();
};

const convertAmountToWords = (amount: number): string => {
  const roundedAmount = Number(amount.toFixed(2));
  const rupees = Math.floor(roundedAmount);
  const paise = Math.round((roundedAmount - rupees) * 100);
  const rupeesText = `${convertIntegerToWords(rupees)} Rupees`;

  if (!paise) {
    return `${rupeesText} Only`;
  }

  return `${rupeesText} and ${convertIntegerToWords(paise)} Paise Only`;
};

const buildAddressLine = (donation: Donation) => {
  const address = normalizeValue(donation.donorAddress);
  if (address) {
    return sanitizeReceiptText(address);
  }

  const fallback = [normalizeValue(donation.donorPhone), normalizeValue(donation.donorEmail)]
    .filter(Boolean)
    .join(" | ");

  return sanitizeReceiptText(fallback || "N/A");
};

const applyStyles = (element: HTMLElement, styles: Partial<CSSStyleDeclaration>) => {
  Object.assign(element.style, styles);
};

type TextAlign = "left" | "center" | "right";
type VerticalAlign = "top" | "center" | "bottom";

interface OverlayFieldDefinition {
  left: number;
  top: number;
  width: number;
  height: number;
  maxFontSize: number;
  minFontSize: number;
  align?: TextAlign;
  verticalAlign?: VerticalAlign;
  color?: string;
  fontWeight?: string;
  letterSpacing?: string;
  padding?: string;
}

interface OverlayImageDefinition {
  left: number;
  top: number;
  width: number;
  height: number;
  opacity?: number;
}

const createReceiptText = (
  value: string,
  options: Pick<
    OverlayFieldDefinition,
    "maxFontSize" | "minFontSize" | "align" | "verticalAlign" | "color" | "fontWeight" | "letterSpacing"
  >,
) => {
  const sanitizedValue = sanitizeReceiptText(value);
  const useUrduFont = containsUrduText(sanitizedValue);
  const resolvedAlign = options.align ?? (useUrduFont ? "right" : "left");
  const text = document.createElement("div");
  applyStyles(text, {
    width: "100%",
    height: "100%",
    overflow: "visible",
    display: "flex",
    justifyContent:
      resolvedAlign === "center"
        ? "center"
        : resolvedAlign === "right"
          // Flex start/end follow direction, so RTL starts at the right edge.
          ? (useUrduFont ? "flex-start" : "flex-end")
          : (useUrduFont ? "flex-end" : "flex-start"),
    alignItems:
      options.verticalAlign === "top"
        ? "flex-start"
        : options.verticalAlign === "center"
          ? "center"
          : "flex-end",
    color: options.color ?? colors.ink,
    fontFamily: useUrduFont ? urduFontFamily : receiptFontFamily,
    fontWeight: options.fontWeight ?? "500",
    fontStyle: "normal",
    whiteSpace: "nowrap",
    textAlign: resolvedAlign,
    direction: useUrduFont ? "rtl" : "ltr",
    unicodeBidi: "plaintext",
    lineHeight: useUrduFont ? "2.2" : "1.5",
    letterSpacing: options.letterSpacing ?? (useUrduFont ? "0" : "0.2px"),
  });
  text.dataset.maxFontSize = String(options.maxFontSize);
  text.dataset.minFontSize = String(options.minFontSize);
  text.dataset.verticalAlign = options.verticalAlign ?? "bottom";
  text.style.fontSize = `${options.maxFontSize}px`;
  // Keep a complete line box while measuring and fitting the receipt fields.
  const content = document.createElement("span");
  content.textContent = sanitizedValue;
  applyStyles(content, { display: "block", flexShrink: "0", maxWidth: "100%" });
  text.appendChild(content);
  return text;
};

const createOverlayField = (value: string, definition: OverlayFieldDefinition) => {
  const shell = document.createElement("div");
  applyStyles(shell, {
    position: "absolute",
    left: `${definition.left}px`,
    top: `${definition.top}px`,
    width: `${definition.width}px`,
    height: `${definition.height}px`,
    padding: definition.padding ?? "0 8px",
    boxSizing: "border-box",
    overflow: "visible",
  });

  shell.appendChild(createReceiptText(value, definition));
  return shell;
};

const managerSignatureDefinition: OverlayImageDefinition = {
  left: 650,
  top: 950,
  width: 380,
  height: 118,
  opacity: 0.95,
};

const managerStampDefinition: OverlayImageDefinition = {
  left: 550,
  top: 950,
  width: 310,
  height: 200,
  opacity: 0.92,
};

const receiverSignatureDefinition: OverlayImageDefinition = {
  left: 1320,
  top: 968,
  width: 380,
  height: 118,
  opacity: 0.95,
};

const receiverNameFallbackDefinition: OverlayFieldDefinition = {
  left: 1290,
  top: 980,
  width: 380,
  height: 44,
  maxFontSize: 34,
  minFontSize: 16,
  align: "center",
  verticalAlign: "center",
  padding: "0 8px",
};

const createOverlayImage = (
  src: string,
  alt: string,
  definition: OverlayImageDefinition,
) => {
  const image = document.createElement("img");
  image.src = src;
  image.alt = alt;
  applyStyles(image, {
    position: "absolute",
    left: `${definition.left}px`,
    top: `${definition.top}px`,
    width: `${definition.width}px`,
    height: `${definition.height}px`,
    objectFit: "contain",
    objectPosition: "center",
    opacity: String(definition.opacity ?? 1),
    pointerEvents: "none",
  });
  const preserveAspectRatio = () => {
    if (!image.naturalWidth || !image.naturalHeight) return;
    // html2canvas does not reliably honor object-fit; size the image itself.
    const scale = Math.min(definition.width / image.naturalWidth, definition.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    applyStyles(image, {
      width: `${width}px`,
      height: `${height}px`,
      left: `${definition.left + (definition.width - width) / 2}px`,
      top: `${definition.top + (definition.height - height) / 2}px`,
    });
  };
  image.addEventListener("load", preserveAspectRatio, { once: true });
  if (image.complete) preserveAspectRatio();
  return image;
};

const receiptOverlayFields = (donation: Donation): Array<{ value: string; definition: OverlayFieldDefinition }> => [
  {
    value: donation.donorName || "N/A",
    definition: {
      left: 300,
      top: 568,
      width: 1340,
      height: 90,
      maxFontSize: 36,
      minFontSize: 18,
      verticalAlign: "bottom",
    },
  },
  {
    value: buildAddressLine(donation),
    definition: {
      left: 285,
      top: 668,
      width: 1355,
      height: 84,
      maxFontSize: 34,
      minFontSize: 16,
      verticalAlign: "bottom",
    },
  },
  {
    value: convertAmountToWords(donation.amount),
    definition: {
      left: 400,
      top: 785,
      width: 1170,
      height: 62,
      maxFontSize: 34,
      minFontSize: 16,
      letterSpacing: "0.1px",
      verticalAlign: "bottom",
    },
  },
  {
    value: formatDate(donation.donationDate, "dd/MM/yyyy"),
    definition: {
      left: 280,
      top: 890,
      width: 300,
      height: 54,
      maxFontSize: 32,
      minFontSize: 17,
      verticalAlign: "bottom",
    },
  },
  {
    value: donation.campaign || "N/A",
    definition: {
      left: 1090,
      top: 890,
      width: 610,
      height: 54,
      maxFontSize: 30,
      minFontSize: 15,
      verticalAlign: "bottom",
    },
  },
  {
    value: formatAmountFigure(donation.amount),
    definition: {
      left: 320,
      top: 990,
      width: 240,
      height: 82,
      maxFontSize: 52,
      minFontSize: 28,
      align: "right",
      verticalAlign: "center",
      color: colors.accent,
      fontWeight: "600",
      padding: "0 12px",
    },
  },
];

const waitForImage = (image: HTMLImageElement, errorMessage: string) =>
  new Promise<void>((resolve, reject) => {
    if (image.complete && image.naturalWidth > 0) {
      resolve();
      return;
    }

    image.onload = () => resolve();
    image.onerror = () => reject(new Error(errorMessage));
  });

const createReceiptElement = async (donation: Donation) => {
  const sessionUser = authStorage.getSession()?.user;
  const receiverSignatureSource = sessionUser?.signatureDataUrl;
  const receiverNameFallback =
    sessionUser?.role === "subadmin" && !receiverSignatureSource
      ? normalizeValue(sessionUser.name)
      : "";

  const root = document.createElement("div");
  applyStyles(root, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${pageSize.width}px`,
    height: `${pageSize.height}px`,
    background: colors.page,
    overflow: "hidden",
  });

  const templateImage = document.createElement("img");
  templateImage.src = receiptTemplatePath;
  templateImage.alt = "Donation receipt template";
  applyStyles(templateImage, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  });

  const overlayLayer = document.createElement("div");
  applyStyles(overlayLayer, {
    position: "absolute",
    inset: "0",
  });

  receiptOverlayFields(donation).forEach(({ value, definition }) => {
    overlayLayer.appendChild(createOverlayField(value, definition));
  });

  const managerSignatureImage = createOverlayImage(
    managerSignaturePath,
    "Manager signature",
    managerSignatureDefinition,
  );
  overlayLayer.appendChild(managerSignatureImage);

  const managerStampImage = createOverlayImage(
    managerStampPath,
    "Manager stamp",
    managerStampDefinition,
  );
  overlayLayer.appendChild(managerStampImage);

  const receiverSignatureImage = receiverSignatureSource
    ? createOverlayImage(
        receiverSignatureSource,
        "Receiver signature",
        receiverSignatureDefinition,
      )
    : null;

  if (receiverSignatureImage) {
    overlayLayer.appendChild(receiverSignatureImage);
  } else if (receiverNameFallback) {
    overlayLayer.appendChild(
      createOverlayField(receiverNameFallback, receiverNameFallbackDefinition),
    );
  }

  root.append(templateImage, overlayLayer);
  document.body.appendChild(root);

  await waitForImage(templateImage, "Receipt template image could not be loaded.");
  try {
    await waitForImage(managerSignatureImage, "Manager signature image could not be loaded.");
  } catch (error) {
    // If manager signature fails to load, continue generating receipt with template and text fields.
    // eslint-disable-next-line no-console
    console.warn(error);
  }

  try {
    await waitForImage(managerStampImage, "Manager stamp image could not be loaded.");
  } catch (error) {
    // If stamp fails to load, continue generating receipt with template and other fields.
    // eslint-disable-next-line no-console
    console.warn(error);
  }

  if (receiverSignatureImage) {
    try {
      await waitForImage(receiverSignatureImage, "Receipt signature image could not be loaded.");
    } catch (error) {
      // If receiver signature fails to load, continue generating receipt with manager sign and text fields.
      // eslint-disable-next-line no-console
      console.warn(error);
    }
  }

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  return root;
};

const drawReceiptText = (canvas: HTMLCanvasElement, root: HTMLElement) => {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not render receipt text.");
  const rootBounds = root.getBoundingClientRect();
  context.save();
  context.setTransform(canvas.width / pageSize.width, 0, 0, canvas.height / pageSize.height, 0, 0);

  root.querySelectorAll<HTMLElement>("[data-max-font-size]").forEach((element) => {
    const value = element.textContent ?? "";
    if (!value) return;
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    let size = Number(element.dataset.maxFontSize);
    const minimumSize = Number(element.dataset.minFontSize);
    context.direction = style.direction === "rtl" ? "rtl" : "ltr";
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    const measure = () => {
      context.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
      return context.measureText(value);
    };
    let metrics = measure();
    while (size > minimumSize &&
      (Math.max(metrics.width, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) > bounds.width ||
        metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent > bounds.height)) {
      size -= 1;
      metrics = measure();
    }

    const align = style.textAlign as TextAlign;
    context.textAlign = align;
    context.fillStyle = style.color;
    const x = bounds.left - rootBounds.left +
      (align === "right" ? bounds.width : align === "center" ? bounds.width / 2 : 0);
    const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const verticalSpace = Math.max(0, bounds.height - inkHeight);
    const offset = element.dataset.verticalAlign === "top" ? 0 : element.dataset.verticalAlign === "bottom" ? verticalSpace : verticalSpace / 2;
    const y = bounds.top - rootBounds.top + offset + metrics.actualBoundingBoxAscent;
    context.fillText(value, x, y, bounds.width);
  });
  context.restore();
};

const renderReceiptPdf = async (donation: Donation) => {
  const receiptElement = await createReceiptElement(donation);

  try {
    const canvas = await html2canvas(receiptElement, {
      scale: 2,
      useCORS: true,
      backgroundColor: colors.page,
      logging: false,
      onclone: (clonedDocument) => {
        // Draw text with native canvas shaping and actual glyph bounds below.
        // html2canvas's baseline measurements vary with the dashboard language.
        clonedDocument.querySelectorAll<HTMLElement>("[data-max-font-size]").forEach((element) => {
          element.style.visibility = "hidden";
        });
      },
    });
    drawReceiptText(canvas, receiptElement);

    return createCompressedReceiptPdf(canvas);
  } finally {
    receiptElement.remove();
  }
};

export const generateDonationReceipt = async (donation: Donation) => {
  const doc = await renderReceiptPdf(donation);
  doc.save(receiptFileName(donation));
};

export const printDonationReceipt = async (donation: Donation) => {
  const blob = (await renderReceiptPdf(donation)).output("blob");
  const url = URL.createObjectURL(blob);
  const printWindow = window.open(url, "_blank");

  if (!printWindow) {
    URL.revokeObjectURL(url);
    throw new Error("Popup blocked. Please allow popups to print receipt.");
  }

  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const shareDonationReceipt = async (donation: Donation) => {
  const blob = (await renderReceiptPdf(donation)).output("blob");
  const fileName = receiptFileName(donation);
  const file = new File([blob], fileName, { type: "application/pdf" });

  if (navigator.share) {
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: "Donation Receipt",
        text: `Receipt for ${donation.donorName}`,
        files: [file],
      });
      return;
    }

    await navigator.share({
      title: "Donation Receipt",
      text: `Receipt for ${donation.donorName}`,
      url: window.location.href,
    });
    return;
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
