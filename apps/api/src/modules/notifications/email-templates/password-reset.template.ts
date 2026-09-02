export interface PasswordResetTemplateParams {
  resetLink: string;
}

export function buildPasswordResetEmail(
  params: PasswordResetTemplateParams,
): { subject: string; html: string; text: string } {
  const subject = 'Reset your DineLy password';
  const text = [
    'You requested a password reset for your DineLy account.',
    'Use the link below to choose a new password. This link expires in 1 hour.',
    '',
    params.resetLink,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <p>You requested a password reset for your DineLy account.</p>
    <p>Use the link below to choose a new password. This link expires in 1 hour.</p>
    <p><a href="${params.resetLink}">Reset your password</a></p>
    <p>If you did not request this, you can safely ignore this email.</p>
  `.trim();

  return { subject, html, text };
}
