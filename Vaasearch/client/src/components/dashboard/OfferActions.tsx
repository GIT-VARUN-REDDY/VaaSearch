import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { post } from "../../services/api";

/** Accept / reject / counter on the side whose turn it is. The server enforces turn order; this just offers the buttons. */
export default function OfferActions({ id, canWithdraw = false, myTurn = true }: { id: string; canWithdraw?: boolean; myTurn?: boolean }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const act = useMutation({
    mutationFn: (b: { action: string; amount?: number }) => post(`/offers/${id}/act`, b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["offers"] }),
  });
  const busy = act.isPending;
  return (
    <div className="stack" style={{ gap: "0.4rem" }}>
      <div className="row">
        {myTurn && <button className="btn btn-success btn-sm" disabled={busy} onClick={() => act.mutate({ action: "accept" })}>Accept</button>}
        {myTurn && <button className="btn btn-text btn-sm" disabled={busy} onClick={() => act.mutate({ action: "reject" })}>Reject</button>}
        {canWithdraw && <button className="btn btn-text btn-sm" disabled={busy} onClick={() => act.mutate({ action: "withdraw" })}>Withdraw</button>}
      </div>
      {myTurn && <form className="row" onSubmit={(e) => { e.preventDefault(); const n = Number(amount); if (n > 0) { act.mutate({ action: "counter", amount: n }); setAmount(""); } }}>
        <input aria-label="Counter amount in rupees" className="input" style={{ width: "9rem", padding: "0.45rem 0.8rem" }} inputMode="numeric" placeholder="Counter ₹" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
        <button className="btn btn-ghost btn-sm" disabled={busy || !amount}>Counter</button>
      </form>}
      {act.isError && <p role="alert" className="form-error">{act.error.message}</p>}
    </div>
  );
}
