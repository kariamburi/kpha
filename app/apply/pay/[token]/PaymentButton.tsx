"use client";
import { useState } from "react";
export default function PaymentButton({ paymentToken }: { paymentToken: string }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function pay() {
        setBusy(true); setError("");
        try {
            const response = await fetch("/api/paystack/initialize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentToken }) });
            const data = await response.json();
            if (!response.ok || !data.ok) throw new Error(data.error || "Payment initialization failed.");
            window.location.assign(data.authorizationUrl);
        } catch (err) { setError(err instanceof Error ? err.message : "Payment failed."); setBusy(false); }
    }
    return <div className="mt-6"><button disabled={busy} onClick={pay} className="rounded-xl bg-red-700 px-6 py-3 font-bold text-white disabled:opacity-50">{busy ? "Connecting to Paystack..." : "Pay Securely"}</button>{error && <p className="mt-3 text-red-700">{error}</p>}</div>;
}
