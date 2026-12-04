/**
 * @file `offer_checkout` step — 3-package Done-For-You 3D Explainer selector
 * ($1,250 30s | $2,000 60s | Free up to 5-min in 48h + Digitally Signed $10,000/mo Retainer & Card on File).
 * Dispatches complete structured JSON order + e-signature record to the internal automated video agent.
 */

import { el } from "../dom.js";
import { BOOKING_CONFIG } from "../../../js/booking-config.js";

const PACKAGES = [
  {
    id: "diy_agent_129",
    badge: "SELF-SERVE STUDIO",
    title: "Implemento Agent DIY Plan",
    priceLabel: "$129/mo",
    cadence: "Monthly · Credit / Debit Card",
    durationTargetSec: 60,
    turnaround: "Instant platform access",
    requiresSignature: false,
    stripeKey: "DIY_STRIPE_URL",
    ctaText: "Start DIY Agent Platform — $129/mo (Card) →",
    bullets: [
      "Full access to Implemento Studio storyboard & AI Production Chat",
      "Programmatic 3D explainer chat workflows & scene locking",
      "1080p MP4 exports with neural VO, music & captions",
      "Pay by credit or debit card · Cancel anytime",
    ],
  },
  {
    id: "dfy_30s",
    badge: "FAST LAUNCH",
    title: "1× 30-Second 3D Explainer",
    priceLabel: "$1,250",
    cadence: "One-time · Credit / Debit Card",
    durationTargetSec: 30,
    turnaround: "5 business days",
    requiresSignature: false,
    stripeKey: "DFY_30S_STRIPE_URL",
    ctaText: "Order 30-Second Video — $1,250 →",
    bullets: [
      "Tight 30s hook + real product demo + clear CTA",
      "Custom 3D/UI motion at 1080p 30fps",
      "Neural studio voiceover + original -14 LUFS score",
      "Standalone fullscreen player page + raw MP4 ownership",
    ],
  },
  {
    id: "dfy_60s",
    badge: "FLAGSHIP DEMO",
    title: "1× 60-Second 3D Explainer",
    priceLabel: "$2,000",
    cadence: "One-time · Credit / Debit Card",
    durationTargetSec: 60,
    turnaround: "5 business days",
    requiresSignature: false,
    stripeKey: "DFY_60S_STRIPE_URL",
    ctaText: "Order 60-Second Video — $2,000 →",
    bullets: [
      "Full 6-scene product demo (problem → 3 features → CTA)",
      "Human product guide + custom UI animations",
      "Broadcast voiceover, synced captions & sound design",
      "Standalone fullscreen player page + raw MP4 ownership",
    ],
  },
  {
    id: "retainer_free_5m",
    badge: "🔥 MOST POPULAR · 48-HOUR PILOT",
    title: "1 FREE Explainer (Up to 5 Min) in 48 Hours",
    priceLabel: "FREE Pilot",
    cadence: "Starts $10,000/mo Retainer · E-Sign + Card on File",
    durationTargetSec: 180,
    maxDurationSec: 300,
    turnaround: "48 hours (Rush Priority)",
    requiresSignature: true,
    stripeKey: "DFY_RETAINER_STRIPE_URL",
    ctaText: "Sign Retainer & Start 48-Hour Free Video ($10k/mo) →",
    bullets: [
      "1 FREE custom explainer video up to 5 minutes delivered in 48 hours",
      "Then 1 new custom 3D explainer every single week (4/month)",
      "Digitally sign the $10,000/mo retainer agreement + card on file below",
      "Month-to-month · Full commercial ownership of every MP4",
    ],
  },
];

async function sha256Hex(str) {
  try {
    const buf = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return "sig-" + Date.now().toString(16);
  }
}

/**
 * @param {any} step
 * @param {import('../controller.js').Controller} ctrl
 * @returns {HTMLElement}
 */
export function renderOfferCheckout(step, ctrl) {
  const lead = ctrl.state.lead || {};
  const answers = ctrl.state.answers || {};
  const company = String(lead.company || "Your Company");
  const website = String(lead.website || "");
  const buyerName = String(lead.name || "");
  const buyerEmail = String(lead.email || "");

  const pref = String(answers.turnaround_pref || "").toLowerCase();
  let selectedPkg = PACKAGES[3]; // Default to 48h Free Pilot + $10k Retainer
  if (pref.includes("diy")) selectedPkg = PACKAGES[0];
  else if (pref.includes("30-second")) selectedPkg = PACKAGES[1];
  else if (pref.includes("60-second")) selectedPkg = PACKAGES[2];
  let hasDrawnSig = false;
  const agreementId = `IMP-RET-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

  const root = el("div", { class: "imp-checkout-wrap" });

  // 1. Package Cards Grid
  const pkgGrid = el("div", { class: "imp-pkg-grid" });
  const cardButtons = [];

  // 2. Dynamic Retainer Digital E-Sign & Card-on-File Section
  const esignPanel = el("div", { class: "imp-esign-panel" });
  const cardAuthPanel = el("div", { class: "imp-card-panel" });
  const errorBox = el("div", { class: "imp-checkout-err", style: "display:none;" });
  const submitBtn = el("button", {
    type: "button",
    class: "imp-submit-order-btn",
    text: selectedPkg.ctaText,
  });

  function syncUI() {
    cardButtons.forEach(({ pkg, node }) => {
      node.classList.toggle("is-selected", pkg.id === selectedPkg.id);
    });
    esignPanel.style.display = selectedPkg.requiresSignature ? "block" : "none";
    submitBtn.textContent = selectedPkg.ctaText;
    errorBox.style.display = "none";
  }

  PACKAGES.forEach((pkg) => {
    const card = el(
      "div",
      {
        class: `imp-pkg-card${pkg.requiresSignature ? " is-featured" : ""}${pkg.id === selectedPkg.id ? " is-selected" : ""}`,
        role: "button",
        tabindex: "0",
        onclick: () => {
          selectedPkg = pkg;
          syncUI();
        },
        onkeydown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectedPkg = pkg;
            syncUI();
          }
        },
      },
      [
        el("div", { class: "imp-pkg-badge", text: pkg.badge }),
        el("div", { class: "imp-pkg-title", text: pkg.title }),
        el("div", { class: "imp-pkg-price", text: pkg.priceLabel }),
        el("div", { class: "imp-pkg-cadence", text: pkg.cadence }),
        el(
          "ul",
          { class: "imp-pkg-list" },
          pkg.bullets.map((b) => el("li", { text: `✓ ${b}` })),
        ),
        el("div", {
          class: "imp-pkg-select-pill",
          text: pkg.id === selectedPkg.id ? "Selected ✓" : "Select Package",
        }),
      ],
    );
    cardButtons.push({ pkg, node: card });
    pkgGrid.appendChild(card);
  });

  // Update "Selected ✓" pill labels when switching
  const origSync = syncUI;
  function syncAll() {
    origSync();
    cardButtons.forEach(({ pkg, node }) => {
      const pill = node.querySelector(".imp-pkg-select-pill");
      if (pill) pill.textContent = pkg.id === selectedPkg.id ? "Selected ✓" : "Select Package";
    });
  }
  cardButtons.forEach(({ pkg, node }) => {
    node.onclick = () => {
      selectedPkg = pkg;
      syncAll();
    };
  });

  // Build Digital Retainer Agreement + Canvas Signature Pad
  const todayStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const agreementScroll = el("div", { class: "imp-agreement-box" }, [
    el("div", { class: "imp-agreement-hdr", text: `IMPLEMENTO.AI — MONTHLY 3D EXPLAINER RETAINER AGREEMENT (${agreementId})` }),
    el("p", {
      text: `Effective Date: ${todayStr}. This Monthly Retainer Agreement ("Agreement") is entered into between implemento.ai ("Provider") and ${company} ("Client", website: ${website || "provided at intake"}).`,
    }),
    el("p", {
      text: `1. 48-Hour Free Pilot Deliverable: Upon execution of this Agreement and placement of a valid payment card on file, Provider will produce and deliver one (1) complimentary custom 1080p 3D product explainer video of up to five (5) minutes in length within forty-eight (48) hours of complete intake submission.`,
    }),
    el("p", {
      text: `2. Monthly Retainer & Weekly Cadence: Client agrees to the Monthly Retainer fee of $10,000.00 USD per month, commencing upon authorization to start production, covering one (1) new custom 3D product explainer video per week (4 videos per month), including research, scripting, 3D/UI animation, voiceover, broadcast audio mastering (-14 LUFS), captions, standalone player page, and full commercial MP4 ownership.`,
    }),
    el("p", {
      text: `3. Payment Authorization & Cancellation: Client authorizes Provider to maintain a valid credit or debit card on file via Stripe for recurring monthly billing of $10,000.00 USD. This Agreement is month-to-month; Client may pause or cancel prior to the next billing cycle via written notice to darien@implemento.ai.`,
    }),
    el("p", {
      text: `4. Intellectual Property: Upon payment, Client receives 100% worldwide commercial rights to all delivered MP4 explainer videos.`,
    }),
  ]);

  const sigNameInput = el("input", {
    type: "text",
    class: "imp-input",
    placeholder: "Type your full legal name",
    value: buyerName,
  });
  const sigTitleInput = el("input", {
    type: "text",
    class: "imp-input",
    placeholder: "Title (e.g. Founder, CEO, VP Marketing)",
  });
  const pilotLenSelect = el("select", { class: "imp-input" }, [
    el("option", { value: "60", text: "60 seconds (Crisp flagship demo)" }),
    el("option", { value: "120", text: "2 minutes (Deep product walkthrough)" }),
    el("option", { value: "180", text: "3 minutes (Full platform + use-cases)", selected: true }),
    el("option", { value: "300", text: "Up to 5 minutes (Complete executive demo)" }),
  ]);

  // HTML5 Signature Canvas
  const canvas = el("canvas", {
    class: "imp-sig-canvas",
    width: 560,
    height: 130,
  });
  const ctx2d = canvas.getContext("2d");
  ctx2d.strokeStyle = "#10b981";
  ctx2d.lineWidth = 2.6;
  ctx2d.lineCap = "round";
  ctx2d.lineJoin = "round";

  let drawing = false;
  function getCanvasPos(ev) {
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    return { x: (ev.clientX - r.left) * scaleX, y: (ev.clientY - r.top) * scaleY };
  }
  canvas.addEventListener("pointerdown", (ev) => {
    drawing = true;
    hasDrawnSig = true;
    canvas.setPointerCapture(ev.pointerId);
    const p = getCanvasPos(ev);
    ctx2d.beginPath();
    ctx2d.moveTo(p.x, p.y);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!drawing) return;
    const p = getCanvasPos(ev);
    ctx2d.lineTo(p.x, p.y);
    ctx2d.stroke();
  });
  canvas.addEventListener("pointerup", () => { drawing = false; });
  canvas.addEventListener("pointercancel", () => { drawing = false; });

  const clearSigBtn = el("button", {
    type: "button",
    class: "imp-clear-sig",
    text: "Clear Signature",
    onclick: () => {
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      hasDrawnSig = false;
    },
  });

  const esignAgreeChk = el("input", { type: "checkbox", id: "impEsignChk" });
  const esignAgreeLabel = el("label", { class: "imp-chk-row", for: "impEsignChk" }, [
    esignAgreeChk,
    el("span", {
      text: `I electronically sign this $10,000/month Retainer Agreement on behalf of ${company} under the U.S. ESIGN Act, authorize a card on file to start, and request my FREE custom explainer video (up to 5 minutes) delivered within 48 hours.`,
    }),
  ]);

  esignPanel.appendChild(el("div", { class: "imp-panel-kicker", text: "DIGITAL RETAINER AGREEMENT & E-SIGNATURE" }));
  esignPanel.appendChild(agreementScroll);
  esignPanel.appendChild(
    el("div", { class: "imp-esign-fields" }, [
      el("div", { class: "imp-field" }, [el("label", { text: "Authorized Signer Full Name *" }), sigNameInput]),
      el("div", { class: "imp-field" }, [el("label", { text: "Signer Title *" }), sigTitleInput]),
      el("div", { class: "imp-field" }, [el("label", { text: "48-Hour Free Video Target Length" }), pilotLenSelect]),
    ]),
  );
  esignPanel.appendChild(
    el("div", { class: "imp-sig-wrap" }, [
      el("div", { class: "imp-sig-top" }, [
        el("span", { text: "Draw Your Signature Below (Mouse or Finger) *" }),
        clearSigBtn,
      ]),
      canvas,
    ]),
  );
  esignPanel.appendChild(esignAgreeLabel);

  // Build Card-on-File / Payment Authorization Panel (PCI-safe Stripe handoff)
  const cardMethodSelect = el("select", { class: "imp-input" }, [
    el("option", { value: "Credit Card (Visa / Mastercard / Amex)" , text: "Credit Card (Visa / Mastercard / Amex)" }),
    el("option", { value: "Debit Card", text: "Debit Card" }),
  ]);
  const billingEmailInput = el("input", {
    type: "email",
    class: "imp-input",
    placeholder: "billing@company.com",
    value: buyerEmail,
  });
  const cardAuthChk = el("input", { type: "checkbox", id: "impCardChk", checked: true });

  cardAuthPanel.appendChild(el("div", { class: "imp-panel-kicker", text: "CREDIT / DEBIT CARD CHECKOUT & AUTO-PRODUCTION TRIGGER" }));
  cardAuthPanel.appendChild(
    el("div", { class: "imp-esign-fields two-col" }, [
      el("div", { class: "imp-field" }, [el("label", { text: "Card Type" }), cardMethodSelect]),
      el("div", { class: "imp-field" }, [el("label", { text: "Billing Email (Stripe Receipt & Live Video Link)" }), billingEmailInput]),
    ]),
  );
  cardAuthPanel.appendChild(
    el("label", { class: "imp-chk-row", for: "impCardChk" }, [
      cardAuthChk,
      el("span", {
        text: "Proceed with secure Stripe Credit/Debit Card checkout (or card on file for the $10k/mo retainer) and immediately queue our internal AI video production agent to build our custom 3D explainer.",
      }),
    ]),
  );

  // Submit Handler -> Validates -> Dispatches to Internal Auto-Video Production Agent + Stripe + FormSubmit
  submitBtn.addEventListener("click", async () => {
    errorBox.style.display = "none";
    const billingEmail = billingEmailInput.value.trim();
    if (!billingEmail || !billingEmail.includes("@")) {
      errorBox.textContent = "Please enter a valid billing email address.";
      errorBox.style.display = "block";
      return;
    }
    if (!cardAuthChk.checked) {
      errorBox.textContent = "Please confirm card checkout authorization to start production.";
      errorBox.style.display = "block";
      return;
    }

    let signaturePayload = null;
    if (selectedPkg.requiresSignature) {
      const signerName = sigNameInput.value.trim();
      const signerTitle = sigTitleInput.value.trim();
      if (!signerName || !signerTitle) {
        errorBox.textContent = "Please enter your full legal name and title to digitally sign the retainer agreement.";
        errorBox.style.display = "block";
        return;
      }
      if (!hasDrawnSig) {
        errorBox.textContent = "Please draw your signature in the signature box above.";
        errorBox.style.display = "block";
        return;
      }
      if (!esignAgreeChk.checked) {
        errorBox.textContent = "Please check the electronic signature consent box to execute the agreement.";
        errorBox.style.display = "block";
        return;
      }
      const signedAt = new Date().toISOString();
      const sigPng = canvas.toDataURL("image/png");
      const hashInput = `${agreementId}|${company}|${signerName}|${signerTitle}|${signedAt}|10000`;
      const sha256 = await sha256Hex(hashInput);
      signaturePayload = {
        agreementId,
        signed: true,
        signerName,
        signerTitle,
        signedAt,
        retainerMonthlyUsd: 10000,
        pilotFreeDurationMaxSec: Number(pilotLenSelect.value || 180),
        pilotTurnaroundHours: 48,
        sha256,
        signatureDataUrl: sigPng,
      };
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Locking Order & Queuing Production Agent...";

    const orderId = `ord-${Date.now()}`;
    const targetDurationSec = selectedPkg.requiresSignature
      ? Number(pilotLenSelect.value || 180)
      : selectedPkg.durationTargetSec;

    const orderRecord = {
      orderId,
      createdAt: new Date().toISOString(),
      status: BOOKING_CONFIG[selectedPkg.stripeKey] ? "awaiting_stripe_card" : "queued_for_production",
      packageId: selectedPkg.id,
      packageTitle: selectedPkg.title,
      priceDisplay: selectedPkg.priceLabel,
      targetDurationSec,
      turnaround: selectedPkg.turnaround,
      cardMethod: cardMethodSelect.value,
      billingEmail,
      company: {
        name: company,
        website: website || "",
        industry: String(answers.industry || "saas"),
        goal: String(answers.video_goal || "Book more demos & shorten sales calls"),
        bottlenecks: answers.bottlenecks || [],
        productNotes: String(lead.product_notes || ""),
      },
      customer: {
        name: buyerName,
        email: buyerEmail || billingEmail,
        phone: String(lead.phone || ""),
      },
      retainerAgreement: signaturePayload,
    };

    // 1. Dispatch directly to internal automated explainer production agent webhook if configured
    if (BOOKING_CONFIG.FUNNEL_ORDER_WEBHOOK) {
      fetch(BOOKING_CONFIG.FUNNEL_ORDER_WEBHOOK, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderRecord),
        keepalive: true,
      }).catch(() => {});
    }

    // 2. Store full order + signed agreement in localStorage for the Success receipt screen
    try {
      localStorage.setItem("implemento:last_order", JSON.stringify(orderRecord));
    } catch {}

    // 3. Open live Stripe Credit/Debit Card Checkout URL in new tab if configured
    const stripeUrl = BOOKING_CONFIG[selectedPkg.stripeKey];
    if (stripeUrl) {
      window.open(stripeUrl, "_blank", "noopener");
    }

    // 4. Advance OpenFunnel cleanly to the Success step (and fire FormSubmit email notification)
    ctrl.bookSlot({
      orderId,
      packageId: selectedPkg.id,
      packageTitle: selectedPkg.title,
      priceDisplay: selectedPkg.priceLabel,
      targetDurationSec,
      turnaround: selectedPkg.turnaround,
      cardMethod: cardMethodSelect.value,
      billingEmail,
      agreementId: signaturePayload ? signaturePayload.agreementId : "N/A (One-Time Order)",
      signerName: signaturePayload ? signaturePayload.signerName : buyerName,
      signedAt: signaturePayload ? signaturePayload.signedAt : "",
      stripeCheckoutUrl: stripeUrl || "",
      bookingMode: selectedPkg.id,
      bookingDisplay: `${selectedPkg.title} (${selectedPkg.priceLabel})`,
    });
  });

  // Optional embedded Cal.com booking call drawer right inside the funnel
  const calUrl = (() => {
    const base = BOOKING_CONFIG.BOOKING_EMBED_URL || "https://cal.com/implementoai/freevideocall?embed=true&theme=dark&layout=month_view";
    try {
      const u = new URL(base);
      if (buyerName) u.searchParams.set("name", buyerName);
      if (buyerEmail) u.searchParams.set("email", buyerEmail);
      return u.toString();
    } catch {
      return base;
    }
  })();

  const calDetails = el("details", { class: "imp-cal-drawer" }, [
    el("summary", { class: "imp-cal-summary", text: "📅 Want to talk live before choosing? Book a Free Video Strategy Call right here ↓" }),
    el("div", { class: "imp-cal-iframe-wrap", style: "margin-top:12px;" }, [
      el("iframe", {
        class: "imp-cal-iframe",
        src: calUrl,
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

  // Remove redundant DIY footer link now that DIY $129/mo is selectable right above
  const diyNote = el("div", { class: "imp-diy-footnote" }, [
    el("span", { text: "Want to inspect the self-serve workspace first? " }),
    el("a", { href: "../studio.html", text: "Preview Implemento Studio ↗" }),
  ]);

  root.appendChild(pkgGrid);
  root.appendChild(esignPanel);
  root.appendChild(cardAuthPanel);
  root.appendChild(errorBox);
  root.appendChild(submitBtn);
  root.appendChild(calDetails);
  root.appendChild(diyNote);

  syncAll();
  return root;
}
