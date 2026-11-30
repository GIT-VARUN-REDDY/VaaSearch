import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { post } from "../../services/api";

interface Initiated { orderId: string; amountMinor: number; currency: string; mode: "demo" | "live"; keyId: string | null; bookingRef: string }
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void } } }

function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/**
 * The browser NEVER marks anything paid. It starts an order, then opens the provider checkout (live) or asks the
 * server to run a signed demo event (demo). The booking changes only when the server's webhook handler says so.
 */
export default function PayButton({ bookingId }: { bookingId: string }) {
  const qc = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["bookings"] });

  const pay = useMutation({
    mutationFn: async () => {
      const o = await post<Initiated>("/payments/initiate", { bookingId });
      if (o.mode === "live") {
        if (!(await loadCheckout()) || !window.Razorpay || !o.keyId) throw new Error("Could not load the payment window. Try again.");
        new window.Razorpay({
          key: o.keyId, order_id: o.orderId, amount: o.amountMinor, currency: o.currency, name: "Nivaas",
          handler: () => { setNote("Payment submitted. Waiting for the provider to confirm…"); setTimeout(refresh, 3000); },
        }).open();
        return;
      }
      setNote("Demo mode: no real money moves. Sending a simulated, signed payment event…");
      await post("/payments/demo/simulate", { bookingId, event: "payment.captured" });
      refresh();
    },
  });

  return (
    <div className="stack" style={{ gap: "0.35rem", justifyItems: "end" }}>
      <button onClick={() => pay.mutate()} disabled={pay.isPending} className="btn btn-success btn-sm" data-magnetic>{pay.isPending ? "Processing…" : "Pay now"}</button>
      {note && <p className="small muted" style={{ maxWidth: "16rem", textAlign: "right" }}>{note}</p>}
      {pay.isError && <p role="alert" className="form-error">{pay.error.message}</p>}
    </div>
  );
}
