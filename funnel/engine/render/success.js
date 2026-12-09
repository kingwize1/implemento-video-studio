/**
 * @file `success` step for implemento.ai DFY Smart Funnel —
 * shows order confirmation, automated video production queue status,
 * signed retainer agreement proof, and 1-click JSON/Receipt download for the internal agent.
 */

import { el } from "../dom.js";
import { BOOKING_CONFIG } from "../../../js/booking-config.js";

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildPrintableReceiptHtml(order) {
  const agr = order.retainerAgreement;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>implemento.ai — Order & Agreement Confirmation (${order.orderId})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 760px; margin: 40px auto; padding: 0 24px; color: #171614; line-height: 1.6; }
  h1 { margin-bottom: 4px; }
  .meta { color: #555; font-size: 14px; margin-bottom: 24px; }
  .box { border: 1px solid #ddd; border-radius: 12px; padding: 20px; margin-bottom: 20px; background: #faf9f6; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 8px 0; border-bottom: 1px solid #eee; font-size: 14px; }
  td:first-child { font-weight: 700; width: 220px; color: #444; }
  .sig-img { max-width: 340px; border: 1px solid #ccc; border-radius: 8px; background: #141418; padding: 8px; margin-top: 8px; }
</style>
</head>
<body>
  <h1>implemento.ai — Production Order Confirmation</h1>
  <div class="meta">Order ID: ${order.orderId} · Created: ${order.createdAt}</div>
  <div class="box">
    <table>
      <tr><td>Company</td><td>${order.company?.name || ""} (${order.company?.website || ""})</td></tr>
      <tr><td>Customer</td><td>${order.customer?.name || ""} · ${order.customer?.email || ""}</td></tr>
      <tr><td>Package</td><td>${order.packageTitle} (${order.priceDisplay})</td></tr>
      <tr><td>Target Video Length</td><td>${order.targetDurationSec}s · 1080p 30fps</td></tr>
      <tr><td>Turnaround</td><td>${order.turnaround}</td></tr>
      <tr><td>Payment Method</td><td>${order.cardMethod}</td></tr>
    </table>
  </div>
  ${
    agr
      ? `<div class="box">
          <h3>Digitally Signed Retainer Agreement (${agr.agreementId})</h3>
          <p><strong>1 FREE Custom Explainer (up to ${agr.pilotFreeDurationMaxSec}s) in 48 Hours</strong> + <strong>$10,000/month Weekly Retainer</strong> (1 new 3D explainer video every week / 4 per month, full MP4 ownership, month-to-month cancel anytime).</p>
          <p><strong>Signed By:</strong> ${agr.signerName} (${agr.signerTitle})<br/>
          <strong>Timestamp (UTC):</strong> ${agr.signedAt}<br/>
          <strong>Verification SHA-256:</strong> <code>${agr.sha256}</code></p>
          ${agr.signatureDataUrl ? `<img class="sig-img" src="${agr.signatureDataUrl}" alt="Digital Signature" />` : ""}
        </div>`
      : ""
  }
  <p style="font-size:13px;color:#666;">Questions? Reply directly to darien@implemento.ai</p>
</body>
</html>`;
}

/**
 * @param {any} step
 * @param {import('../controller.js').Controller} ctrl
 * @returns {HTMLElement}
 */
export function renderSuccess(step, ctrl) {
  const lead = ctrl.state.lead || {};
  let storedOrder = null;
  try {
    storedOrder = JSON.parse(localStorage.getItem("implemento:last_order") || "null");
  } catch {}

  const order = storedOrder || {
    orderId: lead.orderId || `ord-${Date.now()}`,
    createdAt: new Date().toISOString(),
    packageTitle: lead.packageTitle || "Custom 3D Explainer Video",
    priceDisplay: lead.priceDisplay || "$2,000",
    targetDurationSec: lead.targetDurationSec || 60,
    turnaround: lead.turnaround || "5 business days",
    cardMethod: lead.cardMethod || "Credit / Debit Card",
    company: { name: lead.company || "Your Company", website: lead.website || "" },
    customer: { name: lead.name || "", email: lead.email || "" },
    retainerAgreement: lead.agreementId && lead.agreementId !== "N/A (One-Time Order)"
      ? { agreementId: lead.agreementId, signerName: lead.signerName, signedAt: lead.signedAt }
      : null,
  };

  const rows = [
    { label: "Order ID", value: order.orderId },
    { label: "Company & Website", value: `${order.company?.name || ""} (${order.company?.website || "N/A"})` },
    { label: "Selected Package", value: `${order.packageTitle} — ${order.priceDisplay}` },
    { label: "Target Length & Delivery", value: `${order.targetDurationSec}s 1080p 3D Explainer · ${order.turnaround}` },
    { label: "Production Pipeline", value: "Queued for Implemento Automated 3D Video Agent ✓" },
  ];
  if (order.retainerAgreement) {
    rows.push({
      label: "Signed Retainer Agreement",
      value: `${order.retainerAgreement.agreementId} · Signed by ${order.retainerAgreement.signerName}`,
    });
  }

  const summaryCard = el(
    "div",
    { class: "llc-summary-card" },
    rows.map((r) =>
      el("div", { class: "llc-summary-row" }, [
        el("span", { class: "llc-summary-label", text: r.label }),
        el("span", { class: "llc-summary-value", text: r.value }),
      ]),
    ),
  );

  const actionRow = el("div", { class: "llc-success-cal-row" }, [
    el("button", {
      type: "button",
      class: "llc-btn-gcal",
      text: "⬇ Download Signed Receipt (.html)",
      onclick: () =>
        downloadTextFile(
          `implemento-${order.orderId}-receipt.html`,
          buildPrintableReceiptHtml(order),
          "text/html;charset=utf-8",
        ),
    }),
    el("button", {
      type: "button",
      class: "llc-btn-ics",
      text: "⬇ Download Agent Order JSON",
      onclick: () =>
        downloadTextFile(
          `${order.orderId}.json`,
          JSON.stringify(order, null, 2),
          "application/json;charset=utf-8",
        ),
    }),
  ]);

  const nextPanel = el("div", { class: "llc-success-hotline" }, [
    el("div", { class: "llc-live-badge" }, [
      el("span", { class: "llc-live-dot", "aria-hidden": "true" }),
      el("span", { text: "AUTOMATED 3D EXPLAINER AGENT · PRODUCTION QUEUED" }),
    ]),
    el("p", {
      class: "llc-success-hotline-text",
      text: `Our internal production agent has received ${order.company?.name || "your company"}'s brief and website (${order.company?.website || "submitted"}). Your custom 1080p 3D product explainer + standalone download page will be delivered to ${order.customer?.email || "your inbox"} within ${order.turnaround}.`,
    }),
    el("div", { class: "llc-success-cal-row", style: "margin-top:14px;" }, [
      el("a", { class: "llc-btn-gcal", href: "../explainers.html", text: "Watch All 200+ Live Samples ↗" }),
      el("a", { class: "llc-btn-ics", href: "mailto:darien@implemento.ai", text: "Email darien@implemento.ai ↗" }),
    ]),
  ]);

  const calEmbedSrc = (() => {
    const base = BOOKING_CONFIG.BOOKING_EMBED_URL || "https://cal.com/implementoai/freevideocall?embed=true&theme=dark&layout=month_view";
    try {
      const u = new URL(base);
      if (order.customer?.name) u.searchParams.set("name", String(order.customer.name));
      if (order.customer?.email) u.searchParams.set("email", String(order.customer.email));
      return u.toString();
    } catch {
      return base;
    }
  })();

  const kickoffCalPanel = el("div", { class: "llc-success-hotline", style: "margin-top:16px;text-align:left;" }, [
    el("div", { class: "imp-panel-kicker", style: "margin-bottom:6px;", text: "OPTIONAL · BOOK YOUR FREE VIDEO KICKOFF CALL" }),
    el("p", {
      class: "llc-success-hotline-text",
      style: "margin-bottom:14px;",
      text: "Want to walk through your product live with Darien before we lock the storyboard? Pick a time right below:",
    }),
    el("div", { class: "imp-cal-iframe-wrap" }, [
      el("iframe", {
        class: "imp-cal-iframe",
        src: calEmbedSrc,
        title: "Book a Free Video Call with implemento.ai",
        loading: "lazy",
        allow: "camera; microphone; fullscreen; payment",
      }),
      el("div", { class: "imp-cal-foot" }, [
        el("span", { text: "Live Cal.com calendar · Instant invite" }),
        el("a", {
          href: BOOKING_CONFIG.BOOKING_URL || "https://cal.com/implementoai/freevideocall",
          target: "_blank",
          rel: "noopener",
          text: "Open in new tab ↗",
        }),
      ]),
    ]),
  ]);

  return el("div", { class: "llc-success-wrap" }, [summaryCard, actionRow, nextPanel, kickoffCalPanel]);
}
