// Central checkout, booking & internal video agent webhook configuration for implemento.ai
// Paste your live Stripe Payment Links & webhook URL below — every button across
// index.html, marketplace/, idea/, how-it-works/, blog/, pitch/, and funnel/ reads from this single config file.
export const BOOKING_CONFIG = {
  // Optional Deployed Backend API Base URL (Node.js + SQLite/MySQL + Google MCP Toolbox + Gemini 4 Gateway)
  // Leave blank to auto-detect same-origin /api (when running `node server/server.js`) or run cleanly on GitHub Pages.
  // Example once deployed to Render/Railway/VPS: "https://api.implemento.ai"
  API_BASE_URL: "",

  // Dedicated Cloudflare Workers Edge Proxy for live I.D.E.A. Gemini 4 Neon High + Voice Transcription
  // (Keeps GEMINI_API_KEY encrypted inside Cloudflare Secrets, never exposed in public GitHub)
  IDEA_EDGE_URL: "https://implemento-idea-edge.implemento-ai.workers.dev",

  // Live Cal.com booking calendar (embedded inside iframes across all booking areas)
  BOOKING_URL: "https://cal.com/implementoai/freevideocall",
  BOOKING_EMBED_URL: "https://cal.com/implementoai/freevideocall?embed=true&theme=dark&layout=month_view",

  // Stripe Payment Links (credit/debit card checkout)
  // Create these in Stripe Dashboard -> Payment Links and paste them here:
  MEMBERSHIP_199_STRIPE_URL: "", // $199/mo All-Access AI Workflow Infrastructure Membership (I.D.E.A. FREE + all 49 workflows)
  IDEA_EXPERT_99_STRIPE_URL: "", // $99/mo I.D.E.A. Expert Tier (I.D.E.A. + 15 workflows unlocked inside sidebar)
  IDEA_STARTER_19_STRIPE_URL: "", // $19/mo I.D.E.A. Starter Tier (I.D.E.A. + 3 lowest-priced workflows unlocked)
  IDEA_TRIAL_1_STRIPE_URL: "",   // $1 7-Day Trial for I.D.E.A. (auto-renews at $19/mo; workflows a la carte during trial)
  SELLER_BASIC_9_STRIPE_URL: "", // $9/mo Basic Marketplace Seller (up to 10 workflows + seller dashboard)
  SELLER_PRO_49_STRIPE_URL: "",  // $49/mo Pro Marketplace Seller (unlimited workflows + 1 homepage carousel slot + AI checkout suggestions)
  MARKETPLACE_CHECKOUT_URL: "",  // Optional Stripe Checkout URL for individual workflow bags
  DIY_STRIPE_URL: "",            // $129/mo Legacy Agent DIY subscription
  DFY_30S_STRIPE_URL: "",       // $1,250 one-time 30-second custom 3D explainer
  DFY_60S_STRIPE_URL: "",       // $2,000 one-time 60-second custom 3D explainer
  DFY_RETAINER_STRIPE_URL: "",  // Card-on-file + $10,000/mo Retainer (48h Free Pilot up to 5 min)

  // Internal Automated Explainer Production Agent webhook endpoint
  FUNNEL_ORDER_WEBHOOK: "",

  // Fallback lead/order email notification (FormSubmit AJAX)
  FORMSUBMIT_ENDPOINT: "https://formsubmit.co/ajax/darien@implemento.ai",
  CONTACT_EMAIL: "darien@implemento.ai",

  DIY_PRICE: "$129/month",
  RETAINER_PRICE: "$10,000/month",
  RETAINER_CADENCE: "1 new 3D explainer video every week (4/month)",
  CALL_DURATION: "15-min intro call",
};
