import nodemailer from 'nodemailer';
import { all } from '../db/init.js';

function getSettings() {
  const rows = all('SELECT * FROM settings');
  const settings = {};
  rows.forEach(row => {
    settings[row.key] = row.value;
  });
  return settings;
}

export async function checkAndNotify(product, currentPrice) {
  const settings = getSettings();
  
  if (settings.email_enabled !== 'true') {
    return { notified: false, reason: 'Email disabled' };
  }

  if (!product.target_price) {
    return { notified: false, reason: 'No target price set' };
  }

  if (currentPrice > product.target_price) {
    return { notified: false, reason: 'Price above target' };
  }

  if (!settings.smtp_user || !settings.notify_email) {
    return { notified: false, reason: 'Email not configured' };
  }

  const transporter = nodemailer.createTransport({
    host: settings.smtp_host,
    port: parseInt(settings.smtp_port) || 587,
    secure: settings.smtp_port === '465',
    auth: {
      user: settings.smtp_user,
      pass: settings.smtp_pass,
    },
  });

  const savings = product.target_price - currentPrice;
  const percentage = Math.round((savings / product.target_price) * 100);

  const mailOptions = {
    from: settings.smtp_from || settings.smtp_user,
    to: settings.notify_email,
    subject: `Price Alert: ${product.title} is now ${currentPrice} ${product.currency}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2ecc71;">Price Target Reached!</h2>
        <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0;">${product.title}</h3>
          <p><strong>Current Price:</strong> <span style="font-size: 24px; color: #2ecc71;">${currentPrice} ${product.currency}</span></p>
          <p><strong>Your Target:</strong> ${product.target_price} ${product.currency}</p>
          <p><strong>You Save:</strong> ${savings.toFixed(2)} ${product.currency} (${percentage}%)</p>
        </div>
        <a href="${product.url}" style="display: inline-block; background: #3498db; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">View Product</a>
        <p style="color: #666; margin-top: 20px;">This notification was sent by your Price Tracker app.</p>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return { notified: true };
  } catch (error) {
    console.error('Email send failed:', error);
    return { notified: false, reason: error.message };
  }
}
