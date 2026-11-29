// Implemento AI Drop-In Website Embed Component (https://implemento.ai/embed.js)
// Usage: <script src="https://implemento.ai/embed.js" defer></script>
//        <implemento-player src="https://implemento.ai/embed.html?id=black-holes-motion" aspect="16:9"></implemento-player>
(function () {
  if (customElements.get("implemento-player")) return;

  class ImplementoPlayerElement extends HTMLElement {
    connectedCallback() {
      const src = this.getAttribute("src") || this._buildSrc();
      const aspect = this.getAttribute("aspect") || "16:9";
      const radius = this.getAttribute("radius") || "12px";
      const title = this.getAttribute("title") || "Implemento AI Explainer Video";
      const pad = aspect === "9:16" ? "177.78%" : aspect === "1:1" ? "100%" : "56.25%";

      this.style.display = "block";
      this.innerHTML = `
        <div style="position:relative;width:100%;padding-bottom:${pad};height:0;overflow:hidden;border-radius:${radius};background:#09090b;">
          <iframe
            src="${src}"
            style="position:absolute;inset:0;width:100%;height:100%;border:0;"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
            loading="lazy"
            title="${title.replace(/"/g, "&quot;")}"
          ></iframe>
        </div>
      `;
      this._iframe = this.querySelector("iframe");
    }

    _buildSrc() {
      const base = this.getAttribute("domain") || "https://implemento.ai";
      const params = new URLSearchParams();
      ["video-id", "topic", "style", "captions", "autoplay", "muted", "whitelabel", "accent", "lang"].forEach((attr) => {
        const v = this.getAttribute(attr);
        if (v !== null) params.set(attr === "video-id" ? "id" : attr, v);
      });
      return `${base.replace(/\/$/, "")}/embed.html?${params.toString()}`;
    }

    play() { this._iframe?.contentWindow?.postMessage({ type: "implemento:play" }, "*"); }
    pause() { this._iframe?.contentWindow?.postMessage({ type: "implemento:pause" }, "*"); }
    seek(time) { this._iframe?.contentWindow?.postMessage({ type: "implemento:seek", time }, "*"); }
    setCaptions(enabled) { this._iframe?.contentWindow?.postMessage({ type: "implemento:setCaptions", enabled }, "*"); }
    setLanguage(lang) { this._iframe?.contentWindow?.postMessage({ type: "implemento:setLanguage", lang }, "*"); }
  }

  customElements.define("implemento-player", ImplementoPlayerElement);
})();
