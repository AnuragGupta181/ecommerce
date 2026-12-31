import type { EmailContent } from "./types.js";

type TicketRef = { number: string; subject: string };

export function ticketReceived(ticket: TicketRef, customerName: string): EmailContent {
  return {
    template: "ticket_received",
    subject: `We received your request (${ticket.number})`,
    heading: "We received your request",
    greeting: `Hi ${customerName},`,
    details: [
      ["Ticket", ticket.number],
      ["Subject", ticket.subject],
    ],
    closing: ["We'll email you as soon as there is a reply. You can also follow it in the app under Help."],
  };
}

export function ticketNewVendor(ticket: TicketRef, customerName: string, message: string, url: string): EmailContent {
  return {
    template: "ticket_new_vendor",
    subject: `Ticket ${ticket.number}: ${ticket.subject}`,
    heading: `A customer needs help (${ticket.number})`,
    lines: [`From ${customerName}: ${message}`],
    action: { label: "Reply", url },
  };
}

export function ticketNewAdmin(ticket: TicketRef & { category: string; level: string }, customerName: string, message: string, url: string): EmailContent {
  return {
    template: "ticket_new_admin",
    subject: `[${ticket.category}] ${ticket.number}: ${ticket.subject}`,
    heading: `New ${ticket.level.toLowerCase()} ticket ${ticket.number}`,
    lines: [`From ${customerName}: ${message}`],
    action: { label: "Open the ticket", url },
  };
}

export function ticketReplyCustomer(ticket: TicketRef, from: "The shop" | "Support", message: string): EmailContent {
  return { template: "ticket_reply_customer", subject: `Re: ${ticket.subject} (${ticket.number})`, heading: `${from} replied`, lines: [message], closing: ["Reply from the app under Help."] };
}

export function ticketReplyStaff(ticket: TicketRef, customerName: string, message: string, url: string): EmailContent {
  return { template: "ticket_reply_staff", subject: `Re: ${ticket.subject} (${ticket.number})`, heading: `${customerName} replied`, lines: [message], action: { label: "Open the ticket", url } };
}

export function ticketResolved(ticket: TicketRef, customerName: string, note?: string): EmailContent {
  return {
    template: "ticket_resolved",
    subject: `Resolved: ${ticket.subject} (${ticket.number})`,
    heading: "Your request is resolved",
    greeting: `Hi ${customerName},`,
    details: [
      ["Ticket", ticket.number],
      ["Note", note],
    ],
    closing: ["Still need help? Reply on the ticket in the app and it opens again."],
  };
}

export function chatMessageVendor(customerName: string, message: string, url: string): EmailContent {
  return { template: "chat_message_vendor", subject: `New message from ${customerName}`, heading: `${customerName} sent you a message`, lines: [message], action: { label: "Reply", url } };
}

export function chatMessageCustomer(customerName: string, shopName: string, message: string): EmailContent {
  return {
    template: "chat_message_customer",
    subject: `New message from ${shopName}`,
    heading: `${shopName} sent you a message`,
    greeting: `Hi ${customerName},`,
    lines: [message],
    closing: ["Reply from the app under Messages."],
  };
}
