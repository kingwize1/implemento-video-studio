/**
 * HTTP Client bridge for Google MCP Toolbox for Databases (https://github.com/googleapis/mcp-toolbox).
 * When MCP_TOOLBOX_URL is configured and reachable, executes parameterized SQL tools via Toolbox;
 * otherwise returns null so server/db.js seamlessly handles queries locally via node:sqlite.
 */
export class McpToolboxClient {
  constructor(baseUrl = process.env.MCP_TOOLBOX_URL || "") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.connected = false;
  }

  isConfigured() {
    return Boolean(this.baseUrl);
  }

  async ping() {
    if (!this.baseUrl) return false;
    try {
      const r = await fetch(`${this.baseUrl}/api/toolset/implemento-admin-analytics`, {
        signal: AbortSignal.timeout(1500),
      });
      this.connected = r.ok;
      return r.ok;
    } catch {
      this.connected = false;
      return false;
    }
  }

  async invoke(toolName, params = {}) {
    if (!this.baseUrl) return null;
    try {
      const r = await fetch(`${this.baseUrl}/api/tool/${encodeURIComponent(toolName)}/invoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) return null;
      const data = await r.json();
      this.connected = true;
      return data?.result ?? data;
    } catch {
      this.connected = false;
      return null;
    }
  }
}
