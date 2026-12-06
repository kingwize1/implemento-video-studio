// Central checkout, booking & internal video agent webhook configuration for implemento.ai
// Paste your live Stripe Payment Links & webhook URL below — every button across
// index.html, pitch/index.html, and funnel/ reads from this single config file.
export const BOOKING_CONFIG = {
  // Live Cal.com booking calendar (embedded inside iframes across all booking areas)
  BOOKING_URL: "https://cal.com/implementoai/freevideocall",
  BOOKING_EMBED_URL: "https://cal.com/implementoai/freevideocall?embed=true&theme=dark&layout=month_view",

  // Stripe Payment Links (credit/debit card checkout)
  // Create these in Stripe Dashboard -> Payment Links and paste them here:
  MEMBERSHIP_199_STRIPE_URL: "", // $199/mo All-Access AI Workflow Infrastructure Membership (all 49 workflows)
  MARKETPLACE_CHECKOUT_URL: "",  // Optional Stripe Checkout / Shopify checkout URL for individual workflow bags
  DIY_STRIPE_URL: "",            // $129/mo Implemento Agent DIY Platform subscription
  DFY_30S_STRIPE_URL: "",       // $1,250 one-time 30-second custom 3D explainer
  DFY_60S_STRIPE_URL: "",       // $2,000 one-time 60-second custom 3D explainer
  DFY_RETAINER_STRIPE_URL: "",  // Card-on-file + $10,000/mo Retainer (48h Free Pilot up to 5 min)

  // Internal Automated Explainer Production Agent webhook endpoint
  // Run `python funnel_webhook_server.py` (exposed via Cloudflare Tunnel / VPS) and paste its URL:
  // Example: "https://agent.implemento.ai/api/funnel-order"
  FUNNEL_ORDER_WEBHOOK: "",

  // Fallback lead/order email notification (FormSubmit AJAX)
  FORMSUBMIT_ENDPOINT: "https://formsubmit.co/ajax/darien@implemento.ai",
  CONTACT_EMAIL: "darien@implemento.ai",

  DIY_PRICE: "$129/month",
  RETAINER_PRICE: "$10,000/month",
  RETAINER_CADENCE: "1 new 3D explainer video every week (4/month)",
  CALL_DURATION: "15-min intro call",
};
