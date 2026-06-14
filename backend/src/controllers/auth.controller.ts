import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import { sendPasswordResetEmail } from '../services/email.service';

const generateToken = (id: string, email: string, role: string) => {
  return jwt.sign({ id, email, role }, process.env.JWT_SECRET as string, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

export const register = async (req: Request, res: Response) => {
  try {
    const { fullName, email, password, role } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ message: 'Email already in use' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userRole = role === 'OWNER' ? 'OWNER' : 'DRIVER';

    const user = await prisma.user.create({
      data: { fullName, email, passwordHash, role: userRole as any },
      select: { id: true, fullName: true, email: true, role: true, status: true, profileImageUrl: true, createdAt: true },
    });

    if (userRole === 'OWNER') {
      await prisma.ownerProfile.create({ data: { userId: user.id } });
    }

    const token = generateToken(user.id, user.email, user.role);
    return res.status(201).json({ token, user });
  } catch (error) {
    throw new AppError('Registration failed', 500);
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ message: 'Invalid email or password' });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: 'Invalid email or password' });

    const token = generateToken(user.id, user.email, user.role);
    return res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        profileImageUrl: user.profileImageUrl,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    throw new AppError('Login failed', 500);
  }
};

// ── Forgot Password ───────────────────────────────────────────────────────────

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });

    // Always respond the same way to prevent email enumeration
    const generic = { message: 'If this email is registered you will receive a password reset link shortly.' };

    if (!user) return res.json(generic);

    // Invalidate any existing unused tokens for this user
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, used: false },
      data:  { used: true },
    });

    const token     = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.passwordResetToken.create({
      data: { token, userId: user.id, expiresAt },
    });

    // HTTP link — clickable in email clients (then redirects to parkpal:// deep link)
    const backendUrl = process.env.BACKEND_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
    const resetLink  = `${backendUrl}/auth/reset?token=${token}`;
    try {
      await sendPasswordResetEmail(user.email, resetLink);
      console.log(`[Auth] Password reset email sent to ${user.email}`);
    } catch (emailError: any) {
      // Log the real error so you can debug (wrong credentials, etc.)
      console.error(`[Auth] Failed to send email to ${user.email}:`, emailError?.message);
      console.error('[Auth] Check EMAIL_USER and EMAIL_PASSWORD in .env');
    }

    return res.json(generic);
  } catch (error: any) {
    console.error('[Auth] forgotPassword error:', error?.message);
    throw new AppError('Failed to process password reset request', 500);
  }
};

// ── Reset Password ────────────────────────────────────────────────────────────

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }

    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!resetToken)        return res.status(400).json({ message: 'Invalid or expired reset link' });
    if (resetToken.used)    return res.status(400).json({ message: 'This reset link has already been used' });
    if (new Date() > resetToken.expiresAt) {
      return res.status(400).json({ message: 'This reset link has expired. Please request a new one.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: resetToken.userId },
        data:  { passwordHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data:  { used: true },
      }),
    ]);

    console.log(`[Auth] Password reset for user ${resetToken.userId}`);
    return res.json({ message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (error) {
    throw new AppError('Password reset failed', 500);
  }
};

// GET /auth/reset?token=xxx
// Serves an HTML page that auto-redirects to the parkpal:// deep link.
// This is needed because email clients block custom URL schemes directly.
export const resetRedirect = (req: Request, res: Response) => {
  const { token } = req.query as { token?: string };

  if (!token) {
    return res.status(400).send('<p>Invalid reset link — missing token.</p>');
  }

  const base     = (process.env.APP_DEEP_LINK_BASE ?? 'parkpal:/').replace(/\/$/, '');
  const deepLink = `${base}/reset-password?token=${token}`;

  return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ParkPal — Reset Password</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; background: #0A0E1A; min-height: 100vh;
           display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { background: #111827; border: 1px solid #1E293B; border-radius: 16px;
            padding: 40px 32px; max-width: 440px; width: 100%; }
    .logo { font-size: 26px; font-weight: 800; color: #3B82F6; margin-bottom: 24px; text-align:center; }
    h1   { color: #F1F5F9; font-size: 20px; margin-bottom: 8px; }
    .step { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 20px; }
    .num  { background: #3B82F6; color: #fff; width: 28px; height: 28px; border-radius: 50%;
            display: flex; align-items: center; justify-content: center;
            font-weight: 700; font-size: 13px; flex-shrink: 0; margin-top: 2px; }
    .step-text { color: #94A3B8; font-size: 14px; line-height: 1.6; }
    .step-text strong { color: #F1F5F9; }
    .token-box { background: #0A0E1A; border: 1px solid #3B82F6; border-radius: 10px;
                 padding: 14px 16px; display: flex; align-items: center;
                 gap: 12px; margin: 16px 0 8px; }
    .token { color: #60A5FA; font-family: monospace; font-size: 13px;
             word-break: break-all; flex: 1; }
    button { background: #3B82F6; color: #fff; border: none; border-radius: 8px;
             padding: 10px 18px; cursor: pointer; font-size: 13px; font-weight: 700;
             white-space: nowrap; }
    button:hover { background: #2563EB; }
    .note { color: #475569; font-size: 12px; }
    hr { border: none; border-top: 1px solid #1E293B; margin: 24px 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">🅿 ParkPal</div>
    <h1 style="margin-bottom:24px;">Reset your password</h1>

    <div class="step">
      <div class="num">1</div>
      <div class="step-text">Copy your reset code below</div>
    </div>

    <div class="token-box">
      <span class="token">${token}</span>
      <button onclick="navigator.clipboard.writeText('${token}').then(()=>{ this.textContent='✓ Copied'; this.style.background='#10B981'; })">
        Copy
      </button>
    </div>
    <p class="note" style="margin-bottom:20px;">This code expires in 1 hour.</p>

    <div class="step">
      <div class="num">2</div>
      <div class="step-text">
        Open the <strong>ParkPal app</strong> → tap <strong>Forgot Password?</strong>
        → send your email → paste the code in the <strong>"Have a reset code?"</strong> field
      </div>
    </div>

    <div class="step">
      <div class="num">3</div>
      <div class="step-text">Choose your new password and you're done.</div>
    </div>
  </div>
</body>
</html>`);
};

export const me = async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true, fullName: true, email: true, role: true, status: true,
        profileImageUrl: true, phoneNumber: true, createdAt: true,
        _count: { select: { reservations: true } },
      },
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json(user);
  } catch (error) {
    throw new AppError('Failed to get user', 500);
  }
};
