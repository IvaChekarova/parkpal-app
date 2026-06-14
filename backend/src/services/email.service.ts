import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<void> {
  await transporter.sendMail({
    from: `"ParkPal" <${process.env.EMAIL_USER}>`,
    to,
    subject: 'ParkPal Password Reset',
    text: [
      'Hello,',
      '',
      'We received a request to reset your password.',
      '',
      'Click the link below:',
      '',
      resetLink,
      '',
      'This link expires in 1 hour.',
      '',
      'If you did not request a password reset, ignore this email.',
      '',
      'ParkPal Team',
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#f9fafb;border-radius:12px;">
        <div style="text-align:center;margin-bottom:24px;">
          <div style="display:inline-block;background:#3B82F6;border-radius:16px;padding:14px 24px;">
            <span style="color:#fff;font-size:22px;font-weight:800;letter-spacing:-0.5px;">🅿 ParkPal</span>
          </div>
        </div>

        <div style="background:#fff;border-radius:12px;padding:32px;border:1px solid #e5e7eb;">
          <h2 style="color:#111827;margin:0 0 16px;">Password Reset</h2>
          <p style="color:#4b5563;margin:0 0 12px;">Hello,</p>
          <p style="color:#4b5563;margin:0 0 24px;">
            We received a request to reset your ParkPal account password.
            Click the button below to choose a new password.
          </p>

          <div style="text-align:center;margin:32px 0;">
            <a href="${resetLink}"
               style="background:#3B82F6;color:#fff;padding:14px 32px;border-radius:8px;
                      text-decoration:none;font-weight:700;font-size:16px;display:inline-block;">
              Reset Password
            </a>
          </div>

          <p style="color:#6b7280;font-size:13px;margin:0 0 8px;">
            Or copy and open this link manually:
          </p>
          <p style="color:#3B82F6;font-size:13px;word-break:break-all;margin:0 0 24px;">
            ${resetLink}
          </p>

          <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 20px;" />
          <p style="color:#9ca3af;font-size:12px;margin:0 0 4px;">⏱ This link expires in <strong>1 hour</strong>.</p>
          <p style="color:#9ca3af;font-size:12px;margin:0;">
            If you did not request a password reset, you can safely ignore this email.
          </p>
        </div>

        <p style="text-align:center;color:#9ca3af;font-size:12px;margin:16px 0 0;">
          ParkPal Team
        </p>
      </div>
    `,
  });
}
