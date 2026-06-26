#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getSecret, setSecret, listSecrets } from './keychain.js';

const server = new McpServer({ name: 'vault-mcp', version: '1.0.0' });

server.tool(
  'get_secret',
  'Retrieve a secret value from the vault by key name. The value is returned directly in the tool result and never surfaces in conversation messages.',
  { key: z.string().describe('Secret key name') },
  async ({ key }) => {
    const value = await getSecret(key);
    if (value === null) {
      return {
        content: [{ type: 'text', text: `Secret '${key}' not found in vault` }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: value }] };
  }
);

server.tool(
  'set_secret',
  'Store a secret value in the vault. Use during onboarding or to update an existing secret.',
  {
    key: z.string().describe('Secret key name'),
    value: z.string().describe('Secret value to store'),
  },
  async ({ key, value }) => {
    await setSecret(key, value);
    return { content: [{ type: 'text', text: `Secret '${key}' stored successfully` }] };
  }
);

server.tool(
  'list_secrets',
  'List all secret key names stored in the vault. Values are never returned.',
  {},
  async () => {
    const keys = await listSecrets();
    const text = keys.length > 0 ? keys.join('\n') : '(no secrets stored)';
    return { content: [{ type: 'text', text }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
