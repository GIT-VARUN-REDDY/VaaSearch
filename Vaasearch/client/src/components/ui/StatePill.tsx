import { stateLabel } from "../../utils/format";

const TONE: Record<string, string> = {
  confirmed: "ok", active: "ok", completed: "ok", published: "ok", accepted: "ok", responded: "ok", processed: "ok",
  pending: "warn", payment_pending: "warn", pending_review: "warn", open: "warn", countered: "warn",
  cancelled: "bad", rejected: "bad", suspended: "bad", withdrawn: "bad", failed: "bad",
  refunded: "info", draft: "info", closed: "info",
};

export default function StatePill({ state }: { state: string }) {
  return <span className={`pill ${TONE[state] ?? ""}`}>{stateLabel(state)}</span>;
}
