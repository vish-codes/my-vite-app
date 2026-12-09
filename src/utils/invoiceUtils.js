export const createInvoiceItem = (item = {}) => ({
  id: crypto.randomUUID(),

  description: item.description || "",
  sac_code: item.sac_code || "9983",

  amount: Number(item.amount || 0),

  // Helps identify where this row originated
  source: item.source || "custom",
});
