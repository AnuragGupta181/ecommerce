import type { ReturnNotice } from "../src/integrations/notify/templates/orders.js";
import { emails, type EmailContent, type NotifyOrder, type NotifyRider } from "../src/integrations/notify/templates.js";

const portal = "https://portal.example.com";
const order: NotifyOrder = {
  orderNumber: "GRO-1042",
  payable: 48_500,
  paymentMethod: "COD",
  fulfilment: "DELIVERY",
  shippingAddress: { name: "Rahul Verma", phone: "+919876543210", line1: "12 Market Road", landmark: "City Park", city: "New Delhi", state: "Delhi", pincode: "110001", lat: 28.63, lng: 77.21 },
  items: [
    { productName: "Basmati Rice", variantLabel: "5 kg", quantity: 1, lineTotal: 42_500 },
    { productName: "Milk", variantLabel: "Default", quantity: 2, lineTotal: 6_000 },
  ],
  user: { name: "Rahul", email: "rahul@example.com", phone: "+919876543210" },
};
const rider: NotifyRider = { name: "Aman", phone: "+919812345678", whatsapp: null, email: null, vehicleType: "BIKE", vehicleNumber: "DL 1S 1234" };
const ticket = { number: "TKT-31", subject: "Leaking pack", category: "ORDER_ISSUE", level: "MINOR" };
const stock = ["• Basmati Rice (5 kg) at Main: 2 left", "• Milk at Main: 1 left"];
const payment = { orderNumber: order.orderNumber, customerName: "Rahul", amount: 48_500, reference: "4123456789" };

const goodsBack: ReturnNotice = {
  orderNumber: order.orderNumber, customerName: "Rahul", customerPhone: "+919812345678", code: "482913", items: order.items.slice(0, 1), reason: "Damaged", note: "The pack leaks",
  comeBy: "5 Jan, 6:30 pm", shopName: "Sharma Kirana", shopAddress: "4 Main Bazaar, Rath, 210431", status: "OPEN", refundAmount: 20_000, membershipBack: 0, coinsBack: 5,
  refundMode: "CASH", refundReference: null, rejectReason: null,
};

/** One example of every email. The unit test fails when a template is missing here. */
export const samples: Record<string, EmailContent> = {
  "account.signupCode": emails.account.signupCode("GroLo India", "482913"),
  "account.passwordResetCode": emails.account.passwordResetCode("GroLo India", "Rahul", "482913"),
  "account.passwordChanged": emails.account.passwordChanged("Rahul"),
  "account.welcome": emails.account.welcome("GroLo India", "Rahul"),
  "account.payLaterPaused": emails.account.payLaterPaused("Rahul", 30),
  "orders.orderPlacedCustomer": emails.orders.orderPlacedCustomer(order),
  "orders.orderPlacedAdmin": emails.orders.orderPlacedAdmin(order),
  "orders.orderPlacedVendor": emails.orders.orderPlacedVendor(order, "Sharma Kirana", `${portal}/vendor/orders/1`),
  "orders.riderAssignedCustomer": emails.orders.riderAssignedCustomer(order, rider),
  "orders.riderAssignedRider": emails.orders.riderAssignedRider(order, rider),
  "orders.riderAssignedAdmin": emails.orders.riderAssignedAdmin(order, rider),
  "orders.orderStatus": emails.orders.orderStatus(order, "CONFIRMED", "Order confirmed", "The shop has confirmed your order and is preparing it."),
  "orders.orderCancelledVendor": emails.orders.orderCancelledVendor(order, "Ordered by mistake", `${portal}/vendor/orders/1`),
  "orders.returnOpenedCustomer": emails.orders.returnOpenedCustomer(goodsBack),
  "orders.returnRequestedVendor": emails.orders.returnRequestedVendor(goodsBack, `${portal}/vendor/returns/1`),
  "orders.returnClosedCustomer": emails.orders.returnClosedCustomer({ ...goodsBack, status: "REFUNDED" }),
  "orders.upiClaimedVendor": emails.orders.upiClaimedVendor(order.orderNumber, order.payable, "4123456789"),
  "orders.pickupReminder": emails.orders.pickupReminder(order.orderNumber, "Your order GRO-1042 is waiting at Sharma Kirana."),
  "orders.pickupOverdueVendor": emails.orders.pickupOverdueVendor(order.orderNumber),
  "payments.paymentReceived": emails.payments.paymentReceived(payment),
  "payments.paymentFailed": emails.payments.paymentFailed({ ...payment, reason: "The bank declined the payment" }),
  "payments.refundIssued": emails.payments.refundIssued(payment),
  "shops.vendorSignupAdmin": emails.shops.vendorSignupAdmin({ shopName: "Sharma Kirana", ownerName: "R. Sharma", ownerPhone: "+919811111111", address: "4 Main Bazaar" }, `${portal}/vendors/1`),
  "shops.vendorSignupReceived": emails.shops.vendorSignupReceived("Sharma Kirana"),
  "shops.vendorStatus": emails.shops.vendorStatus("approve", "Sharma Kirana", null, portal),
  "shops.payoutPaid": emails.shops.payoutPaid({ number: "PAY-7", shopName: "Sharma Kirana", netAmount: 1_250_000, reference: "UTR123", orderCount: 32, deliveryCount: 10, commissionAmount: 62_500 }),
  "shops.lowStock": emails.shops.lowStock("Sharma Kirana", stock, `${portal}/vendor/stock`),
  "shops.subscriptionStockWarning": emails.shops.subscriptionStockWarning("Sharma Kirana", "2027-01-05", ["• Milk at Main: need 20, have 12"], `${portal}/vendor/stock`),
  "shops.batchesExpired": emails.shops.batchesExpired("Sharma Kirana", ["• Curd at Main: 4 units, batch B2, expired 2027-01-03"], `${portal}/vendor/stock`),
  "shops.batchesExpiring": emails.shops.batchesExpiring("Sharma Kirana", ["• Curd at Main: 6 units, batch B3, expires in 3 days (2027-01-08)"], `${portal}/vendor/stock`),
  "subscriptions.subscriptionNewVendor": emails.subscriptions.subscriptionNewVendor({ summary: "New subscription SUB-9: Daily Milk, monthly from 2027-01-05.", customerName: "Rahul", planName: "Daily Milk", expectedTotal: 180_000 }, `${portal}/vendor/subscriptions/1`),
  "subscriptions.subscriptionNewCustomer": emails.subscriptions.subscriptionNewCustomer({ number: "SUB-9", customerName: "Rahul", planName: "Daily Milk", shopName: "Sharma Kirana", from: "2027-01-05", to: "2027-02-04", slot: "6 to 8 am", expectedTotal: 180_000, instalments: [{ amount: 90_000, dueDate: "2027-01-05" }, { amount: 90_000, dueDate: "2027-01-20" }] }),
  "subscriptions.subscriptionReminder": emails.subscriptions.subscriptionReminder("Rahul", ["• Daily Milk from Sharma Kirana, 6 to 8 am"]),
  "subscriptions.subscriptionInstalmentDue": emails.subscriptions.subscriptionInstalmentDue("SUB-9", "Sharma Kirana", 90_000),
  "subscriptions.subscriptionPayment": emails.subscriptions.subscriptionPayment({ receipt: "RCPT-12", amount: 90_000, method: "UPI", customerName: "Rahul", number: "SUB-9", planName: "Daily Milk", shopName: "Sharma Kirana", balance: 90_000 }),
  "subscriptions.subscriptionMissed": emails.subscriptions.subscriptionMissed({ customerName: "Rahul", planName: "Daily Milk", shopName: "Sharma Kirana", date: "2027-01-08", note: "Rider was unwell" }),
  "subscriptions.subscriptionCancelledVendor": emails.subscriptions.subscriptionCancelledVendor({ number: "SUB-9", customerName: "Rahul", planName: "Daily Milk", reason: "Moving away" }),
  "subscriptions.subscriptionCancelledCustomer": emails.subscriptions.subscriptionCancelledCustomer({ number: "SUB-9", customerName: "Rahul", planName: "Daily Milk", shopName: "Sharma Kirana" }),
  "subscriptions.riderScheduleLink": emails.subscriptions.riderScheduleLink("Aman", "Sharma Kirana", `${portal}/r/sample`),
  "memberships.membershipClaimedVendor": emails.memberships.membershipClaimedVendor("Gold", 200_000, "4123456789"),
  "memberships.membershipUpdate": emails.memberships.membershipUpdate("Rahul", "Membership active", "Your Gold membership at Sharma Kirana is active."),
  "memberships.membershipRejected": emails.memberships.membershipRejected("Rahul", "Sharma Kirana", "No payment found"),
  "memberships.counterCoins": emails.memberships.counterCoins("Rahul", "12 coins earned at Sharma Kirana, bill 88."),
  "support.ticketReceived": emails.support.ticketReceived(ticket, "Rahul"),
  "support.ticketNewVendor": emails.support.ticketNewVendor(ticket, "Rahul", "The milk pack was leaking.", `${portal}/vendor/tickets/1`),
  "support.ticketNewAdmin": emails.support.ticketNewAdmin(ticket, "Rahul", "The app froze.", `${portal}/tickets/1`),
  "support.ticketReplyCustomer": emails.support.ticketReplyCustomer(ticket, "The shop", "Sorry about that. We will replace it today."),
  "support.ticketReplyStaff": emails.support.ticketReplyStaff(ticket, "Rahul", "Thank you.", `${portal}/vendor/tickets/1`),
  "support.ticketResolved": emails.support.ticketResolved(ticket, "Rahul", "Pack replaced"),
  "support.chatMessageVendor": emails.support.chatMessageVendor("Rahul", "Do you have brown bread?", `${portal}/vendor/messages/1`),
  "support.chatMessageCustomer": emails.support.chatMessageCustomer("Rahul", "Sharma Kirana", "Yes, fresh stock came today."),
};
