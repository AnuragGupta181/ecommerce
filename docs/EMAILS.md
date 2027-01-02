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
| Order cancelled | Yes | Unless the shop did it | | |
| Return asked for (code, shop address, last day) | Yes | Yes | | |
| Return finished: new item, money back, refused, or not brought in time | Yes | | | |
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

**Owner's decision, 2027-01-01: stay on Resend Free for the initial phase.** Move to another provider from the list below when the limit gets close.

Resend's free plan sends 3,000 emails a month and at most 100 a day. One delivered order sends 9 (10 if the rider has an email address), so roughly ten orders a day use it up.

- **It does not expire.** Resend calls it a "free-forever plan", and it never turns into a paid plan by itself.
- **At the limit, emails are rejected.** Resend does not queue or retry them, and neither do we. Orders still work, but new customers cannot get a sign-up code, and password resets stop. The daily limit resets at midnight UTC (5:30 am in India).
- **No pay-as-you-go on Free.** It exists only on paid plans, and is off until a team admin turns it on.
- **Pro is a monthly subscription:** $20 for 50,000 emails with no daily limit. With pay-as-you-go on, extra emails cost $0.90 per 1,000, by default up to 5 times the monthly quota.

**When to move:** 70 emails on a normal day (about 7 orders), or before any promotion that could bring many sign-ups. Watch the usage page in Resend.

## Other providers

Checked 2027-01-01; check again before switching. Prices are before tax. "Orders a day" assumes 9 emails an order and no sign-ups.

| Provider | Free | Orders a day on Free | Paid |
|---|---|---|---|
| **Resend** (in use) | 100 a day, 3,000 a month | about 10 | $20 a month for 50,000 |
| **Amazon SES** (first choice later) | Up to $200 of AWS credit for new accounts | | $0.10 per 1,000, no minimum fee, on à la carte pricing. New accounts start on Essentials at $0.16, so switch |
| **ZeptoMail** (Zoho) | First 10,000 emails | | Credits of 10,000 emails, valid 6 months. About $2.50 each (third-party sites; Zoho's page did not show the price) |
| **Brevo** | 300 a day, with Brevo's logo (not confirmed on its pricing page) | about 33 | From $9 a month (not confirmed) |
| **Mailjet** | 200 a day, 6,000 a month | about 22 | $8.10 a month billed yearly, for 8,000 |
| **Mailtrap** | 150 a day, 4,000 a month | about 14 | $15 a month for 10,000 |
| **Cloudflare Email Service** | Not to customers | | Workers Paid plan, then $0.35 per 1,000 after the first 3,000 a month |

| Orders a day | Emails a month | Resend | Amazon SES |
|---|---|---|---|
| 10 | 2,700 | Free, very close to the limit | about $0.27 |
| 50 | 13,500 | $20 | about $1.35 |
| 100 | 27,000 | $20 | about $2.70 |

**Amazon SES needs lead time.** A new account may send only 200 emails a day, and only to verified addresses, until AWS approves production access. AWS gives a first answer within 96 hours and can refuse.

**To switch provider** (no code change, any SMTP service works):

1. Verify `mail.groloindia.com` with the new provider and add its DNS records in Cloudflare. Keep Resend's records until the switch has worked.
2. Change `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` and `SMTP_PASS` on `haat-api`, then redeploy.
3. Test a sign-up code with Gmail and Outlook.

**To send fewer emails instead:** dropping the two admin copies and the "confirmed" and "packed" emails leaves about 5 per order, so Free would last for about 20 orders a day. This needs a small code change.

Sources: [Resend pricing](https://resend.com/pricing), [Resend limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits), [SES pricing](https://aws.amazon.com/ses/pricing/), [SES production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html), [ZeptoMail](https://www.zoho.com/zeptomail/pricing.html), [Brevo](https://www.brevo.com/pricing/), [Mailjet](https://www.mailjet.com/pricing/), [Mailtrap](https://mailtrap.io/pricing/), [Cloudflare](https://developers.cloudflare.com/email-service/platform/pricing/).
