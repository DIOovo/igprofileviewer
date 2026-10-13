"use client";

import { useCallback, useEffect, useState } from "react";

interface TestOrder {
  id: number;
  intentId: string;
  orderMerchantExternalId: string;
  buyerIdentity: string;
  buyerEmail: string | null;
  amount: string;
  currency: string;
  waffoOrderId: string | null;
  webhookEventId: string | null;
  webhookEventType: string | null;
  status: string;
  createdAt: string;
  processedAt: string | null;
}

function generateIntentId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function WaffoTestClient() {
  const [orders, setOrders] = useState<TestOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/internal/waffo-test/orders");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.code ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      setOrders(data.orders ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const createCheckout = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/internal/waffo-test/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intentId: generateIntentId() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.code ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.checkoutUrl) {
        window.open(data.checkoutUrl, "_blank");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <button
          type="button"
          onClick={createCheckout}
          disabled={creating}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {creating ? "Creating..." : "Create ¥1 Test Checkout"}
        </button>
        <p className="mt-2 text-xs text-slate-500">
          Opens Waffo checkout in a new tab. Complete the payment to test the full flow.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Test Orders</h2>
          <button
            type="button"
            onClick={fetchOrders}
            disabled={loading}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
        {orders.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            No test orders yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Waffo Order</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Amount</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Status</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Event</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-slate-700">
                      {order.waffoOrderId ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-700">
                      {order.currency} {order.amount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        order.status === "processed"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-600">
                      {order.webhookEventType ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
