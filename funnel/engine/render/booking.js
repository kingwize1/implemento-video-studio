/**
 * @file `booking` step — embeds the live Cal.com booking calendar iframe
 * (https://cal.com/implementoai/freevideocall) cleanly inside the OpenFunnel design,
 * pre-filling the lead's name and email from earlier funnel steps.
 */

import { el } from "../dom.js";
import { BOOKING_CONFIG } from "../../../js/booking-config.js";

function buildCalEmbedUrl(lead = {}) {
  const base = BOOKING_CONFIG.BOOKING_EMBED_URL || "https://cal.com/implementoai/freevideocall?embed=true&theme=dark&layout=month_view";
  try {
    const u = new URL(base);
    if (lead.name) u.searchParams.set("name", String(lead.name));
    if (lead.email || lead.billingEmail) u.searchParams.set("email", String(lead.email || lead.billingEmail));
    return u.toString();
  } catch {
    return base;
  }
}

/**
 * @param {any} step
 * @param {import('../controller.js').Controller} ctrl
 * @returns {HTMLElement}
 */
export function renderBooking(step, ctrl) {
  const lead = ctrl.state.lead || {};
  const embedSrc = buildCalEmbedUrl(lead);
  const directUrl = BOOKING_CONFIG.BOOKING_URL || "https://cal.com/implementoai/freevideocall";

  const frameBox = el("div", { class: "imp-cal-iframe-wrap" }, [
    el("iframe", {
      class: "imp-cal-iframe",
      src: embedSrc,
      title: "Book a Free Video Call with implemento.ai",
      loading: "lazy",
      allow: "camera; microphone; fullscreen; payment",
    }),
    el("div", { class: "imp-cal-foot" }, [
      el("span", { text: "Live Cal.com calendar · Instant invite & video call link" }),
      el("a", { href: directUrl, target: "_blank", rel: "noopener", text: "Open calendar in new tab ↗" }),
    ]),
  ]);

  const continueBtn = el("button", {
    type: "button",
    class: "imp-submit-order-btn",
    style: "margin-top:16px;",
    text: step.confirmLabel || "I've Booked My Call — Continue →",
    onclick: () => {
      ctrl.bookSlot({
        bookingMode: "cal_com_iframe",
        bookingDisplay: "Booked via Cal.com (implementoai/freevideocall)",
      });
    },
  });

  return el("div", { class: "imp-checkout-wrap" }, [frameBox, continueBtn]);
}
