import { useState } from "react";
import { downloadOrder } from "../orders/export";
import type { OrderSnapshot } from "../orders/session";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const indiaDateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

export function OrderPanel({ order, feedback, canConfirm, onConfirm, onNewOrder }: {
  order: OrderSnapshot;
  feedback: string;
  canConfirm: boolean;
  onConfirm: (reviewId: number) => void;
  onNewOrder: () => void;
}) {
  const { reviewId, confirmation } = order;
  const confirmed = order.status === "confirmed";
  const [downloadError, setDownloadError] = useState("");

  function download(format: "pdf" | "csv") {
    try {
      downloadOrder(order, format);
      setDownloadError("");
    } catch {
      setDownloadError("The download could not be prepared. Please try again.");
    }
  }

  return (
    <section className="surface order-panel" aria-labelledby="order-title">
      <header className="order-heading">
        <h2 id="order-title">Live order</h2>
        <span className={confirmed ? "order-status confirmed" : "order-status"}>{confirmed ? "Confirmed" : "Draft"}</span>
      </header>
      <p className="muted mt-1 text-sm">Prices and stock are synthetic demo data.</p>

      {confirmation && (
        <div className="order-reference">
          <p className="break-all font-semibold">{confirmation.reference}</p>
          <time dateTime={confirmation.confirmedAt}>{indiaDateTime.format(new Date(confirmation.confirmedAt))} IST</time>
        </div>
      )}

      {order.items.length ? (
        <ul className="order-lines" aria-label="Order items">
          {order.items.map((item) => (
            <li className="order-line" key={item.sku}>
              <div className="order-product">
                <div className="font-semibold">{item.name}</div>
                <div className="muted text-xs">{item.brand} · {item.pack}</div>
                <div className="muted text-xs">{item.sku}</div>
              </div>
              <dl className="order-numbers">
                <div><dt>Qty</dt><dd>{item.quantity}</dd></div>
                <div><dt>Unit price</dt><dd>{rupees.format(item.unitPricePaise / 100)}</dd></div>
                <div><dt>Line total</dt><dd className="font-semibold">{rupees.format(item.lineTotalPaise / 100)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-order">
          <p className="font-semibold">Your order is empty</p>
          <p className="muted text-sm">Ask the agent to add a product and pack size.</p>
        </div>
      )}

      <div className="order-total">
        <span>Order total</span>
        <span>{rupees.format(order.totalPaise / 100)}</span>
      </div>
      <p className="order-feedback" role="status">{feedback}</p>

      {canConfirm && reviewId !== null && (
        <button className="primary-button" type="button" onClick={() => onConfirm(reviewId)}>
          Confirm demo order
        </button>
      )}
      {confirmed && (
        <>
          <div className="order-actions">
            <button className="primary-button" type="button" onClick={() => download("pdf")}>Download PDF</button>
            <button className="secondary-button" type="button" onClick={() => download("csv")}>Download CSV</button>
          </div>
          <p className="muted mt-3 text-xs">Demo order only. Not a GST invoice or proof of payment.</p>
          {downloadError && <p className="session-error" role="alert">{downloadError}</p>}
        </>
      )}
      {order.items.length > 0 && (
        <button className="secondary-button mt-4" type="button" onClick={() => {
          setDownloadError("");
          onNewOrder();
        }}>Start new order</button>
      )}
    </section>
  );
}
