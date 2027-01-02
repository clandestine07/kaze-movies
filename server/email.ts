import crypto from 'node:crypto';
import { getEmailOtpSecret, getMailApiKey, MAIL_CONFIG } from './config.ts';

/**
 * Email OTP helpers: HMAC-signed codes (never stored in plaintext — a raw
 * hash of a 6-digit code would be trivially brute-forceable) and delivery
 * through Resend's HTTPS API using only native fetch.
 */

export class MailUnavailableError extends Error {
  readonly status = 503;
  constructor(message: string) {
    super(message);
    this.name = 'MailUnavailableError';
  }
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function otpHmac(email: string, code: string): string {
  const secret = getEmailOtpSecret();
  if (!secret) {
    throw new MailUnavailableError('Email verification secret is not configured on this server.');
  }
  return crypto.createHmac('sha256', secret).update(`register:${email}:${code}`).digest('hex');
}

export function hashOtpCode(email: string, code: string): string {
  return otpHmac(email, code);
}

export function verifyOtpCode(email: string, code: string, expectedHmacHex: string): boolean {
  const actual = Buffer.from(otpHmac(email, code), 'hex');
  const expected = Buffer.from(expectedHmacHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export async function sendRegistrationOtp(email: string, code: string): Promise<void> {
  if (MAIL_CONFIG.provider !== 'resend') {
    throw new MailUnavailableError(`Unsupported mail provider: ${MAIL_CONFIG.provider}`);
  }
  const apiKey = getMailApiKey();
  if (!apiKey) {
    throw new MailUnavailableError('Email sending is not configured on this server yet.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAIL_CONFIG.timeoutMs);
  try {
    const res = await fetch(`${MAIL_CONFIG.baseUrl}/emails`, {
      method: 'POST',
      signal: controller.signal,
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: MAIL_CONFIG.from,
        to: [email],
        subject: 'Your Kaze verification code',
        text: `Your Kaze verification code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
        html: `<p>Your Kaze verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. If you did not request this, ignore this email.</p>`,
      }),
    });
    if (!res.ok) {
      throw new MailUnavailableError(`Email provider request failed (${res.status}).`);
    }
  } catch (err) {
    if (err instanceof MailUnavailableError) throw err;
    throw new MailUnavailableError('Email provider is unreachable. Please try again shortly.');
  } finally {
    clearTimeout(timeout);
  }
}
