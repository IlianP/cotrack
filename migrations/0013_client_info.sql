-- Where a change came from (decision D47): MCP clients name themselves in "clientInfo" ({name, version}) – but only in the
-- initialize request, and /mcp is stateless (no Mcp-Session-Id), so a tools/call does not carry it. src/mcp.js therefore
-- keeps the latest clientInfo of an OAuth connection at its client (JSON {"name", "version"}, as the client sent it, trimmed)
-- and looks it up through the access token when it writes an event; the client_name from the registration completes it.
-- NULL = the client never sent one. The static tokens (TOKEN_AI, TOKEN_USER) have no client: their changes say "unknown".
-- Without this column nothing is stored and only client_name is used.
ALTER TABLE oauth_clients ADD COLUMN client_info TEXT;
