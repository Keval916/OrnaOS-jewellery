// Click-to-chat links (wa.me). No paid WhatsApp API is needed: the link opens WhatsApp
// with the message filled in, and staff press Send. Files cannot be attached this way.

export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`; // Indian mobile without country code
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

export function whatsAppLink(phone: string | null | undefined, message: string): string | null {
  const number = toWhatsAppNumber(phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null;
}

export function invoiceWhatsAppMessage(input: {
  customerName?: string | null;
  invoiceNo: string;
  grandTotal: string | number;
  balanceDue: string | number;
}): string {
  const name = input.customerName?.trim() || "Customer";
  const total = `₹${Number(input.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const due = Number(input.balanceDue);
  const dueLine =
    due > 0
      ? `Balance due: ₹${due.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Please let us know when you can clear it.`
      : "Payment received in full. Thank you!";
  return `Namaste ${name},\n\nThank you for shopping with us. Invoice ${input.invoiceNo} for ${total} is ready.\n${dueLine}\n\nRegards`;
}
