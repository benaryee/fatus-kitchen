export interface VerificationEmailSource {
  tokenId: string;
  recipient: string;
  verificationUrl: string;
}

const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );

export function renderVerificationEmail(source: VerificationEmailSource) {
  const subject = "Verify your Fatu's Kitchen account";
  return {
    subject,
    text: `Welcome to Fatu's Kitchen.\n\nConfirm your email address to activate your account:\n${source.verificationUrl}\n\nThis link expires in 24 hours. If you did not create an account, you can ignore this email.\n\nFatu's Kitchen`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#17251f;line-height:1.5"><h1 style="color:#123f32">${escape(subject)}</h1><p>Welcome to Fatu's Kitchen. Confirm your email address to activate your account.</p><p><a href="${escape(source.verificationUrl)}">Verify my email</a></p><p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p><p>Fatu's Kitchen</p></body></html>`,
    messageId: `<verify-${source.tokenId}@fatukitchens.com>`,
  };
}
