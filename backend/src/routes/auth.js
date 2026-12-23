const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createHash, randomBytes } = require('crypto');
const { auth } = require('../middleware/auth');
const { isEmailConfigured, sendPasswordResetEmail, sendWelcomeEmail } = require('../services/password-reset-email');
const prisma = new PrismaClient();
const passwordResetRequestMessage = 'If an account exists for that email, a password reset link has been sent.';

router.get('/profile', auth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ message: 'Profile not found' });
    res.json(user);
  } catch {
    res.status(500).json({ message: 'Could not load profile' });
  }
});

router.patch('/profile', auth, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100)
      return res.status(400).json({ message: 'Name is required and must be 100 characters or fewer' });
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { name },
      select: { id: true, name: true, email: true, createdAt: true },
    });
    res.json(user);
  } catch {
    res.status(500).json({ message: 'Could not update profile' });
  }
});

router.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 8)
      return res.status(400).json({ message: 'Name, valid email and password (minimum 8 characters) are required' });
    const normalizedEmail = email.trim().toLowerCase();
    if (await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } }))
      return res.status(409).json({ message: 'Email is already registered' });
    const user = await prisma.user.create({
      data: { name: name.trim(), email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12) },
      select: { id: true, name: true, email: true },
    });
    let welcomeEmailSent = false;
    let welcomeEmailMessage = 'Your account was created, but a welcome email could not be sent because email delivery is not configured on the server.';
    if (!isEmailConfigured()) {
      console.warn('Signup welcome email skipped because SMTP is not configured.');
    } else {
      try {
        await sendWelcomeEmail(user.email, user.name);
        welcomeEmailSent = true;
        welcomeEmailMessage = 'Your account is ready. A welcome email was sent.';
      } catch (error) {
        console.error('Could not send welcome email:', error);
        welcomeEmailMessage = 'Your account was created, but the welcome email could not be sent. Please check server email settings and try again.';
      }
    }
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({
      token,
      user: { id: user.id, name: user.name, email: user.email },
      welcomeEmailSent,
      message: welcomeEmailMessage,
    });
  } catch (error) {
    console.error('Could not create account:', error);
    res.status(500).json({ message: 'Could not create account' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email: String(email || '').trim().toLowerCase() },
      select: { id: true, name: true, email: true, passwordHash: true },
    });
    if (!user || !(await bcrypt.compare(password || '', user.passwordHash)))
      return res.status(401).json({ message: 'Invalid email or password' });
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    console.error('Could not log in:', error);
    res.status(500).json({ message: 'Could not log in' });
  }
});

router.post('/forgot-password', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return res.status(400).json({ message: 'Enter a valid email address' });
  if (!isEmailConfigured())
    return res.status(503).json({
      message: 'Password reset email is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in backend/.env, then restart the backend.',
    });

  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) return res.json({ message: passwordResetRequestMessage });

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    try {
      await sendPasswordResetEmail(email, token);
    } catch (error) {
      console.error('Could not send password reset email:', error);
      try {
        await prisma.user.updateMany({
          where: { id: user.id, passwordResetTokenHash: tokenHash },
          data: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
        });
      } catch (cleanupError) {
        console.error('Could not clear unsent password reset token:', cleanupError);
      }
      return res.status(503).json({ message: 'Could not send password reset email. Please try again later.' });
    }

    res.json({ message: passwordResetRequestMessage });
  } catch (error) {
    console.error('Could not request password reset:', error);
    res.status(500).json({ message: 'Could not request password reset' });
  }
});

router.post('/reset-password', async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[a-f0-9]{64}$/i.test(token) || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
    return res.status(400).json({ message: 'Use a valid reset link and a password between 8 and 72 bytes' });

  try {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const now = new Date();
    const user = await prisma.user.findFirst({
      where: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { gt: now } },
      select: { id: true },
    });
    if (!user) return res.status(400).json({ message: 'This password reset link is invalid or has expired' });

    const passwordHash = await bcrypt.hash(password, 12);
    const updated = await prisma.user.updateMany({
      where: {
        id: user.id,
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { gt: new Date() },
      },
      data: {
        passwordHash,
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
      },
    });
    if (!updated.count)
      return res.status(400).json({ message: 'This password reset link is invalid or has expired' });

    res.json({ message: 'Password updated. Sign in with your new password.' });
  } catch (error) {
    console.error('Could not reset password:', error);
    res.status(500).json({ message: 'Could not reset password' });
  }
});

module.exports = router;
