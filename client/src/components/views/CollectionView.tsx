import { t } from "../../i18n";
import { formatDate } from "../../utils/date";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Filter, RefreshCcw, Share2, Printer, X } from "lucide-react";
import { PaginationControls } from "../common/PaginationControls";
import { CAMPAIGN_OPTIONS } from "../../data/form-options";
import { printDonationReceipt, shareDonationReceipt } from "../../services/receipt";
import { formatCurrency } from "../../utils/currency";
import { DonationForm } from "../donations/DonationForm";
import { DonationTable } from "../donations/DonationTable";
import type { Donation, DonationFilters, DonationInput } from "../../types/donation";
import type { Contributor } from "../../types/contributor";
const PAGE_SIZE = 10;

const toDateInputValue = (value?: string) => {
  if (!value) {
    return "";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

interface CollectionViewProps {
  filters: DonationFilters;
  onChangeFilters: (filters: DonationFilters) => void;
  donations: Donation[];
  contributors: Contributor[];
  loading: boolean;
  submitting: boolean;
  activeReceiptId: string | null;
  onSubmit: (payload: DonationInput) => Promise<Donation>;
  onPrintReceipt: (donation: Donation) => void;
  onDownloadReceipt: (donation: Donation) => void;
  onEmailReceipt: (donation: Donation) => void;
  onRefresh: () => Promise<void>;
  onContributorCreated: () => Promise<void>;
}

export const CollectionView = ({
  filters,
  onChangeFilters,
  donations,
  contributors,
  loading,
  submitting,
  activeReceiptId,
  onSubmit,
  onPrintReceipt,
  onDownloadReceipt,
  onEmailReceipt,
  onRefresh,
  onContributorCreated,
}: CollectionViewProps) => {
  const [showDonationModal, setShowDonationModal] = useState(false);
  const [createdDonation, setCreatedDonation] = useState<Donation | null>(null);
  const [sharingReceipt, setSharingReceipt] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedDay, setSelectedDay] = useState(() => toDateInputValue(filters.from));
  const dateFilterInputRef = useRef<HTMLInputElement | null>(null);
  const recentDonation = donations[0] ?? null;
  const totalPages = Math.max(1, Math.ceil(donations.length / PAGE_SIZE));
  const paginatedDonations = useMemo(
    () => donations.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [donations, currentPage],
  );

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setSelectedDay(toDateInputValue(filters.from));
  }, [filters.from]);

  const closeModal = () => {
    if (submitting || sharingReceipt) {
      return;
    }
    setShowDonationModal(false);
    setCreatedDonation(null);
  };

  const openModal = () => {
    setCreatedDonation(null);
    setShowDonationModal(true);
  };

  const handleOpenDateFilter = () => {
    const input = dateFilterInputRef.current;
    if (!input) {
      return;
    }

    const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
    if (typeof pickerInput.showPicker === "function") {
      pickerInput.showPicker();
      return;
    }

    input.focus();
    input.click();
  };

  const applyDateFilter = (nextDate: string) => {
    setCurrentPage(1);
    setSelectedDay(nextDate);

    if (!nextDate) {
      onChangeFilters({
        ...filters,
        from: undefined,
        to: undefined,
      });
      return;
    }

    const start = new Date(`${nextDate}T00:00:00`);
    const end = new Date(`${nextDate}T23:59:59.999`);
    onChangeFilters({
      ...filters,
      from: start.toISOString(),
      to: end.toISOString(),
    });
  };

  const handleShareReceipt = async () => {
    if (!createdDonation) {
      return;
    }

    try {
      setSharingReceipt(true);
      await shareDonationReceipt(createdDonation);
    } catch (error) {
      window.alert(t(error instanceof Error ? error.message : "Could not share receipt."));
    } finally {
      setSharingReceipt(false);
    }
  };

  const handlePrintReceipt = async () => {
    if (!createdDonation) {
      return;
    }

    try {
      await printDonationReceipt(createdDonation);
    } catch (error) {
      window.alert(t(error instanceof Error ? error.message : "Could not print receipt."));
    }
  };

  return (
    <section className="space-y-5">
      <div className="tf-page-header">
        <h1 className="tf-page-title">{t("Collection")}</h1>
        <p className="tf-page-subtitle">{t("Create and track donation entries.")}</p>
      </div>

      <button className="tf-btn-purple" type="button" onClick={openModal}>
        {t("Add Donation")}
      </button>

      {showDonationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div className="absolute inset-0 bg-slate-900/45" />
          <div
            className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-[var(--tf-navy)]">
                  {createdDonation ? t("Donation Saved") : t("Add Donation")}
                </h2>
                <p className="text-sm text-slate-500">
                  {createdDonation
                    ? t("Receipt actions are now available.")
                    : t("Fill details and submit to create a donation entry.")}
                </p>
              </div>
              <button
                className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100"
                type="button"
                onClick={closeModal}
                disabled={submitting || sharingReceipt}
                aria-label={t("Close donation popup")}
              >
                <X size={18} />
              </button>
            </div>

            {createdDonation ? (
              <div className="grid gap-4">
                <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-6 text-center">
                  <CheckCircle2 size={64} className="text-emerald-600" />
                  <p className="mt-3 text-lg font-semibold text-emerald-700">{t("Donation added successfully")}</p>
                  <p className="text-sm text-emerald-700/80">
                    {t("{0} donated {1}", createdDonation.donorName, formatCurrency(createdDonation.amount))}
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <button
                    className="tf-btn-outline justify-center"
                    type="button"
                    onClick={() => void handlePrintReceipt()}
                  >
                    <Printer size={16} />
                    {t("Print Receipt")}
                  </button>
                  <button
                    className="tf-btn-outline justify-center"
                    type="button"
                    onClick={() => void handleShareReceipt()}
                    disabled={sharingReceipt}
                  >
                    <Share2 size={16} />
                    {sharingReceipt ? t("Sharing...") : t("Share PDF")}
                  </button>
                  <button className="tf-btn-purple justify-center" type="button" onClick={closeModal}>
                    {t("Done")}
                  </button>
                </div>
              </div>
            ) : (
              <DonationForm
                loading={submitting}
                onSubmit={onSubmit}
                contributors={contributors}
                onSaved={(donation) => setCreatedDonation(donation)}
                onContributorCreated={onContributorCreated}
                compact
              />
            )}
          </div>
        </div>
      )}

      <article className="tf-section-card">
        <div className="mb-4 rounded-xl border border-[#dce6f5] bg-[#f7faff] p-3">
          <h3 className="text-sm font-semibold text-[var(--tf-navy)]">{t("Recent Donation")}</h3>
          {recentDonation ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <p className="font-semibold text-[var(--tf-navy)]">{recentDonation.donorName}</p>
              <p className="text-slate-600">{formatCurrency(recentDonation.amount)}</p>
              <p className="max-w-[180px] truncate text-slate-500">{t(recentDonation.campaign)}</p>
              <p className="text-slate-500">
                {formatDate(recentDonation.donationDate, "dd MMM yyyy, hh:mm a")}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">{t("No donations available yet.")}</p>
          )}
        </div>

        <div className="mb-3 flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <h2 className="text-lg font-semibold text-[var(--tf-navy)]">{t("Donation Records")}</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="tf-input"
              type="text"
              placeholder={t("Search donor name/email")}
              value={filters.search ?? ""}
              onChange={(event) => {
                setCurrentPage(1);
                onChangeFilters({ ...filters, search: event.target.value || undefined });
              }}
            />
            <div className="tf-collection-filter-row">
              <select
                className="tf-input tf-collection-campaign-select"
                value={filters.campaign ?? "All campaigns"}
                onChange={(event) => {
                  setCurrentPage(1);
                  onChangeFilters({
                    ...filters,
                    campaign: event.target.value === "All campaigns" ? undefined : event.target.value,
                  });
                }}
              >
                <option value="All campaigns">{t("All campaigns")}</option>
                {CAMPAIGN_OPTIONS.map((campaign) => (
                  <option key={campaign} value={campaign}>
                    {t(campaign)}
                  </option>
                ))}
              </select>

              <button
                className="tf-btn-outline tf-collection-icon-btn"
                type="button"
                onClick={() => void onRefresh()}
                aria-label={t("Refresh collections")}
              >
                <RefreshCcw size={15} />
              </button>

              <button
                className={`tf-btn-outline tf-collection-icon-btn ${
                  selectedDay ? "tf-collection-icon-btn-active" : ""
                }`}
                type="button"
                onClick={handleOpenDateFilter}
                aria-label={t("Filter by date")}
              >
                <Filter size={15} />
              </button>

              <input
                ref={dateFilterInputRef}
                className="tf-date-filter-input"
                type="date"
                value={selectedDay}
                onChange={(event) => applyDateFilter(event.target.value)}
                aria-label={t("Select collection date")}
              />
            </div>
          </div>
        </div>

        <DonationTable
          loading={loading}
          donations={paginatedDonations}
          activeReceiptId={activeReceiptId}
          onPrintReceipt={onPrintReceipt}
          onDownloadReceipt={onDownloadReceipt}
          onEmailReceipt={onEmailReceipt}
        />
        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={donations.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </article>
    </section>
  );
};
