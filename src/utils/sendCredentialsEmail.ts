import config from "../config";
import { transpoter } from "../lib/nodemailer";
import { AccountType, userCredentialsEmailTemplate } from "./emailTamplates";
import { verifyPassword } from "./password";

interface IAccountOwner {
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
}

/**
 * Welcome email with the login ID, sent once the profile and its ID exist.
 *
 * Only the hash is stored, so the form sends the password that was set in its first
 * step. It goes into the email only if it really is the password of this account.
 *
 * The account is already saved here, so a mail problem must not fail the request:
 * the result says whether the email was accepted.
 */
export const sendCredentialsEmail = async (
  accountType: AccountType,
  uid: string,
  user: IAccountOwner,
  initialPassword?: string,
) => {
  try {
    const isCorrect =
      !!initialPassword &&
      (await verifyPassword(initialPassword, user.passwordHash));

    await transpoter.sendMail({
      from: config.email_sender,
      to: user.email,
      subject: `Welcome to Khulna University - Your ${accountType} Account Details`,
      html: userCredentialsEmailTemplate(
        accountType,
        uid,
        user.name,
        user.email,
        user.phone,
        isCorrect ? initialPassword : undefined,
      ),
    });
    return true;
  } catch (error) {
    console.error(
      `Welcome email for ${uid} was not sent:`,
      error instanceof Error ? error.message : error,
    );
    return false;
  }
};
