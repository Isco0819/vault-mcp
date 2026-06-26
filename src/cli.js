#!/usr/bin/env node
import readline from 'readline';
import { createInterface } from 'readline';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { setSecret, listSecrets, detectBackend } from './keychain.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function prompt(rl, question) {
  return new Promise(resolve => rl.question(question, resolve));
}

async function cmdInit() {
  const backend = await detectBackend();

  console.log('\n╔══════════════════════════════╗');
  console.log('║      vault-mcp  init         ║');
  console.log('╚══════════════════════════════╝\n');
  console.log(`Backend: ${backend === 'keychain' ? 'OS keychain (keytar)' : 'AES-256-GCM file (~/.vault-mcp/vault.json)'}`);

  if (backend === 'file') {
    const pp = process.env.VAULT_MCP_PASSPHRASE;
    if (!pp) {
      console.error('\nError: VAULT_MCP_PASSPHRASE env var must be set before running init in file mode.');
      console.error('Example:\n  export VAULT_MCP_PASSPHRASE="my-strong-passphrase"\n  npx vault-mcp init\n');
      process.exit(1);
    }
    console.log('  VAULT_MCP_PASSPHRASE is set. File vault will be used.\n');
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });

  const key = (await prompt(rl, 'Secret name  (e.g. OPENAI_API_KEY): ')).trim();
  if (!key) { console.error('Key is required'); rl.close(); process.exit(1); }

  const value = (await prompt(rl, `Value for "${key}": `)).trim();
  if (!value) { console.error('Value is required'); rl.close(); process.exit(1); }

  rl.close();

  await setSecret(key, value);
  console.log(`\n✓ Secret "${key}" stored\n`);

  printConfig(backend);
}

async function cmdSet(key, value) {
  if (!key || !value) {
    console.error('Usage: vault-mcp set <key> <value>');
    process.exit(1);
  }
  await setSecret(key, value);
  console.log(`✓ Secret "${key}" stored`);
}

async function cmdList() {
  const keys = await listSecrets();
  if (keys.length === 0) {
    console.log('(no secrets stored)');
  } else {
    keys.forEach(k => console.log(k));
  }
}

function printConfig(backend) {
  const serverPath = resolve(__dirname, 'server.js');
  const entry = {
    command: 'node',
    args: [serverPath],
  };
  if (backend === 'file') {
    entry.env = { VAULT_MCP_PASSPHRASE: process.env.VAULT_MCP_PASSPHRASE ?? 'YOUR_PASSPHRASE_HERE' };
  }

  const config = { mcpServers: { 'vault-mcp': entry } };

  console.log('══════════════════════════════════════════════════════════');
  console.log('Paste into claude_desktop_config.json or .claude/settings.json:');
  console.log('══════════════════════════════════════════════════════════');
  console.log(JSON.stringify(config, null, 2));
  console.log('══════════════════════════════════════════════════════════\n');
}

// --- Router ---
const [,, cmd, ...rest] = process.argv;

try {
  if (!cmd || cmd === 'init') {
    await cmdInit();
  } else if (cmd === 'server') {
    await import('./server.js');
  } else if (cmd === 'set') {
    await cmdSet(rest[0], rest[1]);
  } else if (cmd === 'list') {
    await cmdList();
  } else {
    console.error(`Unknown command: ${cmd}`);
    console.error('Usage: vault-mcp [init|set <key> <value>|list|server]');
    process.exit(1);
  }
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
