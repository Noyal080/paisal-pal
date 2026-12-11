/**
 * Pure TypeScript, zero-dependency cryptographic primitives for PaisaPal's
 * 100% offline PIN authentication and encrypted local backup/restore.
 *
 * Implements standard specifications verifiable against official test vectors:
 * - SHA-256 (FIPS 180-4)
 * - HMAC-SHA256 (RFC 2104)
 * - PBKDF2-HMAC-SHA256 (RFC 2898)
 * - ChaCha20 stream cipher (RFC 8439)
 * - Encrypt-then-MAC authenticated envelope (ChaCha20 + HMAC-SHA256)
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export type RandomBytesProvider = (length: number) => Uint8Array;

export function utf8ToBytes(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const low = str.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(
        0xe0 | (cp >> 12),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return new Uint8Array(out);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      chunks.push(String.fromCharCode(b0));
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      chunks.push(String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f)));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      chunks.push(
        String.fromCharCode(
          ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f)
        )
      );
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp =
        (((b0 & 0x07) << 18) |
          ((b1 & 0x3f) << 12) |
          ((b2 & 0x3f) << 6) |
          (b3 & 0x3f)) -
        0x10000;
      chunks.push(
        String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff))
      );
    } else {
      chunks.push('\uFFFD');
    }
  }
  return chunks.join('');
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_ALPHABET[(triple >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triple >> 12) & 0x3f];
    out += hasB ? BASE64_ALPHABET[(triple >> 6) & 0x3f] : '=';
    out += hasC ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid Base64 string length');
  }
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(clean[i]);
    const c1 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(clean[i + 3]);

    if (
      c0 < 0 ||
      c1 < 0 ||
      (clean[i + 2] !== '=' && c2 < 0) ||
      (clean[i + 3] !== '=' && c3 < 0)
    ) {
      throw new Error('Invalid Base64 character');
    }

    out.push((c0 << 2) | (c1 >> 4));
    if (c2 >= 0) {
      out.push(((c1 & 0x0f) << 4) | (c2 >> 2));
      if (c3 >= 0) {
        out.push(((c2 & 0x03) << 6) | c3);
      }
    }
  }
  return new Uint8Array(out);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function concatBytes(...arrays: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function rotr32(v: number, n: number): number {
  return ((v >>> n) | (v << (32 - n))) >>> 0;
}

function rotl32(v: number, n: number): number {
  return ((v << n) | (v >>> (32 - n))) >>> 0;
}

/** FIPS 180-4 SHA-256 */
export function sha256(message: Uint8Array): Uint8Array {
  const bitLen = message.length * 8;
  const padLen = ((56 - ((message.length + 1) % 64)) + 64) % 64;
  const padded = new Uint8Array(message.length + 1 + padLen + 8);
  padded.set(message, 0);
  padded[message.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hiBits = Math.floor(bitLen / 0x100000000);
  const loBits = bitLen >>> 0;
  view.setUint32(padded.length - 8, hiBits, false);
  view.setUint32(padded.length - 4, loBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

/** RFC 2104 HMAC-SHA256 */
export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key.length > blockSize ? sha256(key) : key;
  if (k.length < blockSize) {
    const paddedKey = new Uint8Array(blockSize);
    paddedKey.set(k, 0);
    k = paddedKey;
  }

  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = k[i] ^ 0x5c;
    iKeyPad[i] = k[i] ^ 0x36;
  }

  const inner = sha256(concatBytes(iKeyPad, message));
  return sha256(concatBytes(oKeyPad, inner));
}

/** RFC 2898 PBKDF2-HMAC-SHA256 */
export function pbkdf2Sha256(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  keyLength: number
): Uint8Array {
  if (iterations < 1) throw new Error('PBKDF2 iterations must be >= 1');
  if (keyLength < 1) throw new Error('PBKDF2 keyLength must be >= 1');

  const hashLen = 32;
  const blockCount = Math.ceil(keyLength / hashLen);
  const derived = new Uint8Array(blockCount * hashLen);
  const saltBlock = new Uint8Array(salt.length + 4);
  saltBlock.set(salt, 0);
  const blockView = new DataView(saltBlock.buffer);

  for (let blockIdx = 1; blockIdx <= blockCount; blockIdx++) {
    blockView.setUint32(salt.length, blockIdx, false);
    let u = hmacSha256(password, saltBlock);
    const t = new Uint8Array(u);
    for (let iter = 1; iter < iterations; iter++) {
      u = hmacSha256(password, u);
      for (let j = 0; j < hashLen; j++) {
        t[j] ^= u[j];
      }
    }
    derived.set(t, (blockIdx - 1) * hashLen);
  }

  return derived.subarray(0, keyLength);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function quarterRound(
  state: Uint32Array,
  a: number,
  b: number,
  c: number,
  d: number
): void {
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl32(state[d] ^ state[a], 16);

  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl32(state[b] ^ state[c], 12);

  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl32(state[d] ^ state[a], 8);

  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl32(state[b] ^ state[c], 7);
}

function chacha20Block(
  key: Uint8Array,
  counter: number,
  nonce: Uint8Array
): Uint8Array {
  const initial = new Uint32Array(16);
  // "expand 32-byte k"
  initial[0] = 0x61707865;
  initial[1] = 0x3320646e;
  initial[2] = 0x79622d32;
  initial[3] = 0x6b206574;

  for (let i = 0; i < 8; i++) {
    initial[4 + i] = readU32LE(key, i * 4);
  }
  initial[12] = counter >>> 0;
  initial[13] = readU32LE(nonce, 0);
  initial[14] = readU32LE(nonce, 4);
  initial[15] = readU32LE(nonce, 8);

  const working = new Uint32Array(initial);
  for (let i = 0; i < 10; i++) {
    // Column rounds
    quarterRound(working, 0, 4, 8, 12);
    quarterRound(working, 1, 5, 9, 13);
    quarterRound(working, 2, 6, 10, 14);
    quarterRound(working, 3, 7, 11, 15);
    // Diagonal rounds
    quarterRound(working, 0, 5, 10, 15);
    quarterRound(working, 1, 6, 11, 12);
    quarterRound(working, 2, 7, 8, 13);
    quarterRound(working, 3, 4, 9, 14);
  }

  const out = new Uint8Array(64);
  for (let i = 0; i < 16; i++) {
    const word = (working[i] + initial[i]) >>> 0;
    out[i * 4] = word & 0xff;
    out[i * 4 + 1] = (word >>> 8) & 0xff;
    out[i * 4 + 2] = (word >>> 16) & 0xff;
    out[i * 4 + 3] = (word >>> 24) & 0xff;
  }
  return out;
}

/** RFC 8439 ChaCha20 XOR stream cipher (32-byte key, 12-byte nonce). */
export function chacha20Xor(
  key: Uint8Array,
  nonce: Uint8Array,
  initialCounter: number,
  input: Uint8Array
): Uint8Array {
  if (key.length !== 32) throw new Error('ChaCha20 requires a 32-byte key');
  if (nonce.length !== 12) throw new Error('ChaCha20 requires a 12-byte nonce');

  const out = new Uint8Array(input.length);
  let counter = initialCounter >>> 0;

  for (let offset = 0; offset < input.length; offset += 64) {
    const block = chacha20Block(key, counter, nonce);
    const len = Math.min(64, input.length - offset);
    for (let i = 0; i < len; i++) {
      out[offset + i] = input[offset + i] ^ block[i];
    }
    counter = (counter + 1) >>> 0;
  }

  return out;
}

export function defaultRandomBytes(length: number): Uint8Array {
  const g = globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } };
  if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    g.crypto.getRandomValues(buf);
    return buf;
  }
  throw new Error(
    'No secure random source available; supply a RandomBytesProvider.'
  );
}

export interface EncryptedEnvelope {
  format: 'PAISAPAL_ENCRYPTED_BACKUP';
  version: 1;
  kdf: 'PBKDF2-HMAC-SHA256';
  iterations: number;
  cipher: 'CHACHA20-HMAC-SHA256';
  createdAt: number;
  salt: string;
  nonce: string;
  mac: string;
  ciphertext: string;
}

export const DEFAULT_BACKUP_KDF_ITERATIONS = 15_000;

function buildMacInput(
  version: number,
  iterations: number,
  salt: Uint8Array,
  nonce: Uint8Array,
  ciphertext: Uint8Array
): Uint8Array {
  const domain = utf8ToBytes(`PAISAPAL_BACKUP_V${version}|${iterations}|`);
  return concatBytes(domain, salt, nonce, ciphertext);
}

/**
 * Encrypts a UTF-8 string using PBKDF2-HMAC-SHA256 + ChaCha20 + HMAC-SHA256 (Encrypt-then-MAC).
 */
export function encryptBackupPayload(
  plaintext: string,
  passphrase: string,
  options: {
    iterations?: number;
    getRandomBytes?: RandomBytesProvider;
    createdAt?: number;
  } = {}
): EncryptedEnvelope {
  const trimmed = passphrase.trim();
  if (trimmed.length < 6) {
    throw new Error('Passphrase must be at least 6 characters long.');
  }

  const iterations = options.iterations ?? DEFAULT_BACKUP_KDF_ITERATIONS;
  const randomBytes = options.getRandomBytes ?? defaultRandomBytes;
  const salt = randomBytes(16);
  const nonce = randomBytes(12);

  const keyMaterial = pbkdf2Sha256(utf8ToBytes(trimmed), salt, iterations, 64);
  const encKey = keyMaterial.subarray(0, 32);
  const macKey = keyMaterial.subarray(32, 64);

  const ciphertext = chacha20Xor(encKey, nonce, 1, utf8ToBytes(plaintext));
  const mac = hmacSha256(
    macKey,
    buildMacInput(1, iterations, salt, nonce, ciphertext)
  );

  return {
    format: 'PAISAPAL_ENCRYPTED_BACKUP',
    version: 1,
    kdf: 'PBKDF2-HMAC-SHA256',
    iterations,
    cipher: 'CHACHA20-HMAC-SHA256',
    createdAt: options.createdAt ?? Date.now(),
    salt: bytesToBase64(salt),
    nonce: bytesToBase64(nonce),
    mac: bytesToBase64(mac),
    ciphertext: bytesToBase64(ciphertext),
  };
}

/**
 * Verifies integrity (HMAC-SHA256) in constant time and decrypts an EncryptedEnvelope.
 */
export function decryptBackupPayload(
  envelope: EncryptedEnvelope,
  passphrase: string
): string {
  if (
    !envelope ||
    envelope.format !== 'PAISAPAL_ENCRYPTED_BACKUP' ||
    envelope.version !== 1 ||
    envelope.kdf !== 'PBKDF2-HMAC-SHA256' ||
    envelope.cipher !== 'CHACHA20-HMAC-SHA256'
  ) {
    throw new Error('Unsupported or invalid PaisaPal backup file format.');
  }

  if (
    !Number.isInteger(envelope.iterations) ||
    envelope.iterations < 1000 ||
    envelope.iterations > 500_000
  ) {
    throw new Error('Invalid key derivation parameters in backup file.');
  }

  const trimmed = passphrase.trim();
  if (trimmed.length === 0) {
    throw new Error('Please enter your backup passphrase.');
  }

  const salt = base64ToBytes(envelope.salt);
  const nonce = base64ToBytes(envelope.nonce);
  const expectedMac = base64ToBytes(envelope.mac);
  const ciphertext = base64ToBytes(envelope.ciphertext);

  if (salt.length !== 16 || nonce.length !== 12 || expectedMac.length !== 32) {
    throw new Error('Corrupted backup header fields.');
  }

  const keyMaterial = pbkdf2Sha256(
    utf8ToBytes(trimmed),
    salt,
    envelope.iterations,
    64
  );
  const encKey = keyMaterial.subarray(0, 32);
  const macKey = keyMaterial.subarray(32, 64);

  const computedMac = hmacSha256(
    macKey,
    buildMacInput(envelope.version, envelope.iterations, salt, nonce, ciphertext)
  );

  if (!constantTimeEqual(computedMac, expectedMac)) {
    throw new Error(
      'Incorrect passphrase or corrupted/tampered backup file.'
    );
  }

  const plaintextBytes = chacha20Xor(encKey, nonce, 1, ciphertext);
  return bytesToUtf8(plaintextBytes);
}
