/**
 * @file Lead + Order sinks for implemento.ai Smart Funnel —
 * forwards captured company briefs & signed DFY orders to FormSubmit (darien@implemento.ai)
 * or custom internal auto-video production agent webhook.
 */

import { hasPreviewFlag } from "./dom.js";

function getUtmParams() {
  if (typeof location === "undefined" || !location.search) return {};
  try {
    const params = new URLSearchParams(location.search);
    const utm = {};
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref"]) {
      const val = params.get(key);
      if (val) utm[key] = val;
    }
    return utm;
  } catch {
    return {};
  }
}

function formatList(val) {
  if (Array.isArray(val)) return val.join(", ");
  if (val == null) return "";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function buildFormSubmitPayload(lead, answers, ctx, utm) {
  const isOrder = Boolean(ctx.meta?.booked || lead.packageId);
  const company = String(lead.company || lead.name || "New Company");
  const website = String(lead.website || "");
  const pkg = String(lead.bookingDisplay || "Completing Package Selection");

  const subject = isOrder
    ? `🎬 DFY 3D Explainer Order — ${company} (${pkg}) | implemento.ai`
    : `🔥 New 3D Explainer Funnel Lead — ${company} (${website}) | implemento.ai`;

  const payload = {
    _subject: subject,
    _template: "table",
    _captcha: "false",
    Stage: isOrder ? `Order Submitted — ${pkg}` : "Company Brief Submitted (Viewing Offers)",
    "Order ID": String(lead.orderId || "Pending"),
    "Buyer Name": String(lead.name || ""),
    "Company Name": company,
    "Company Website": website,
    "Work Email": String(lead.email || lead.billingEmail || ""),
    "Phone": String(lead.phone || ""),
    "Selected Package": pkg,
    "Target Video Duration (s)": String(lead.targetDurationSec || "Pending"),
    "Turnaround": String(lead.turnaround || "Pending"),
    "Card Type": String(lead.cardMethod || "Pending"),
    "Retainer Agreement ID": String(lead.agreementId || "N/A"),
    "Authorized Signer": String(lead.signerName || ""),
    "Signed At (UTC)": String(lead.signedAt || ""),
    "Primary Video Goal": formatList(answers.video_goal),
    "Industry": formatList(answers.industry),
    "Conversion Bottlenecks": formatList(answers.bottlenecks),
    "Turnaround Preference": formatList(answers.turnaround_pref),
    "Product Pain & Features Notes": String(lead.product_notes || ""),
    "UTM Attribution": Object.keys(utm).length ? JSON.stringify(utm) : "Direct",
    "Funnel URL": typeof location !== "undefined" ? location.href : "https://implemento.ai/funnel/",
  };

  if (lead.email || lead.billingEmail) {
    payload._replyto = String(lead.email || lead.billingEmail);
  }
  return payload;
}

export async function submitLead(lead, answers, ctx = {}) {
  const isPreview = Boolean(
    ctx.meta?.preview ||
    ctx.meta?.isPreview ||
    (typeof window !== "undefined" && hasPreviewFlag(window.location.search)),
  );
  const endpoint = ctx.endpoint || "";
  if (!endpoint) return false;

  const utm = getUtmParams();
  const isFormSubmit = /formsubmit\.co\/ajax\//i.test(endpoint);

  const body = isFormSubmit
    ? buildFormSubmitPayload(lead, answers, ctx, utm)
    : {
        funnelId: ctx.funnelId,
        sessionId: ctx.sessionId,
        lead,
        answers,
        preview: isPreview,
        meta: {
          url: typeof location !== "undefined" ? location.href : undefined,
          utm,
          ...ctx.meta,
        },
        ts: Date.now(),
      };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function trackEvent() {}
