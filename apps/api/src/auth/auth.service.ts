import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from 'node:crypto';
import { SignJWT } from 'jose';
import { DatabaseService } from '../config/database.service.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    nodeScrypt(password, salt, 64, (error, key) => (error ? reject(error) : resolve(key as Buffer))),
  );
}
@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}
  private async hashPassword(password: string) {
    const salt = randomBytes(16);
    const hash = await scrypt(password, salt);
    return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
  }
  private async verifyPassword(password: string, encoded: string) {
    const parts = encoded.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const expected = Buffer.from(parts[2], 'base64url');
    const actual = await scrypt(password, Buffer.from(parts[1], 'base64url'));
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
  private tokenHash(token: string) {
    return createHash('sha256').update(token).digest();
  }
  private async issueVerification(userId: string, email: string) {
    const token = randomBytes(32).toString('base64url');
    await this.db.query(
      `INSERT INTO customer_email_verification_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '24 hours')`,
      [userId, this.tokenHash(token)],
    );
    const deliveryUrl = this.config.get<string>('EMAIL_VERIFICATION_DELIVERY_URL');
    if (deliveryUrl) {
      const response = await fetch(deliveryUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.get<string>('EMAIL_VERIFICATION_API_KEY') ?? ''}`,
        },
        body: JSON.stringify({
          template: 'FATU_CUSTOMER_VERIFY_EMAIL',
          recipient: email,
          verificationUrl: `${this.config.getOrThrow<string>('PUBLIC_BASE_URL')}/verify-email?token=${encodeURIComponent(token)}`,
        }),
      });
      if (!response.ok)
        throw new ConflictException(
          'Account was created, but verification email delivery failed. Use resend verification.',
        );
      return { verificationRequired: true, delivery: 'EMAIL' };
    }
    if (this.config.get<string>('APP_ENVIRONMENT') === 'production')
      throw new ConflictException('Email verification delivery is not configured.');
    return { verificationRequired: true, delivery: 'DEVELOPMENT_ONLY', developmentVerificationToken: token };
  }
  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await this.hashPassword(dto.password);
    let record: { userId: string; customerId: string };
    try {
      record = await this.db.transaction(async (client) => {
        const user = await client.query<{ id: string }>(
          `INSERT INTO users(email,password_hash,user_type,status,mfa_enabled) VALUES($1,$2,'CUSTOMER','PENDING',false) RETURNING id`,
          [email, passwordHash],
        );
        const customer = await client.query<{ id: string }>(
          `INSERT INTO customers(user_id,first_name,last_name,email,phone,is_guest) VALUES($1,$2,$3,$4,$5,false) RETURNING id`,
          [user.rows[0].id, dto.firstName.trim(), dto.lastName.trim(), email, dto.phone.trim()],
        );
        return { userId: user.rows[0].id, customerId: customer.rows[0].id };
      });
    } catch (error: any) {
      if (error?.code === '23505') throw new ConflictException('An account already exists for this email.');
      throw error;
    }
    const verification = await this.issueVerification(record.userId, email);
    return { ok: true, customerId: record.customerId, ...verification };
  }
  async resend(emailInput: string) {
    const email = emailInput.trim().toLowerCase();
    const found = await this.db.query<{ id: string; status: string }>(
      `SELECT id,status::text FROM users WHERE email=$1 AND user_type='CUSTOMER'`,
      [email],
    );
    if (!found.rowCount || found.rows[0].status === 'ACTIVE')
      return { ok: true, message: 'If a pending account exists, a verification message will be sent.' };
    await this.db.query(
      `UPDATE customer_email_verification_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL`,
      [found.rows[0].id],
    );
    await this.issueVerification(found.rows[0].id, email);
    return { ok: true, message: 'If a pending account exists, a verification message will be sent.' };
  }
  async verifyEmail(token: string) {
    const hash = this.tokenHash(token);
    const result = await this.db.transaction(async (client) => {
      const found = await client.query<{ id: string; user_id: string }>(
        `SELECT id,user_id FROM customer_email_verification_tokens WHERE token_hash=$1 AND expires_at>now() AND consumed_at IS NULL FOR UPDATE`,
        [hash],
      );
      if (!found.rowCount) throw new UnauthorizedException('Verification token is invalid or expired.');
      await client.query(`UPDATE customer_email_verification_tokens SET consumed_at=now() WHERE id=$1`, [
        found.rows[0].id,
      ]);
      await client.query(
        `UPDATE users SET status='ACTIVE',email_verified_at=now(),updated_at=now() WHERE id=$1`,
        [found.rows[0].user_id],
      );
      return found.rows[0].user_id;
    });
    return { ok: true, userId: result, emailVerified: true };
  }
  async login(dto: LoginDto) {
    const result = await this.db.query<{
      user_id: string;
      customer_id: string;
      password_hash: string | null;
      status: string;
    }>(
      `SELECT u.id user_id,c.id customer_id,u.password_hash,u.status::text FROM users u JOIN customers c ON c.user_id=u.id WHERE u.email=$1 AND u.user_type='CUSTOMER'`,
      [dto.email.trim().toLowerCase()],
    );
    if (
      !result.rowCount ||
      !result.rows[0].password_hash ||
      !(await this.verifyPassword(dto.password, result.rows[0].password_hash))
    )
      throw new UnauthorizedException('Invalid email or password.');
    if (result.rows[0].status !== 'ACTIVE')
      throw new UnauthorizedException('Verify your email before signing in.');
    const secret = new TextEncoder().encode(this.config.getOrThrow<string>('CUSTOMER_JWT_SECRET'));
    const accessToken = await new SignJWT({ userId: result.rows[0].user_id })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(result.rows[0].customer_id)
      .setIssuer('fatu-kitchen')
      .setAudience('storefront')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(secret);
    await this.db.query(`UPDATE users SET last_login_at=now(),updated_at=now() WHERE id=$1`, [
      result.rows[0].user_id,
    ]);
    return {
      ok: true,
      accessToken,
      tokenType: 'Bearer',
      expiresInSeconds: 604800,
      customerId: result.rows[0].customer_id,
    };
  }
}
