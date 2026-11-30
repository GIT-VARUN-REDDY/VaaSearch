import crypto from "node:crypto";
import { env, integrations } from "../../config/env.js";
import { AppError } from "../../utils/errors.js";

/** Replaceable payment gateway boundary. Everything else talks to this interface only. */
export interface PaymentProvider {
  readonly name: string;
  readonly mode: "demo" | "live";
  createOrder(i: { amountMinor: number; currency: string; receipt: string }): Promise<{ orderId: string }>;
  refund(i: { paymentId: string; amountMinor: number }): Promise<{ refundId: string }>;
  webhookSecret(): string;
  /** Public key id for the browser checkout (never the secret). */
  publicKey(): string | null;
}

/** DEMO ONLY: no money moves. Payment "success" still goes through the signed-webhook path. */
class DemoProvider implements PaymentProvider {
  readonly name = "demo";
  readonly mode = "demo" as const;
  async createOrder() { return { orderId: "demo_order_" + crypto.randomBytes(8).toString("hex") }; }
  async refund() { return { refundId: "demo_rfnd_" + crypto.randomBytes(8).toString("hex") }; }
  webhookSecret() { return crypto.createHash("sha256").update(env.JWT_ACCESS_SECRET + ":demo-webhook").digest("hex"); }
  publicKey() { return null; }
}

/** Razorpay REST adapter. WRITTEN FROM THE PUBLIC API DOCS AND NEVER TESTED against a live account. */
class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay";
  readonly mode = "live" as const;
  private auth() {
    return "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
  }
  private async call<T>(path: string, body: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`https://api.razorpay.com/v1${path}`, {
        method: "POST",
        headers: { Authorization: this.auth(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new AppError(502, "PROVIDER_UNREACHABLE", "Payment provider is unreachable. Try again shortly.");
    }
    if (!res.ok) throw new AppError(502, "PROVIDER_ERROR", "Payment provider rejected the request");
    return (await res.json()) as T;
  }
  async createOrder(i: { amountMinor: number; currency: string; receipt: string }) {
    const r = await this.call<{ id: string }>("/orders", { amount: i.amountMinor, currency: i.currency, receipt: i.receipt });
    return { orderId: r.id };
  }
  async refund(i: { paymentId: string; amountMinor: number }) {
    const r = await this.call<{ id: string }>(`/payments/${i.paymentId}/refund`, { amount: i.amountMinor });
    return { refundId: r.id };
  }
  webhookSecret() { return env.RAZORPAY_WEBHOOK_SECRET ?? ""; }
  publicKey() { return env.RAZORPAY_KEY_ID ?? null; }
}

const demo = new DemoProvider();
const razorpay = new RazorpayProvider();
export const getProvider = (): PaymentProvider => (integrations.payments ? razorpay : demo);
