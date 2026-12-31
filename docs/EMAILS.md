# Emails

Every email the platform sends, where its text lives and when it goes out.

- **Templates:** `backend/src/integrations/notify/templates/`, one file per topic. A template returns only its content (subject, heading, lines, details, code, button).
- **Design:** `templates/render.ts` turns that into the branded HTML and the plain-text version. Change the look there, once.
- **Preview:** `pnpm email:preview` in `backend/` writes all of them to `backend/.preview/emails.html`. It sends nothing.
- **Sending:** services call `sendNotice` or `sendCustomerNotice` inside `inBackground()`, after the transaction commits. On Vercel, `waitUntil` keeps the function awake until the email is out.
- **Log:** every attempt is a `NotificationLog` row. Templates marked `sensitive` (codes, private links) are stored as `[redacted]`, subject included.

## Add an email

1. Add a function to the right topic file. Mark it `sensitive` if it holds a code or a private link.
2. Add an example to `backend/scripts/email-samples.ts`. A unit test fails without one.
3. Send it with `sendNotice`, and add it to the table below.

Never put free text from a visitor who is not signed in into an email to an address they typed. That is why the sign-up code email has no name in it.

## What is sent

| Event | Customer | Shop | Admin | Rider |
|---|---|---|---|---|
| Sign-up code, welcome | Yes | | | |
| Password reset code, password changed | Yes | Yes | Yes | |
| Order placed | Yes | Yes | Yes | |
| Order confirmed, packed, ready for pickup, out for delivery, delivered | Yes | | | |
| Delivery partner assigned | Yes | | Yes | Yes |
| Order cancelled, return requested | Yes | Unless the shop did it | | |
| Return completed or declined | Yes | | | |
| Customer says they paid by UPI | | Yes | | |
| Payment confirmed by the shop | Yes | | | |
| Pickup waiting (reminder), paid pickup not collected | Reminder | Not collected | | |
| Cash on delivery paused | Yes | | | |
| Shop sign-up | | Yes | Yes | |
| Shop approved, rejected, suspended, reactivated | | Yes | | |
| Settlement paid, low stock, expiring or expired stock | | Yes | | |
| Subscription started, cancelled | Yes | Yes | | |
| Delivery tomorrow, payment due, payment or refund recorded, delivery missed | Yes | | | |
| Stock short for tomorrow's subscriptions | | Yes | | |
| Rider's schedule link | | | | Yes |
| Membership payment claimed | | Yes | | |
| Membership active, refunded or not confirmed, coins at the counter | Yes | | | |
| Help request received, resolved | Yes | | | |
| New help request | | Small issues | Other issues | |
| Reply on a help request | Yes | Yes | Yes | |
| First unread chat message | Yes | Yes | | |

**Ready but not sent yet:** `payment_failed` and `refund_issued`, for the Razorpay webhook (step 4 in [PLAN.md](PLAN.md)).

Email is the main channel until WhatsApp templates are approved. There is no SMS.

## Limits

Resend's free plan sends 3,000 emails a month and at most 100 a day. One delivered order sends about nine, so roughly ten orders a day use it up, and then sign-up codes stop too. Upgrade before real customers.
