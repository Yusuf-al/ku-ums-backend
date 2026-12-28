const escapeHtml = (value: string): string => {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
};

export const forgetEmailSendEmailTemplates = (
  otp: string,
  name: string,
  uid: string,
) => {
  const safeName = escapeHtml(name);
  const safeUid = escapeHtml(uid);
  const safeOtp = escapeHtml(otp);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>Reset Your Password | Khulna University</title>
</head>

<body style="margin:0; padding:0; background-color:#f3f6fa; font-family:Arial,Helvetica,sans-serif; color:#263445;">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
    style="background-color:#f3f6fa; padding:36px 12px;">
    <tr>
      <td align="center">

        <!-- Email container -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
          style="max-width:560px; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e5eaf1;">

          <!-- Brand accent -->
          <tr>
            <td style="height:5px; background-color:#00aeef; font-size:0; line-height:0;">
              &nbsp;
            </td>
          </tr>

          <!-- Header -->
          <tr>
            <td align="center" style="padding:30px 24px 24px;">

              <img
                src="https://upload.wikimedia.org/wikipedia/en/1/13/Khulna_University_Logo.svg"
                width="76"
                height="76"
                alt="Khulna University Logo"
                style="display:block; width:76px; height:76px; object-fit:contain; margin:0 auto 14px;"
              />

              <h1 style="margin:0; font-size:22px; line-height:1.4; font-weight:700; color:#12345a;">
                Khulna University
              </h1>

              <p style="margin:5px 0 0; font-size:12px; letter-spacing:1.5px; font-weight:600; color:#64748b; text-transform:uppercase;">
                University Management System
              </p>

              <div style="width:44px; height:3px; margin:18px auto 0; background-color:#f58220; border-radius:3px;">
                &nbsp;
              </div>
            </td>
          </tr>

          <!-- Main content -->
          <tr>
            <td style="padding:8px 32px 32px;">

              <div style="width:52px; height:52px; margin:0 auto 18px; border-radius:50%; background-color:#eaf7ff; text-align:center; line-height:52px; font-size:25px; color:#008dc5;">
                &#128274;
              </div>

              <h2 style="margin:0 0 12px; text-align:center; font-size:24px; line-height:1.4; color:#172b4d;">
                Reset your password
              </h2>

              <p style="margin:0 0 22px; text-align:center; font-size:14px; line-height:1.8; color:#64748b;">
                Hello <strong style="color:#243b53;">${safeName}</strong>,
                <br />
                We received a request to reset the password for your university account.
                Use the verification code below to continue.
              </p>

              <!-- Account information -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                style="margin-bottom:20px; background-color:#f8fafc; border:1px solid #e8edf3; border-radius:10px;">
                <tr>
                  <td style="padding:13px 16px;">
                    <p style="margin:0 0 4px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                      University User ID
                    </p>
                    <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                      ${safeUid}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- OTP block -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                style="background-color:#f0f9ff; border:1px solid #cceeff; border-radius:12px;">
                <tr>
                  <td align="center" style="padding:24px 16px 22px;">

                    <p style="margin:0 0 12px; font-size:12px; font-weight:700; letter-spacing:1.3px; color:#0369a1; text-transform:uppercase;">
                      Your verification code
                    </p>

                    <p style="margin:0; font-size:34px; line-height:1.4; font-weight:700; letter-spacing:9px; color:#075985; font-family:Arial,Helvetica,sans-serif;">
                      ${safeOtp}
                    </p>

                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:16px auto 0;">
                      <tr>
                        <td style="padding:7px 12px; background-color:#ffffff; border:1px solid #dbeafe; border-radius:20px;">
                          <span style="font-size:12px; color:#475569;">
                            &#9201;&nbsp; Expires in <strong style="color:#c2410c;">5 minutes</strong>
                          </span>
                        </td>
                      </tr>
                    </table>

                  </td>
                </tr>
              </table>

              <p style="margin:22px 0 0; font-size:13px; line-height:1.8; color:#64748b;">
                Enter this code on the password reset page to verify your request. For your security, do not share this code with anyone.
              </p>

              <!-- Security notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                style="margin-top:20px; border-left:3px solid #f58220; background-color:#fff8ef;">
                <tr>
                  <td style="padding:13px 15px;">
                    <p style="margin:0; font-size:12px; line-height:1.7; color:#79502a;">
                      <strong>Didn't request a password reset?</strong><br />
                      You can safely ignore this email. Your password will remain unchanged unless you complete the reset process.
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:22px 24px; background-color:#f8fafc; border-top:1px solid #edf1f5;">

              <p style="margin:0 0 6px; font-size:12px; font-weight:600; color:#475569;">
                Khulna University
              </p>

              <p style="margin:0 0 12px; font-size:11px; line-height:1.7; color:#94a3b8;">
                This is an automated security email. Please do not reply to this message.
              </p>

              <p style="margin:0; font-size:10px; color:#a0aaba;">
                &copy; ${new Date().getFullYear()} Khulna University. All rights reserved.
              </p>

            </td>
          </tr>

        </table>

        <p style="max-width:480px; margin:18px auto 0; text-align:center; font-size:10px; line-height:1.6; color:#a0aaba;">
          This email contains account verification information intended for the registered user.
        </p>

      </td>
    </tr>
  </table>

</body>
</html>
`;
};

export type AccountType = "Student" | "Teacher" | "Staff";

export const userCredentialsEmailTemplate = (
  accountType: AccountType,
  uniId: string,
  name: string,
  email: string,
  phone: string,
  /** Left out when it is not known */
  initialPassword?: string,
) => {
  const safeUniId = escapeHtml(uniId);
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone);
  const safePassword = initialPassword ? escapeHtml(initialPassword) : null;
  const account = accountType.toLowerCase();

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <title>${accountType} Account Credentials | Khulna University</title>
</head>

<body style="margin:0; padding:0; background-color:#f3f6fa; font-family:Arial,Helvetica,sans-serif; color:#263445;">

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
        style="background-color:#f3f6fa; padding:36px 12px;">
        <tr>
            <td align="center">

                <!-- Email container -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                    style="max-width:560px; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e5eaf1;">

                    <!-- Brand accent -->
                    <tr>
                        <td style="height:5px; background-color:#00aeef; font-size:0; line-height:0;">
                            &nbsp;
                        </td>
                    </tr>

                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding:30px 24px 24px;">

                            <img
                                src="https://upload.wikimedia.org/wikipedia/en/1/13/Khulna_University_Logo.svg"
                                width="76"
                                height="76"
                                alt="Khulna University Logo"
                                style="display:block; width:76px; height:76px; object-fit:contain; margin:0 auto 14px;"
                            />

                            <h1 style="margin:0; font-size:22px; line-height:1.4; font-weight:700; color:#12345a;">
                                Khulna University
                            </h1>

                            <p style="margin:5px 0 0; font-size:12px; letter-spacing:1.5px; font-weight:600; color:#64748b; text-transform:uppercase;">
                                University Management System
                            </p>

                            <div style="width:44px; height:3px; margin:18px auto 0; background-color:#f58220; border-radius:3px;">
                                &nbsp;
                            </div>
                        </td>
                    </tr>

                    <!-- Main content -->
                    <tr>
                        <td style="padding:8px 32px 32px;">

                            <!-- Welcome icon -->
                            <div style="width:52px; height:52px; margin:0 auto 18px; border-radius:50%; background-color:#eaf7ff; text-align:center; line-height:52px; font-size:25px; color:#008dc5;">
                                &#127891;
                            </div>

                            <h2 style="margin:0 0 12px; text-align:center; font-size:24px; line-height:1.4; color:#172b4d;">
                                Welcome to Khulna University!
                            </h2>

                            <p style="margin:0 0 24px; text-align:center; font-size:14px; line-height:1.8; color:#64748b;">
                                Dear <strong style="color:#243b53;">${safeName}</strong>,
                                <br />
                                Your ${account} account has been successfully created.
                                We are delighted to welcome you to Khulna University.
                                Below are your registered account details and initial login credentials.
                            </p>

                            <!-- Login ID -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-bottom:20px; background-color:#f0f9ff; border:1px solid #cceeff; border-radius:12px;">
                                <tr>
                                    <td align="center" style="padding:20px 16px;">

                                        <p style="margin:0 0 8px; font-size:11px; font-weight:700; letter-spacing:1.2px; color:#0369a1; text-transform:uppercase;">
                                            Your University ${accountType} ID
                                        </p>

                                        <p style="margin:0; font-size:28px; line-height:1.4; font-weight:700; letter-spacing:2px; color:#075985; word-break:break-word;">
                                            ${safeUniId}
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- Account information -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="background-color:#f8fafc; border:1px solid #e8edf3; border-radius:10px;">

                                <!-- Name -->
                                <tr>
                                    <td style="padding:15px 16px; border-bottom:1px solid #e8edf3;">

                                        <p style="margin:0 0 5px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            ${accountType} Name
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                                            ${safeName}
                                        </p>

                                    </td>
                                </tr>

                                <!-- Email -->
                                <tr>
                                    <td style="padding:15px 16px; border-bottom:1px solid #e8edf3;">

                                        <p style="margin:0 0 5px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            Email Address
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                                            ${safeEmail}
                                        </p>

                                    </td>
                                </tr>

                                <!-- Phone -->
                                <tr>
                                    <td style="padding:15px 16px;">

                                        <p style="margin:0 0 5px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            Phone Number
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155;">
                                            ${safePhone}
                                        </p>

                                    </td>
                                </tr>

                            </table>

                            <!-- Login Credentials -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-top:20px; background-color:#f0f9ff; border:1px solid #cceeff; border-radius:12px;">

                                <tr>
                                    <td style="padding:20px 18px;">

                                        <p style="margin:0 0 16px; font-size:13px; font-weight:700; color:#075985;">
                                            &#128274; Your Login Credentials
                                        </p>

                                        <p style="margin:0 0 7px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#64748b;">
                                            Login ID
                                        </p>

                                        <div style="padding:12px 14px; margin-bottom:15px; background-color:#ffffff; border:1px solid #dbeafe; border-radius:8px;">
                                            <p style="margin:0; font-size:14px; font-weight:600; color:#075985; word-break:break-word;">
                                                ${safeUniId}
                                            </p>
                                        </div>

                                        <p style="margin:0 0 7px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#64748b;">
                                            Initial Password
                                        </p>

                                        <div style="padding:13px 14px; background-color:#ffffff; border:1px dashed #7dd3fc; border-radius:8px;">
                                            <p style="margin:0; font-size:18px; font-weight:700; letter-spacing:1px; color:#075985; word-break:break-all;">
                                                ${safePassword ?? "Ask your administrator, or use Forgot password on the login page"}
                                            </p>
                                        </div>

                                        <p style="margin:14px 0 0; font-size:12px; line-height:1.8; color:#475569;">
                                            Use your ${accountType} ID or registered email address and ${safePassword ? "the initial password above" : "your password"} to sign in to your ${account} account.
                                        </p>

                                    </td>
                                </tr>

                            </table>

                            <!-- Security notice -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-top:22px; border-left:3px solid #f58220; background-color:#fff8ef;">

                                <tr>
                                    <td style="padding:14px 15px;">

                                        <p style="margin:0 0 5px; font-size:12px; font-weight:700; color:#79502a;">
                                            Important Security Notice
                                        </p>

                                        <p style="margin:0; font-size:12px; line-height:1.8; color:#79502a;">
                                            ${safePassword ? "This is your initial account password. " : ""}For your account security, please change your password immediately after your first login. Never share your password with anyone.
                                        </p>

                                    </td>
                                </tr>

                            </table>

                            <!-- Closing message -->
                            <p style="margin:22px 0 0; text-align:center; font-size:13px; line-height:1.8; color:#64748b;">
                                ${accountType === "Student" ? "We wish you a successful and rewarding academic journey at Khulna University!" : "We are glad to have you with us at Khulna University!"}
                            </p>

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td align="center" style="padding:22px 24px; background-color:#f8fafc; border-top:1px solid #edf1f5;">

                            <p style="margin:0 0 6px; font-size:12px; font-weight:600; color:#475569;">
                                Khulna University
                            </p>

                            <p style="margin:0 0 12px; font-size:11px; line-height:1.7; color:#94a3b8;">
                                This is an automated account notification email. Please do not reply to this message.
                            </p>

                            <p style="margin:0; font-size:10px; color:#a0aaba;">
                                &copy; ${new Date().getFullYear()} Khulna University. All rights reserved.
                            </p>

                        </td>
                    </tr>

                </table>

                <!-- Bottom note -->
                <p style="max-width:480px; margin:18px auto 0; text-align:center; font-size:10px; line-height:1.6; color:#a0aaba;">
                    This email contains confidential account information intended only for its registered owner.
                </p>

            </td>
        </tr>
    </table>

</body>
</html>
`;
};

export const emailVerificationOtpTemplate = (
  otp: string,
  uid: string,
  name: string,
) => {
  const safeOtp = escapeHtml(otp);
  const safeUid = escapeHtml(uid);
  const safeName = escapeHtml(name);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <title>Verify Your Email | Khulna University</title>
</head>

<body style="margin:0; padding:0; background-color:#f3f6fa; font-family:Arial,Helvetica,sans-serif; color:#263445;">

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
        style="background-color:#f3f6fa; padding:36px 12px;">
        <tr>
            <td align="center">

                <!-- Email container -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                    style="max-width:560px; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e5eaf1;">

                    <!-- Brand accent -->
                    <tr>
                        <td style="height:5px; background-color:#00aeef; font-size:0; line-height:0;">
                            &nbsp;
                        </td>
                    </tr>

                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding:30px 24px 24px;">

                            <img
                                src="https://upload.wikimedia.org/wikipedia/en/1/13/Khulna_University_Logo.svg"
                                width="76"
                                height="76"
                                alt="Khulna University Logo"
                                style="display:block; width:76px; height:76px; object-fit:contain; margin:0 auto 14px;"
                            />

                            <h1 style="margin:0; font-size:22px; line-height:1.4; font-weight:700; color:#12345a;">
                                Khulna University
                            </h1>

                            <p style="margin:5px 0 0; font-size:12px; letter-spacing:1.5px; font-weight:600; color:#64748b; text-transform:uppercase;">
                                University Management System
                            </p>

                            <div style="width:44px; height:3px; margin:18px auto 0; background-color:#f58220; border-radius:3px;">
                                &nbsp;
                            </div>

                        </td>
                    </tr>

                    <!-- Main content -->
                    <tr>
                        <td style="padding:8px 32px 32px;">

                            <!-- Verification icon -->
                            <div style="width:52px; height:52px; margin:0 auto 18px; border-radius:50%; background-color:#eaf7ff; text-align:center; line-height:52px; font-size:25px; color:#008dc5;">
                                &#9993;
                            </div>

                            <h2 style="margin:0 0 12px; text-align:center; font-size:24px; line-height:1.4; color:#172b4d;">
                                Verify Your Email Address
                            </h2>

                            <p style="margin:0 0 22px; text-align:center; font-size:14px; line-height:1.8; color:#64748b;">
                                Hello <strong style="color:#243b53;">${safeName}</strong>,
                                <br />
                                Thank you for registering with Khulna University.
                                To complete your registration, please verify your email address using the verification code below.
                            </p>

                            <!-- Account information -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-bottom:20px; background-color:#f8fafc; border:1px solid #e8edf3; border-radius:10px;">
                                <tr>
                                    <td style="padding:13px 16px;">

                                        <p style="margin:0 0 4px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            University User ID
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                                            ${safeUid}
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- OTP block -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="background-color:#f0f9ff; border:1px solid #cceeff; border-radius:12px;">
                                <tr>
                                    <td align="center" style="padding:24px 16px 22px;">

                                        <p style="margin:0 0 12px; font-size:12px; font-weight:700; letter-spacing:1.3px; color:#0369a1; text-transform:uppercase;">
                                            Your Email Verification Code
                                        </p>

                                        <p style="margin:0; font-size:34px; line-height:1.4; font-weight:700; letter-spacing:9px; color:#075985; font-family:Arial,Helvetica,sans-serif;">
                                            ${safeOtp}
                                        </p>

                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:16px auto 0;">
                                            <tr>
                                                <td style="padding:7px 12px; background-color:#ffffff; border:1px solid #dbeafe; border-radius:20px;">

                                                    <span style="font-size:12px; color:#475569;">
                                                        &#9201;&nbsp; Expires in <strong style="color:#c2410c;">5 minutes</strong>
                                                    </span>

                                                </td>
                                            </tr>
                                        </table>

                                    </td>
                                </tr>
                            </table>

                            <p style="margin:22px 0 0; font-size:13px; line-height:1.8; color:#64748b;">
                                Enter this code on the email verification page to complete your registration. For your security, do not share this code with anyone.
                            </p>

                            <!-- Security notice -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-top:20px; border-left:3px solid #f58220; background-color:#fff8ef;">
                                <tr>
                                    <td style="padding:13px 15px;">

                                        <p style="margin:0; font-size:12px; line-height:1.7; color:#79502a;">
                                            <strong>Didn't request this verification code?</strong><br />
                                            You can safely ignore this email. Your email address will not be verified unless you complete the verification process.
                                        </p>

                                    </td>
                                </tr>
                            </table>

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td align="center" style="padding:22px 24px; background-color:#f8fafc; border-top:1px solid #edf1f5;">

                            <p style="margin:0 0 6px; font-size:12px; font-weight:600; color:#475569;">
                                Khulna University
                            </p>

                            <p style="margin:0 0 12px; font-size:11px; line-height:1.7; color:#94a3b8;">
                                This is an automated verification email. Please do not reply to this message.
                            </p>

                            <p style="margin:0; font-size:10px; color:#a0aaba;">
                                &copy; ${new Date().getFullYear()} Khulna University. All rights reserved.
                            </p>

                        </td>
                    </tr>

                </table>

                <p style="max-width:480px; margin:18px auto 0; text-align:center; font-size:10px; line-height:1.6; color:#a0aaba;">
                    This email contains account verification information intended for the registered user.
                </p>

            </td>
        </tr>
    </table>

</body>
</html>
`;
};

export const emailVerificationSuccessTemplate = (uid: string, name: string) => {
  const safeUid = escapeHtml(uid);
  const safeName = escapeHtml(name);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <title>Email Verified Successfully | Khulna University</title>
</head>

<body style="margin:0; padding:0; background-color:#f3f6fa; font-family:Arial,Helvetica,sans-serif; color:#263445;">

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
        style="background-color:#f3f6fa; padding:36px 12px;">
        <tr>
            <td align="center">

                <!-- Email container -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                    style="max-width:560px; background-color:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e5eaf1;">

                    <!-- Brand accent -->
                    <tr>
                        <td style="height:5px; background-color:#00aeef; font-size:0; line-height:0;">
                            &nbsp;
                        </td>
                    </tr>

                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding:30px 24px 24px;">

                            <img
                                src="https://upload.wikimedia.org/wikipedia/en/1/13/Khulna_University_Logo.svg"
                                width="76"
                                height="76"
                                alt="Khulna University Logo"
                                style="display:block; width:76px; height:76px; object-fit:contain; margin:0 auto 14px;"
                            />

                            <h1 style="margin:0; font-size:22px; line-height:1.4; font-weight:700; color:#12345a;">
                                Khulna University
                            </h1>

                            <p style="margin:5px 0 0; font-size:12px; letter-spacing:1.5px; font-weight:600; color:#64748b; text-transform:uppercase;">
                                University Management System
                            </p>

                            <div style="width:44px; height:3px; margin:18px auto 0; background-color:#f58220; border-radius:3px;">
                                &nbsp;
                            </div>

                        </td>
                    </tr>

                    <!-- Main content -->
                    <tr>
                        <td style="padding:8px 32px 32px;">

                            <!-- Success icon -->
                            <div style="width:58px; height:58px; margin:0 auto 18px; border-radius:50%; background-color:#e8f8ef; text-align:center; line-height:58px; font-size:30px; color:#15803d;">
                                &#10003;
                            </div>

                            <h2 style="margin:0 0 12px; text-align:center; font-size:24px; line-height:1.4; color:#172b4d;">
                                Email Verified Successfully!
                            </h2>

                            <p style="margin:0 0 24px; text-align:center; font-size:14px; line-height:1.8; color:#64748b;">
                                Congratulations, <strong style="color:#243b53;">${safeName}</strong>!
                                <br />
                                Your email address has been successfully verified. Your account is now one step closer to being ready for use.
                            </p>

                            <!-- Verification status -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-bottom:20px; background-color:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px;">
                                <tr>
                                    <td align="center" style="padding:20px 16px;">

                                        <p style="margin:0 0 8px; font-size:11px; font-weight:700; letter-spacing:1.2px; color:#15803d; text-transform:uppercase;">
                                            Email Verification Status
                                        </p>

                                        <p style="margin:0; font-size:18px; line-height:1.4; font-weight:700; color:#166534;">
                                            &#10003; Verified
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- Account information -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="background-color:#f8fafc; border:1px solid #e8edf3; border-radius:10px;">
                                <tr>
                                    <td style="padding:15px 16px; border-bottom:1px solid #e8edf3;">

                                        <p style="margin:0 0 5px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            Student Name
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                                            ${safeName}
                                        </p>

                                    </td>
                                </tr>

                                <tr>
                                    <td style="padding:15px 16px;">

                                        <p style="margin:0 0 5px; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; color:#94a3b8;">
                                            University User ID
                                        </p>

                                        <p style="margin:0; font-size:14px; font-weight:600; color:#334155; word-break:break-word;">
                                            ${safeUid}
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- Confirmation message -->
                            <p style="margin:22px 0 0; font-size:13px; line-height:1.8; color:#64748b;">
                                Thank you for completing your email verification. You can now proceed with the next steps of your university account setup.
                            </p>

                            <!-- Security notice -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
                                style="margin-top:20px; border-left:3px solid #f58220; background-color:#fff8ef;">
                                <tr>
                                    <td style="padding:13px 15px;">

                                        <p style="margin:0; font-size:12px; line-height:1.7; color:#79502a;">
                                            <strong>Account Security</strong><br />
                                            Keep your account credentials private and never share your password or verification codes with anyone.
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <p style="margin:22px 0 0; text-align:center; font-size:13px; line-height:1.8; color:#64748b;">
                                Welcome to Khulna University. We wish you a successful academic journey!
                            </p>

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td align="center" style="padding:22px 24px; background-color:#f8fafc; border-top:1px solid #edf1f5;">

                            <p style="margin:0 0 6px; font-size:12px; font-weight:600; color:#475569;">
                                Khulna University
                            </p>

                            <p style="margin:0 0 12px; font-size:11px; line-height:1.7; color:#94a3b8;">
                                This is an automated account notification email. Please do not reply to this message.
                            </p>

                            <p style="margin:0; font-size:10px; color:#a0aaba;">
                                &copy; ${new Date().getFullYear()} Khulna University. All rights reserved.
                            </p>

                        </td>
                    </tr>

                </table>

                <p style="max-width:480px; margin:18px auto 0; text-align:center; font-size:10px; line-height:1.6; color:#a0aaba;">
                    This email contains account verification information intended for the registered user.
                </p>

            </td>
        </tr>
    </table>

</body>
</html>
`;
};
