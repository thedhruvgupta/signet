import { Button } from "@heroui/react";
import type { FogReceipt, JobResult, Load } from "../api";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const decisions: Record<string, Record<string, string>> = {
  samples: { contains: "The feature pattern matches", absent: "No feature match found" },
  "sealed-offer": { deal: "The offer meets the artist’s minimum", "no-deal": "The offer falls below the artist’s minimum" },
  "royalty-audit": { underpaid: "The reported amount is below the calculated amount", correct: "The reported amount covers the calculated amount" },
  "split-check": { balanced: "The shares add up to 100%", unbalanced: "The shares do not add up to 100%" },
  "voice-clone": { clone: "The features meet the similarity threshold", human: "The features fall below the similarity threshold" },
  "stream-fraud": { bot: "The input pattern warrants review", human: "The input pattern falls outside the review rule" },
  "radius-clause": { blocked: "The city and date fall inside the supplied restriction", allowed: "The city and date fall outside the supplied restriction" },
  "secret-lineup": { busy: "A proposed date overlaps a supplied hold", free: "No overlap with the supplied holds" },
  "session-proof": { "in-master": "All submitted parts match IDs in the master list", absent: "At least one submitted part is missing from the master list" },
  "bootleg-merch": { bootleg: "The fingerprints are within the image match threshold", official: "The fingerprints are outside the image match threshold" },
  "permission-check": { allowed: "The supplied license IDs match", denied: "The supplied license IDs differ" },
};
const limits: Record<string, string> = {
  "bootleg-merch": "Image similarity is one clue. Review the seller, design, and rights before reporting a listing.",
  "voice-clone": "A feature match does not identify the speaker or establish how the recording was made.",
  "catalog-loan": "This is an estimate from the built-in valuation rule. A lender sets the actual terms.",
  "royalty-audit": "The comparison covers the usage and rates you entered. Reconcile adjustments and taxes in your original statement.",
  "permission-check": "Check the signed contract for media, territory, term, and other scope restrictions.",
  "stream-fraud": "Review the underlying play logs before changing a payout.",
  "sealed-offer": "The local workspace receives both amounts. Each party needs an agreed trusted operator to use this check.",
  "ai-training": "The match only covers the inventory you supplied. Signet cannot inspect a model’s training data.",
  "what-aired": "Check cue IDs and license terms before following up on an unmatched entry.",
  lawsuit: "Use the score to review the underlying musical features. It does not establish infringement.",
};
type ListComparison = { matched: string[]; missing: string[]; added: string[] };
type DateComparison = { conflictingDates: string[]; clearDates: string[] };
type Settlement = {
  grossDollars: number;
  deductibleExpensesDollars: number;
  percentageBasis: "gross" | "net";
  percentageBaseDollars: number;
  versusPercent: number;
  guaranteeDollars: number;
  percentageDollars: number;
  settlementDollars: number;
  advanceDollars: number;
  remainingBalanceDollars: number;
};

function answerText(id: string, value: unknown) {
  if (value && (id === "royalty-audit" || id === "split-check") && typeof value === "object") {
    const status = (value as { status?: string }).status;
    if (status && Object.hasOwn(decisions[id], status)) return decisions[id][status];
  }
  if (typeof value === "string" && Object.hasOwn(decisions[id] ?? {}, value)) return decisions[id][value];
  if (id === "mastering") return `Highest-ranked preset: ${String(value)}`;
  if (id === "ar-pass") return (value as { decision?: string })?.decision === "keep" ? "Score meets the cutoff" : "Score falls below the cutoff";
  if (typeof value === "number") {
    if (id === "lawsuit") return `Feature similarity: ${value} out of 100`;
    const label = id === "catalog-loan" ? "Estimated loan" : id === "tour-settlement" ? "Calculated settlement" : "Matching payment total";
    return `${label}: ${dollars.format(value)}`;
  }
  if (Array.isArray(value)) return value.length ? id === "royalties" ? "Calculated payouts" : `${value.length} matching entries` : "No matching entries";
  if (id === "sync") {
    const result = value as { trackIds?: unknown[]; clearance?: string };
    if (!result?.trackIds?.length) return "No tracks matched the supplied brief";
    return result.clearance === "blocked" ? "Brand restriction flagged" : "Tracks matched the supplied brief";
  }
  return "Check complete";
}

export function ResultDownload({ id, title, result, execution, context }: {
  id: string;
  title: string;
  result: unknown;
  execution?: FogReceipt;
  context?: Record<string, unknown>;
}) {
  function download() {
    const data = { check: id, title, result, referenceAgreed: true, execution: execution ?? { backend: "local" }, context };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `signet-${id}-result.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <Button className="case-export" variant="secondary" size="sm" type="button" onPress={download}>Download result</Button>;
}

function ResultLists({ groups }: { groups: { label: string; values: string[] }[] }) {
  return <dl className="case-breakdown">
    {groups.map(({ label, values }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{values.length ? <ul className="list-disc ps-4">{values.map(value => <li key={value}>{value}</li>)}</ul> : "None"}</dd>
    </div>)}
  </dl>;
}

function SettlementDetails({ settlement }: { settlement: Settlement }) {
  const basis = settlement.percentageBasis === "net" ? "Net used for percentage" : "Gross used for percentage";
  const rows = [
    { label: "Gross receipts", amount: settlement.grossDollars },
    { label: "Agreed expenses", amount: settlement.deductibleExpensesDollars },
    { label: basis, amount: settlement.percentageBaseDollars },
    { label: `Artist’s ${settlement.versusPercent}% share`, amount: settlement.percentageDollars },
    { label: "Guarantee", amount: settlement.guaranteeDollars },
    { label: "Artist settlement", amount: settlement.settlementDollars },
    { label: "Advance already paid", amount: settlement.advanceDollars },
  ];
  return <dl className="case-breakdown">
    {rows.map(({ label, amount }) => <div key={label}><dt>{label}</dt><dd>{dollars.format(amount)}</dd></div>)}
  </dl>;
}

export function caseAnswer(load: Load<JobResult>) {
  if (load.status !== "ready") return {};
  const { id, sealed } = load.value;
  const entries = Array.isArray(sealed) ? sealed : id === "sync" ? (sealed as { trackIds?: unknown[] })?.trackIds : undefined;
  const audit = id === "royalty-audit" ? sealed as { statementDollars?: number; expectedDollars?: number; shortfallDollars?: number } : undefined;
  const shares = id === "split-check" ? sealed as { totalPercent?: number } : undefined;
  const comparison = id === "live-debut" || id === "what-aired" ? sealed as ListComparison : undefined;
  const dates = id === "secret-lineup" ? sealed as DateComparison : undefined;
  const settlement = id === "tour-settlement" ? sealed as Settlement : undefined;
  let answer = answerText(id, sealed);
  if (comparison?.matched) {
    const { matched, missing, added } = comparison;
    answer = id === "live-debut" ? `${matched.length} matched, ${missing.length} missing, ${added.length} added`
      : `${matched.length} matched, ${missing.length + added.length} to review`;
  }
  if (dates?.conflictingDates) {
    answer = `${dates.conflictingDates.length} with conflicts, ${dates.clearDates.length} clear in the supplied calendar`;
  }
  if (typeof settlement?.remainingBalanceDollars === "number") {
    const balance = settlement.remainingBalanceDollars;
    answer = balance < 0 ? `Advance exceeds settlement by ${dollars.format(-balance)}` : `${dollars.format(balance)} due to the artist`;
  }
  return {
    answer,
    detail: <div className="case-result-lines">
      {entries && entries.length > 0 && <ul>
        {entries.map((entry, index) => {
          const payout = entry as { id: string; dollars: number };
          return <li key={index}>{id === "royalties" ? `${payout.id}: ${dollars.format(payout.dollars)}` : String(entry)}</li>;
        })}
      </ul>}
      {typeof audit?.expectedDollars === "number" && typeof audit.statementDollars === "number"
        && typeof audit.shortfallDollars === "number" && <dl className="case-breakdown">
          <div><dt>Reported</dt><dd>{dollars.format(audit.statementDollars)}</dd></div>
          <div><dt>Calculated</dt><dd>{dollars.format(audit.expectedDollars)}</dd></div>
          <div><dt>Shortfall</dt><dd>{dollars.format(audit.shortfallDollars)}</dd></div>
        </dl>}
      {typeof shares?.totalPercent === "number" && <p>Total share: {shares.totalPercent}%.</p>}
      {comparison?.matched && <ResultLists groups={[
        { label: id === "live-debut" ? "Matched" : "Licensed and aired", values: comparison.matched },
        { label: id === "live-debut" ? "Missing" : "Only on the licensed cue list", values: comparison.missing },
        { label: id === "live-debut" ? "Added" : "Only on the aired cue sheet", values: comparison.added },
      ]} />}
      {dates?.conflictingDates && <ResultLists groups={[
        { label: "Conflicts", values: dates.conflictingDates },
        { label: "Proposed dates without a recorded conflict", values: dates.clearDates },
      ]} />}
      {typeof settlement?.remainingBalanceDollars === "number" && <SettlementDetails settlement={settlement} />}
      {limits[id] && <p>{limits[id]}</p>}
      <ResultDownload id={id} title={load.value.title} result={sealed} execution={load.execution} />
    </div>,
  };
}
