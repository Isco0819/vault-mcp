# BUILD-REPORT

## What was built

A minimal MCP server (`vault-mcp`) that lets Claude read secrets from a vault without them appearing in conversation context. Three tools:

- `get_secret(key)` — returns the raw secret value in tool result only
- `set_secret(key, value)` — stores a secret (onboarding / rotation)
- `list_secrets()` — returns key names only, never values

CLI entry point (`vault-mcp init`) walks the user through storing a first secret and prints the MCP config JSON block to paste into Claude settings.

## Files

```
vault-mcp/
├── package.json         npm package, bin: vault-mcp → src/cli.js
├── src/
│   ├── keychain.js      keytar + AES-256-GCM fallback, public API
│   ├── server.js        MCP server (McpServer + StdioServerTransport)
│   └── cli.js           init / set / list / server sub-commands
├── README.md
└── BUILD-REPORT.md
```

## How to run

```bash
npm install
VAULT_MCP_PASSPHRASE=secret node src/cli.js init   # file vault (Linux CI)
node src/cli.js init                                # macOS/Windows keychain
node src/server.js                                  # start server directly
```

## Verified

- `set_secret` + `get_secret` round-trip ✓ (integration test passed)
- `vault.json` stores only ciphertext + IV + authTag, never plaintext ✓
- MCP `tools/list` response correct over stdio ✓
- keytar absence detected automatically and falls back to file vault ✓

## Known limitations

1. **keytar on Linux** requires `libsecret-1-dev` system package. Without it the file vault is used automatically.
2. **Passphrase rotation** (re-encrypting all secrets under a new passphrase) is not implemented — delete `~/.vault-mcp/vault.json` and re-add secrets.
3. **No secret deletion** via CLI — on keychain backend use the OS UI; on file vault edit/delete `vault.json` manually.
4. **VAULT_MCP_PASSPHRASE in MCP config** is stored in plaintext in `settings.json` — keep that file private (chmod 600).
5. **No multi-service isolation** — all secrets share the `vault-mcp` keychain service name; different projects share the same vault.
