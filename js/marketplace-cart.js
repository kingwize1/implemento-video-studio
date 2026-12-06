/**
 * Shared Valmond-inspired Luxury Sidebar Checkout Drawer & Persistent Cart State
 * Used across /marketplace/ and all 49 individual /workflows/<slug>/ product pages.
 */
import { WORKFLOW_CATALOG, MEMBERSHIP_OFFER } from "./workflows-catalog.js";
import { BOOKING_CONFIG } from "./booking-config.js";

const STORAGE_KEY = "implemento:marketplace_bag_v1";

function loadBag() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveBag(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {}
}

function fmtPrice(n) {
  return Number.isInteger(n) ? `$${n.toLocaleString("en-US")}` : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export class MarketplaceCart {
  constructor({ basePath = ".." } = {}) {
    this.basePath = basePath.replace(/\/$/, "");
    this.items = loadBag();
    this.isOpen = false;
    this.listeners = new Set();
    this.mountDrawer();
    this.render();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.getSummary());
    return () => this.listeners.delete(fn);
  }

  emit() {
    const s = this.getSummary();
    this.listeners.forEach((fn) => fn(s));
    document.querySelectorAll("[data-bag-count]").forEach((el) => {
      el.textContent = String(s.count);
    });
  }

  getSummary() {
    const hasMembership = this.items.some((x) => x.id === MEMBERSHIP_OFFER.id);
    const count = this.items.reduce((acc, x) => acc + (x.qty || 1), 0);
    const subtotal = hasMembership
      ? MEMBERSHIP_OFFER.price
      : this.items.reduce((acc, x) => acc + Number(x.price || 0) * (x.qty || 1), 0);
    return { items: this.items, count, subtotal, hasMembership };
  }

  addWorkflow(slug, edition = "Solo License") {
    const wf = WORKFLOW_CATALOG.find((w) => w.slug === slug);
    if (!wf) return;
    // Remove membership if user explicitly adds individual item? Keep or show savings!
    const existing = this.items.find((x) => x.slug === slug && x.edition === edition);
    if (existing) {
      existing.qty = (existing.qty || 1) + 1;
    } else {
      this.items.push({
        id: wf.slug,
        slug: wf.slug,
        title: wf.title,
        categoryLabel: wf.categoryLabel,
        backdropWord: wf.backdropWord,
        bgGradient: wf.bgGradient,
        accent: wf.accent,
        price: edition === "Team License (5 Seats)" ? Math.round(wf.price * 2.2) : wf.price,
        edition,
        qty: 1,
        isMembership: false,
      });
    }
    saveBag(this.items);
    this.open();
    this.render();
  }

  addMembership() {
    // Switching to $199/mo All-Access replaces individual workflows cleanly so customer never double-pays
    this.items = [
      {
        id: MEMBERSHIP_OFFER.id,
        slug: MEMBERSHIP_OFFER.slug,
        title: MEMBERSHIP_OFFER.title,
        categoryLabel: `All ${MEMBERSHIP_OFFER.workflowCount} AI Workflows Included`,
        backdropWord: "ALL-ACCESS",
        bgGradient: "linear-gradient(155deg, #0D1628 0%, #162B4D 60%, #0A111F 100%)",
        accent: "#38BDF8",
        price: MEMBERSHIP_OFFER.price,
        edition: "Monthly Pass · Cancel Anytime",
        qty: 1,
        isMembership: true,
      },
    ];
    saveBag(this.items);
    this.open();
    this.render();
  }

  removeItem(slug, edition) {
    this.items = this.items.filter((x) => !(x.slug === slug && x.edition === edition));
    saveBag(this.items);
    this.render();
  }

  updateQty(slug, edition, delta) {
    const item = this.items.find((x) => x.slug === slug && x.edition === edition);
    if (!item || item.isMembership) return;
    item.qty = (item.qty || 1) + delta;
    if (item.qty <= 0) {
      this.removeItem(slug, edition);
      return;
    }
    saveBag(this.items);
    this.render();
  }

  open() {
    this.isOpen = true;
    this.backdrop.classList.add("open");
    this.drawer.classList.add("open");
    document.body.style.overflow = "hidden";
    this.render();
  }

  close() {
    this.isOpen = false;
    this.backdrop.classList.remove("open");
    this.drawer.classList.remove("open");
    document.body.style.overflow = "";
  }

  mountDrawer() {
    if (document.getElementById("impCartDrawer")) {
      this.backdrop = document.getElementById("impCartBackdrop");
      this.drawer = document.getElementById("impCartDrawer");
      return;
    }

    const style = document.createElement("style");
    style.textContent = `
      .imp-bag-backdrop {
        position: fixed; inset: 0; z-index: 990;
        background: rgba(12, 11, 10, 0.56);
        backdrop-filter: blur(6px);
        opacity: 0; pointer-events: none;
        transition: opacity 0.28s ease;
      }
      .imp-bag-backdrop.open { opacity: 1; pointer-events: auto; }
      .imp-bag-drawer {
        position: fixed; top: 0; right: 0; bottom: 0; z-index: 1000;
        width: min(460px, 100vw);
        background: #F6F2EA;
        color: #161513;
        box-shadow: -20px 0 64px rgba(0, 0, 0, 0.34);
        transform: translateX(102%);
        transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
        display: flex; flex-direction: column;
        font-family: "Inter", -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .imp-bag-drawer.open { transform: translateX(0); }
      .imp-bag-hdr {
        padding: 24px 26px 18px;
        border-bottom: 1px solid #E3DDD2;
        display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;
      }
      .imp-bag-eyebrow {
        font-size: 10px; font-weight: 700; letter-spacing: 0.2em;
        text-transform: uppercase; color: #7C7469; margin-bottom: 4px;
      }
      .imp-bag-title {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: 32px; line-height: 1; font-weight: 400; color: #161513;
      }
      .imp-bag-close {
        width: 36px; height: 36px; border-radius: 50%;
        border: 1px solid #CFC8BC; background: transparent;
        color: #161513; font-size: 16px; cursor: pointer;
        display: grid; place-items: center; flex-shrink: 0;
        transition: background-color 0.15s ease;
      }
      .imp-bag-close:hover { background: #161513; color: #FFFFFF; border-color: #161513; }

      .imp-bag-body {
        flex: 1; overflow-y: auto; padding: 18px 26px;
        display: flex; flex-direction: column; gap: 14px;
      }
      .imp-bag-empty {
        margin: auto 0; text-align: center; padding: 36px 16px;
        color: #7A7267; font-size: 14px; display: flex; flex-direction: column; gap: 12px; align-items: center;
      }
      .imp-bag-item {
        display: grid; grid-template-columns: 64px 1fr auto; gap: 14px; align-items: center;
        padding-bottom: 14px; border-bottom: 1px solid #E6E0D6;
      }
      .imp-bag-thumb {
        width: 64px; height: 78px; border-radius: 6px;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; position: relative; color: #FFFFFF;
        font-family: "Instrument Serif", Georgia, serif; font-size: 13px; letter-spacing: 0.08em;
        border: 1px solid rgba(22,21,19,0.12);
      }
      .imp-bag-item-title {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: 21px; line-height: 1.1; color: #161513;
      }
      .imp-bag-item-sub { font-size: 11.5px; color: #756E63; margin-top: 3px; }
      .imp-bag-qty {
        display: inline-flex; align-items: center; gap: 8px; margin-top: 8px;
      }
      .imp-bag-qty button {
        width: 24px; height: 24px; border: 1px solid #CFC8BC; background: #FFFDF9;
        color: #161513; font-size: 13px; cursor: pointer;
      }
      .imp-bag-rm {
        background: none; border: none; color: #8A8175; font-size: 11px;
        letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer;
        text-decoration: underline; margin-left: 8px;
      }
      .imp-bag-rm:hover { color: #B91C1C; }
      .imp-bag-price {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: 22px; color: #161513; text-align: right;
      }

      .imp-bag-upsell {
        padding: 14px 16px;
        border: 1px solid #161513;
        background: #161513;
        color: #F6F2EA;
        display: flex; flex-direction: column; gap: 8px;
      }
      .imp-bag-upsell-k {
        font-size: 10px; font-weight: 700; letter-spacing: 0.18em;
        text-transform: uppercase; color: #38BDF8;
      }
      .imp-bag-upsell-btn {
        padding: 9px 14px; border: 1px solid rgba(255,255,255,0.45);
        background: #FFFFFF; color: #161513;
        font-size: 11.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
        cursor: pointer; transition: opacity 0.14s ease;
      }
      .imp-bag-upsell-btn:hover { opacity: 0.9; }

      .imp-bag-foot {
        padding: 18px 26px 24px;
        border-top: 1px solid #DFD8CC;
        background: #F3EFE7;
        display: flex; flex-direction: column; gap: 12px;
      }
      .imp-bag-total-row {
        display: flex; align-items: baseline; justify-content: space-between;
      }
      .imp-bag-total-lbl {
        font-size: 11px; font-weight: 700; letter-spacing: 0.18em;
        text-transform: uppercase; color: #6F685E;
      }
      .imp-bag-total-val {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: 30px; color: #161513;
      }
      .imp-bag-email {
        width: 100%; padding: 11px 13px; border: 1px solid #CFC8BC;
        background: #FFFDF9; color: #161513; font-size: 13.5px; outline: none;
      }
      .imp-bag-email:focus { border-color: #161513; }
      .imp-bag-cta {
        width: 100%; padding: 15px 18px; border: none;
        background: #161513; color: #FFFFFF;
        font-size: 12px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;
        cursor: pointer; transition: opacity 0.15s ease;
      }
      .imp-bag-cta:hover { opacity: 0.9; }
      .imp-bag-cta:disabled { opacity: 0.5; cursor: not-allowed; }
      .imp-bag-note {
        font-size: 11.5px; color: #756E63; text-align: center; line-height: 1.45;
      }
      .imp-bag-done {
        padding: 14px; background: #E9F7EF; border: 1px solid #6EE7B7; color: #0F4C33;
        font-size: 12.5px; line-height: 1.48; display: none;
      }
      .imp-bag-done.show { display: block; }
    `;
    document.head.appendChild(style);

    this.backdrop = document.createElement("div");
    this.backdrop.id = "impCartBackdrop";
    this.backdrop.className = "imp-bag-backdrop";
    this.backdrop.addEventListener("click", () => this.close());

    this.drawer = document.createElement("aside");
    this.drawer.id = "impCartDrawer";
    this.drawer.className = "imp-bag-drawer";
    this.drawer.setAttribute("aria-label", "Workflow Checkout Bag");

    document.body.appendChild(this.backdrop);
    document.body.appendChild(this.drawer);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) this.close();
    });
  }

  render() {
    const { items, count, subtotal, hasMembership } = this.getSummary();
    const savingsOverPass = !hasMembership && subtotal > MEMBERSHIP_OFFER.price ? subtotal - MEMBERSHIP_OFFER.price : 0;

    this.drawer.innerHTML = `
      <div class="imp-bag-hdr">
        <div>
          <div class="imp-bag-eyebrow">IMPLEMENTO INFRASTRUCTURE · ${count} ${count === 1 ? "ITEM" : "ITEMS"}</div>
          <div class="imp-bag-title">Checkout Bag</div>
        </div>
        <button type="button" class="imp-bag-close" id="impBagCloseBtn" aria-label="Close checkout">✕</button>
      </div>

      <div class="imp-bag-body">
        ${
          items.length === 0
            ? `<div class="imp-bag-empty">
                 <div style="font-family:'Instrument Serif',Georgia,serif;font-size:28px;color:#161513;">Your bag is empty.</div>
                 <p>Add any individual AI workflow ($4.99–$999) or unlock all ${MEMBERSHIP_OFFER.workflowCount} workflows with the All-Access Pass.</p>
                 <button type="button" class="imp-bag-cta" id="impEmptyPassBtn" style="margin-top:8px;">Add All-Access Pass — $199/mo</button>
               </div>`
            : items
                .map(
                  (it) => `
                  <div class="imp-bag-item">
                    <div class="imp-bag-thumb" style="background:${it.bgGradient};">
                      <span style="color:${it.accent};font-size:10px;font-family:Inter,sans-serif;font-weight:700;letter-spacing:0.08em;text-align:center;padding:4px;">${it.backdropWord}</span>
                    </div>
                    <div>
                      <div class="imp-bag-item-title">${it.title}</div>
                      <div class="imp-bag-item-sub">${it.edition} · Works with any AI agent</div>
                      <div class="imp-bag-qty">
                        ${
                          it.isMembership
                            ? `<span style="font-size:11px;font-weight:700;color:#0F766E;">ALL ${MEMBERSHIP_OFFER.workflowCount} WORKFLOWS</span>`
                            : `<button type="button" data-dec="${it.slug}" data-ed="${it.edition}">−</button>
                               <span style="font-size:13px;font-weight:600;min-width:16px;text-align:center;">${it.qty}</span>
                               <button type="button" data-inc="${it.slug}" data-ed="${it.edition}">+</button>`
                        }
                        <button type="button" class="imp-bag-rm" data-rm="${it.slug}" data-ed="${it.edition}">Remove</button>
                      </div>
                    </div>
                    <div class="imp-bag-price">${fmtPrice(it.price * (it.qty || 1))}${it.isMembership ? "<div style='font-size:11px;font-family:Inter,sans-serif;color:#756E63;'>/month</div>" : ""}</div>
                  </div>`
                )
                .join("")
        }

        ${
          !hasMembership
            ? `<div class="imp-bag-upsell">
                 <div class="imp-bag-upsell-k">${savingsOverPass > 0 ? `SAVE ${fmtPrice(savingsOverPass)} RIGHT NOW` : "ALL-ACCESS INFRASTRUCTURE PASS"}</div>
                 <div style="font-size:13px;line-height:1.45;">Get instant access to <strong>all ${MEMBERSHIP_OFFER.workflowCount} AI workflows</strong> (${MEMBERSHIP_OFFER.catalogValueDisplay} value) + every new drop for <strong>$199/month</strong>.</div>
                 <button type="button" class="imp-bag-upsell-btn" id="impSwitchAllAccess">Switch to All-Access — $199/mo →</button>
               </div>`
            : ""
        }
      </div>

      ${
        items.length > 0
          ? `<div class="imp-bag-foot">
               <div class="imp-bag-total-row">
                 <span class="imp-bag-total-lbl">${hasMembership ? "MONTHLY MEMBERSHIP" : "TOTAL DUE"}</span>
                 <span class="imp-bag-total-val">${fmtPrice(subtotal)}${hasMembership ? "/mo" : ""}</span>
               </div>
               <input type="email" class="imp-bag-email" id="impCheckoutEmail" placeholder="Work email for instant ZIP + SKILL.md delivery" />
               <button type="button" class="imp-bag-cta" id="impCheckoutSubmit">
                 ${hasMembership ? "CHECKOUT ALL-ACCESS — $199/MO →" : `COMPLETE ORDER — ${fmtPrice(subtotal)} →`}
               </button>
               <div class="imp-bag-done" id="impCheckoutDone">
                 <strong>Order queued &amp; Stripe checkout link dispatched!</strong><br/>
                 Check your inbox for your instant payment receipt and downloadable workflow ZIP + <code>SKILL.md</code> bundle.
               </div>
               <div class="imp-bag-note">Instant ZIP + SKILL.md delivery · Visa, Mastercard, Amex &amp; Debit · Works with Claude, Antigravity, Cursor, Codex &amp; OpenClaw</div>
             </div>`
          : ""
      }
    `;

    this.drawer.querySelector("#impBagCloseBtn")?.addEventListener("click", () => this.close());
    this.drawer.querySelector("#impEmptyPassBtn")?.addEventListener("click", () => this.addMembership());
    this.drawer.querySelector("#impSwitchAllAccess")?.addEventListener("click", () => this.addMembership());

    this.drawer.querySelectorAll("[data-inc]").forEach((b) =>
      b.addEventListener("click", () => this.updateQty(b.dataset.inc, b.dataset.ed, 1))
    );
    this.drawer.querySelectorAll("[data-dec]").forEach((b) =>
      b.addEventListener("click", () => this.updateQty(b.dataset.dec, b.dataset.ed, -1))
    );
    this.drawer.querySelectorAll("[data-rm]").forEach((b) =>
      b.addEventListener("click", () => this.removeItem(b.dataset.rm, b.dataset.ed))
    );

    const submitBtn = this.drawer.querySelector("#impCheckoutSubmit");
    if (submitBtn) {
      submitBtn.addEventListener("click", () => {
        const emailEl = this.drawer.querySelector("#impCheckoutEmail");
        const email = emailEl?.value?.trim() || "";
        const stripeTarget = hasMembership
          ? BOOKING_CONFIG.MEMBERSHIP_199_STRIPE_URL
          : BOOKING_CONFIG.MARKETPLACE_CHECKOUT_URL;

        if (stripeTarget) {
          window.open(stripeTarget, "_blank", "noopener");
        }
        if (!email || !email.includes("@")) {
          if (!stripeTarget && emailEl) {
            emailEl.style.borderColor = "#B91C1C";
            emailEl.focus();
            emailEl.placeholder = "Enter your email to receive your workflow bundle";
            return;
          }
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "PROCESSING ORDER...";

        const orderPayload = {
          orderId: `wf-${Date.now()}`,
          type: hasMembership ? "all_access_199_membership" : "workflow_marketplace_order",
          totalUsd: subtotal,
          billing: hasMembership ? "monthly" : "one_time",
          customerEmail: email,
          items: items.map((x) => ({ slug: x.slug, title: x.title, edition: x.edition, price: x.price, qty: x.qty })),
          createdAt: new Date().toISOString(),
        };

        if (BOOKING_CONFIG.FUNNEL_ORDER_WEBHOOK) {
          fetch(BOOKING_CONFIG.FUNNEL_ORDER_WEBHOOK, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(orderPayload),
            keepalive: true,
          }).catch(() => {});
        }
        if (BOOKING_CONFIG.FORMSUBMIT_ENDPOINT && email) {
          fetch(BOOKING_CONFIG.FORMSUBMIT_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              _subject: hasMembership
                ? `💳 New $199/mo All-Access Membership — ${email}`
                : `🛒 New Workflow Order (${fmtPrice(subtotal)}) — ${email}`,
              _template: "table",
              _captcha: "false",
              _replyto: email,
              OrderID: orderPayload.orderId,
              Total: `${fmtPrice(subtotal)}${hasMembership ? "/mo" : ""}`,
              Items: items.map((x) => `${x.title} (${x.edition}) x${x.qty} = ${fmtPrice(x.price * x.qty)}`).join(" | "),
            }),
          }).catch(() => {});
        }

        const doneBox = this.drawer.querySelector("#impCheckoutDone");
        if (doneBox) doneBox.classList.add("show");
        submitBtn.textContent = "ORDER CONFIRMED ✓";
      });
    }

    this.emit();
  }
}

let singletonCart = null;
export function getMarketplaceCart(opts = {}) {
  if (!singletonCart) singletonCart = new MarketplaceCart(opts);
  return singletonCart;
}
