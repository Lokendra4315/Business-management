const nodemailer = require('nodemailer');
const path = require('path');

require('dotenv').config({path: path.resolve(__dirname, '../../.env')});

function isPlaceholder(value) {
  return /^(your-|replace-this|change-me)/i.test(value.trim());
}

function getEmailConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!host || !user || !pass || !from || [host, user, pass, from].some(isPlaceholder)) {
    throw new Error('Configure real SMTP_HOST, SMTP_USER, and SMTP_PASS values in backend/.env');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number');
  }

  return {host, port, user, pass, from};
}

function isEmailConfigured() {
  try {
    getEmailConfig();
    return true;
  } catch {
    return false;
  }
}

function createTransporter() {
  const {host, port, user, pass, from} = getEmailConfig();
  return {
    from,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {user, pass},
    }),
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

async function sendPasswordResetEmail(email, token) {
  const {from, transporter} = createTransporter();
  const scheme = process.env.APP_SCHEME || 'businessmanager';
  if (!/^[a-z][a-z0-9+.-]*$/i.test(scheme)) {
    throw new Error('APP_SCHEME must be a valid URI scheme');
  }

  const resetUrl = `${scheme}://reset-password?token=${encodeURIComponent(token)}`;
  await transporter.sendMail({
    from,
    to: email,
    subject: 'Reset your Business Manager password',
    text: `Use this link to reset your password. It expires in 60 minutes.\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below to reset your Business Manager password. It expires in 60 minutes.</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

async function sendWelcomeEmail(email, name) {
  const {from, transporter} = createTransporter();
  const safeName = escapeHtml(name);
  const text = `Hello ${name},\n\nYour Business Manager account has been created. You can now sign in and manage your business finances.\n\nIf you did not create this account, you can ignore this email.`;
  const html = `<p>Hello ${safeName},</p><p>Your Business Manager account has been created. You can now sign in and manage your business finances.</p><p>If you did not create this account, you can ignore this email.</p>`;

  await transporter.sendMail({
    from,
    to: email,
    subject: 'Welcome to Business Manager',
    text,
    html,
  });
}

module.exports = {isEmailConfigured, sendPasswordResetEmail, sendWelcomeEmail};
