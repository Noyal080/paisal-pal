import { describe, expect, it } from 'vitest';
import {
  bytesToHex,
  chacha20Xor,
  decryptBackupPayload,
  encryptBackupPayload,
  hmacSha256,
  pbkdf2Sha256,
  sha256,
  utf8ToBytes,
} from '../crypto';
import {
  computeLockCooldownRemainingMs,
  hashPin,
  isValidPinFormat,
  MAX_FAILED_PIN_ATTEMPTS,
  verifyPin,
} from '../pinAuth';

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

describe('Pure-TS Cryptographic Primitives (Official Test Vectors)', () => {
  it('matches FIPS 180-4 SHA-256 vectors', () => {
    expect(bytesToHex(sha256(utf8ToBytes('')))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(bytesToHex(sha256(utf8ToBytes('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(
      bytesToHex(
        sha256(
          utf8ToBytes(
            'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'
          )
        )
      )
    ).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });

  it('matches RFC 4231 HMAC-SHA256 test vector #2', () => {
    const key = utf8ToBytes('Jefe');
    const data = utf8ToBytes('what do ya want for nothing?');
    expect(bytesToHex(hmacSha256(key, data))).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'
    );
  });

  it('matches PBKDF2-HMAC-SHA256 test vector (2 iterations)', () => {
    const dk = pbkdf2Sha256(
      utf8ToBytes('password'),
      utf8ToBytes('salt'),
      2,
      32
    );
    expect(bytesToHex(dk)).toBe(
      'ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43'
    );
  });

  it('matches RFC 8439 Section 2.4.2 ChaCha20 encryption test vector', () => {
    const key = hexToBytes(
      '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'
    );
    const nonce = hexToBytes('000000000000004a00000000');
    const plaintext = utf8ToBytes(
      "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it."
    );

    const expectedHex =
      '6e2e359a2568f98041ba0728dd0d6981' +
      'e97e7aec1d4360c20a27afccfd9fae0b' +
      'f91b65c5524733ab8f593dabcd62b357' +
      '1639d624e65152ab8f530c359f0861d8' +
      '07ca0dbf500d6a6156a38e088a22b65e' +
      '52bc514d16ccf806818ce91ab7793736' +
      '5af90bbf74a35be6b40b8eedf2785e42' +
      '874d';

    const ciphertext = chacha20Xor(key, nonce, 1, plaintext);
    expect(bytesToHex(ciphertext)).toBe(expectedHex);

    const roundTrip = chacha20Xor(key, nonce, 1, ciphertext);
    expect(roundTrip).toEqual(plaintext);
  });

  it('encrypts & decrypts Nepali Unicode payloads and detects wrong passphrases or tampering', () => {
    const secret = JSON.stringify({
      merchant: 'भाटभटेनी सुपरमार्केट • रु ४,८५०',
      month: 'मंसिर २०८३',
      amountPaisa: 485000,
    });

    const envelope = encryptBackupPayload(secret, 'MyStrongPass#2083', {
      iterations: 2000,
    });
    expect(envelope.format).toBe('PAISAPAL_ENCRYPTED_BACKUP');
    expect(envelope.ciphertext).not.toContain('485000');

    const decrypted = decryptBackupPayload(envelope, 'MyStrongPass#2083');
    expect(decrypted).toBe(secret);

    // Wrong passphrase must fail MAC verification
    expect(() =>
      decryptBackupPayload(envelope, 'WrongPass#2083')
    ).toThrow(/Incorrect passphrase|tampered/i);

    // Tampered ciphertext must fail MAC verification
    const tamperedCipher = {
      ...envelope,
      ciphertext:
        (envelope.ciphertext[0] === 'A' ? 'B' : 'A') +
        envelope.ciphertext.slice(1),
    };
    expect(() =>
      decryptBackupPayload(tamperedCipher, 'MyStrongPass#2083')
    ).toThrow(/Incorrect passphrase|tampered/i);

    // Tampered KDF iteration header must fail MAC verification
    const tamperedHeader = {
      ...envelope,
      iterations: 2001,
    };
    expect(() =>
      decryptBackupPayload(tamperedHeader, 'MyStrongPass#2083')
    ).toThrow(/Incorrect passphrase|tampered/i);
  });
});

describe('PIN Authentication & Lock Cooldown', () => {
  it('validates 4-6 digit numeric PINs only', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('004829')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12a4')).toBe(false);
  });

  it('hashes and verifies PINs with salted PBKDF2 in constant time', () => {
    const creds1 = hashPin('2580', { iterations: 2000 });
    const creds2 = hashPin('2580', { iterations: 2000 });

    // Distinct random salts produce different hashes for identical PINs
    expect(creds1.salt).not.toBe(creds2.salt);
    expect(creds1.hash).not.toBe(creds2.hash);

    expect(verifyPin('2580', creds1)).toBe(true);
    expect(verifyPin('2581', creds1)).toBe(false);
    expect(verifyPin('0000', creds1)).toBe(false);
    expect(verifyPin('abc', creds1)).toBe(false);
  });

  it('enforces cooldown after max failed attempts', () => {
    const now = 1_000_000;
    expect(computeLockCooldownRemainingMs(3, now + 30_000, now)).toBe(0);
    expect(
      computeLockCooldownRemainingMs(MAX_FAILED_PIN_ATTEMPTS, now + 18_000, now)
    ).toBe(18_000);
    expect(
      computeLockCooldownRemainingMs(MAX_FAILED_PIN_ATTEMPTS, now - 1000, now)
    ).toBe(0);
  });
});
