export const TENDER_TYPES = [
  "OEM / Single",
  "Limited",
  "Open",
  "Repeat Order",
  "Email Quotations",
];

export const STATUSES = ["DRAFT", "PUBLISHED", "CLOSED"];

/*
  Section definitions.
  Section number = index + 1 (this is the group_number saved in the database).
*/
export const groups = [
  {
    title: "1. PR / Requirement Information",
    description: "Enter purchase requisition and requirement details.",
    fields: [
      ["prNo", "PR No.", "text"],
      ["orNo", "OR No.", "text"],
      ["prReceivedDate", "PR Received Date", "date"],
      ["prReleaseDate", "PR Release Date", "date"],
      ["prAcceptDate", "PR Accept Date", "date"],
      ["reReleaseDate", "Re-Release Date", "date"],
      ["leadTime", "Lead Time", "number"],
      ["eic", "EIC", "text"],
      ["department", "Department", "text"],
      ["buyer", "Buyer", "text"],
      ["budget", "Budget", "number"],
      ["estimate", "Estimate", "number"],
      ["tenderType", "Type of Tender", "select", TENDER_TYPES],
      ["description", "Description", "textarea"],
    ],
  },
  {
    title: "2. Tender Floating & Bidding",
    description: "Enter tender floating, CRFQ and bidding details.",
    fields: [
      ["crfqNo", "CRFQ No.", "text"],
      ["tenderDate", "Tender Date", "date"],
      ["bids", "Bids", "number"],
      ["liveStatus", "Live Status", "text"],
      ["floatingDelayReason", "Reason for not floating within 7 days", "textarea"],
      ["floatingDays", "Total days consumed for floating", "number"],
      ["emdValue", "EMD Value", "number"],
      ["tenderTracking", "Tender Tracking", "text"],
    ],
  },
  {
    title: "3. BDD Information",
    description: "Enter bid due date and extension details.",
    fields: [
      ["bddTecStatus", "BDD / TEC Status", "text"],
      ["initialBdd", "Initial BDD", "date"],
      ["extensionReason", "Reason for Extension", "textarea"],
      ["finalBdd", "Final BDD", "date"],
      ["bidOpen", "Bid Open", "date"],
    ],
  },
  {
    title: "4. Tender Evaluation",
    description: "Enter CQ, TQ, FQ and negotiation requirement details.",
    fields: [
      ["cqCompletedDate", "CQ Completed Date", "date"],
      ["cqDelayReasons", "CQ Delay Reasons", "textarea"],
      ["tqCompletedDate", "TQ Completed Date", "date"],
      ["tqPendingDays", "TQ Completion / Pending Days", "number"],
      ["fqCompletedDate", "FQ Completed Date", "date"],
      ["fqPendingDays", "FQ Completion / Pending Days", "number"],
      ["negotiationRequired", "Negotiation Required?", "yesno"],
      ["pbo", "PBO", "text"],
    ],
  },
  {
    title: "5. Negotiation & TEC",
    description: "Enter negotiation and TEC approval details.",
    conditional: true,
    fields: [
      ["negotiationTec", "Negotiation TEC", "text"],
      ["negotiationDate", "Date of Negotiation", "date"],
      ["negotiationNote", "Note by Negotiation Date", "textarea"],
      ["awardTecDate", "Award TEC Date", "date"],
    ],
  },
  {
    title: "6. Award / PO",
    description: "Award and purchase order information.",
    reserved: true,
    fields: [],
  },
  {
    title: "7. Vendor / Commercial",
    description: "Vendor and commercial information.",
    reserved: true,
    fields: [],
  },
  {
    title: "8. Tracking / Remarks",
    description: "Enter additional tracking information and remarks.",
    fields: [["remarks", "Remarks", "textarea"]],
  },
];

/* ---------- formatters ---------- */

export function formatValue(type, value) {
  if (value === null || value === undefined || value === "") return "";

  if (type === "date") {
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime())
      ? String(value)
      : d.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  }

  if (type === "number") {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString("en-IN") : String(value);
  }

  return String(value);
}

export function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}