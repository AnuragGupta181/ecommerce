import type { EmailContent } from "./types.js";

const KEEP_SECRET = "This code expires in 10 minutes. Never share it with anyone. We will never ask you for it.";
const IGNORE = "If you didn't request this, you can ignore this email.";

/**
 * No name here on purpose: anyone can type any address and any name into the sign-up form, and a
 * name in the text would let them send their own words to a stranger from our domain.
 */
export function signupCode(store: string, code: string): EmailContent {
  return {
    template: "signup_code",
    subject: `${code} is your ${store} code`,
    heading: "Verify your email",
    greeting: "Hi,",
    lines: [`Use this code to finish creating your ${store} account:`],
    code,
    closing: [KEEP_SECRET, IGNORE],
    sensitive: true,
  };
}

export function passwordResetCode(store: string, name: string, code: string): EmailContent {
  return {
    template: "password_reset",
    subject: `${code} is your ${store} code`,
    heading: "Reset your password",
    greeting: `Hi ${name},`,
    lines: ["Use this code to set a new password:"],
    code,
    closing: [KEEP_SECRET, IGNORE],
    sensitive: true,
  };
}

export function passwordChanged(name: string): EmailContent {
  return {
    template: "password_changed",
    subject: "Your password was changed",
    heading: "Your password was changed",
    greeting: `Hi ${name},`,
    lines: ["The password for your account was just changed.", "If this was you, there is nothing to do. If it wasn't, reset your password now and write to us."],
  };
}

export function welcome(store: string, name: string): EmailContent {
  return {
    template: "welcome",
    subject: `Welcome to ${store}`,
    heading: `Welcome to ${store}`,
    greeting: `Hi ${name},`,
    lines: ["Your account is ready. Choose your area to see the shops near you, then place your first order.", "We'll email you here about every order."],
  };
}

export function payLaterPaused(name: string, days: number): EmailContent {
  return {
    template: "pay_later_paused",
    subject: "Cash on delivery is paused on your account",
    heading: "Cash on delivery is paused",
    greeting: `Hi ${name},`,
    lines: [`After several cancelled orders, please pay the shop by UPI before delivery for the next ${days} days.`, "You can still order as usual."],
  };
}
