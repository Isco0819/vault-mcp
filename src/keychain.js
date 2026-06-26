import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const SERVICE = 'vault-mcp';
const VAULT_DIR = join(homedir(), '.vault-mcp');
const VAULT_FILE = join(VAULT_DIR, 'vault.json');

// Lazy keytar detection — null means unavailable, object means available
let _keytar;

async function getKeytar() {
  if (_keytar !== undefined) return _keytar;
  try {
    const mod = await import('keytar');
    const kt = mod.default ?? mod;
    // Probe: will throw if libsecret is missing on Linux
    await kt.findCredentials('__vault_mcp_probe__');
    _keytar = kt;
  } catch {
    _keytar = null;
  }
  return _keytar;
}

// --- AES-256-GCM file vault fallback ---

function getPassphrase() {
  const pp = process.env.VAULT_MCP_PASSPHRASE;
  if (!pp) throw new Error('VAULT_MCP_PASSPHRASE env var required (keytar unavailable)');
  return pp;
}

function loadVault() {
  if (!existsSync(VAULT_FILE)) {
    return { _salt: randomBytes(16).toString('hex') };
  }
  return JSON.parse(readFileSync(VAULT_FILE, 'utf8'));
}

function saveVault(vault) {
  mkdirSync(VAULT_DIR, { recursive: true });
  writeFileSync(VAULT_FILE, JSON.stringify(vault, null, 2), { mode: 0o600 });
}

function deriveKey(passphrase, saltHex) {
  return scryptSync(passphrase, Buffer.from(saltHex, 'hex'), 32);
}

function encryptValue(plaintext, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    iv: iv.toString('hex'),
    encrypted: encrypted.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
  };
}

function decryptEntry(entry, key) {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(entry.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(entry.authTag, 'hex'));
  return decipher.update(Buffer.from(entry.encrypted, 'hex')) + decipher.final('utf8');
}

// --- Public API ---

export async function getSecret(key) {
  const kt = await getKeytar();
  if (kt) return kt.getPassword(SERVICE, key);

  const vault = loadVault();
  if (!vault[key]) return null;
  const k = deriveKey(getPassphrase(), vault._salt);
  return decryptEntry(vault[key], k);
}

export async function setSecret(key, value) {
  const kt = await getKeytar();
  if (kt) { await kt.setPassword(SERVICE, key, value); return; }

  const vault = loadVault();
  const k = deriveKey(getPassphrase(), vault._salt);
  vault[key] = encryptValue(value, k);
  saveVault(vault);
}

export async function listSecrets() {
  const kt = await getKeytar();
  if (kt) {
    const creds = await kt.findCredentials(SERVICE);
    return creds.map(c => c.account);
  }

  const vault = loadVault();
  return Object.keys(vault).filter(k => !k.startsWith('_'));
}

export async function detectBackend() {
  return (await getKeytar()) !== null ? 'keychain' : 'file';
}
