import crypto from 'node:crypto';
import { getConfig } from '../config';

export interface EncryptedEnvelope {
  ciphertextHex: string;
  ivHex: string;
  authTagHex: string;
  keyVersion: number;
}

function getKeyBuffer(): Buffer {
  const hex = getConfig().vaultMasterKeyHex;
  if (/^[0-9a-fA-F]{64}$/.test(hex)) {
    return Buffer.from(hex, 'hex');
  }
  return crypto.createHash('sha256').update(hex, 'utf8').digest();
}

export function encryptVaultSecret(plaintext: string): EncryptedEnvelope {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertextHex: encrypted.toString('hex'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    keyVersion: getConfig().vaultKeyVersion
  };
}

export function decryptVaultSecret(envelope: {
  ciphertextHex: string;
  ivHex: string;
  authTagHex: string;
}): string {
  const key = getKeyBuffer();
  const iv = Buffer.from(envelope.ivHex, 'hex');
  const authTag = Buffer.from(envelope.authTagHex, 'hex');
  const ciphertext = Buffer.from(envelope.ciphertextHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

export function generateSignedShareToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(28).toString('base64url');
  const hmac = crypto
    .createHmac('sha256', getConfig().sessionSecret)
    .update(rawToken)
    .digest('base64url')
    .slice(0, 16);
  const combined = `${rawToken}.${hmac}`;
  return {
    rawToken: combined,
    tokenHash: sha256Hex(combined)
  };
}

export function verifySignedShareTokenSyntax(combined: string): boolean {
  const parts = combined.split('.');
  if (parts.length !== 2) return false;
  const [raw, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getConfig().sessionSecret)
    .update(raw)
    .digest('base64url')
    .slice(0, 16);
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
