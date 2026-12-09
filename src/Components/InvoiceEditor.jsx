import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ArrowLeft, FileText } from "lucide-react";

const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const formatBillingDate = (date) => {
  if (!date) return "";

  const [year, month, day] = String(date).slice(0, 10).split("-").map(Number);

  if (!year || !month || !day) return "";

  const dateObject = new Date(year, month - 1, day);
  const dayNumber = dateObject.getDate();

  const suffix =
    dayNumber % 100 >= 11 && dayNumber % 100 <= 13
      ? "th"
      : ["th", "st", "nd", "rd"][dayNumber % 10] || "th";

  return `${dayNumber}${suffix} ${dateObject.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  })}`;
};

const formatBillingMonth = (month) => {
  if (!month) return "";

  const [year, monthNumber] = String(month).slice(0, 7).split("-").map(Number);

  if (!year || !monthNumber || monthNumber < 1 || monthNumber > 12) {
    return "";
  }

  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

const getBillingPeriodData = (invoiceData) => {
  const periodMonth =
    invoiceData?.periodMonth ||
    invoiceData?.period_month ||
    invoiceData?.invoice?.period_month ||
    invoiceData?.invoice?.periodMonth ||
    "";

  const billingFrom =
    invoiceData?.billingFrom ||
    invoiceData?.billing_from ||
    invoiceData?.invoice?.billing_from ||
    invoiceData?.commonDataForPdf?.billingFrom ||
    "";

  const billingTo =
    invoiceData?.billingTo ||
    invoiceData?.billing_to ||
    invoiceData?.invoice?.billing_to ||
    invoiceData?.commonDataForPdf?.billingTo ||
    "";

  return {
    periodMonth,
    billingFrom,
    billingTo,
  };
};

const getInitialItems = (invoiceData) => {
  const { projects = [], employeeEntries = [] } = invoiceData || {};

  const { periodMonth, billingFrom, billingTo } =
    getBillingPeriodData(invoiceData);

  const billingPeriod = periodMonth
    ? formatBillingMonth(periodMonth)
    : billingFrom && billingTo
      ? `${formatBillingDate(billingFrom)} - ${formatBillingDate(billingTo)}`
      : "";

  return employeeEntries.map((emp, index) => {
    const project = projects.find(
      (p) => Number(p.id) === Number(emp.project_id),
    );

    const employee = project?.employees?.find(
      (e) => Number(e.id) === Number(emp.employee_id),
    );

    const method = String(
      employee?.billing_method || emp.billing_method || "days",
    )
      .trim()
      .toLowerCase();

    const isHourly = ["hour", "hours", "hourly"].includes(method);
    const isMonthly = ["month", "months", "monthly"].includes(method);

    const billingRate = Number(employee?.billing_amt ?? emp.billing_amt ?? 0);

    const workingUnits = Number(emp.days || 0);
    const paidLeaves = Number(emp.paid_leaves || 0);
    const unpaidLeaves = Number(emp.unpaid_leaves || 0);
    const overtimeUnits = Number(emp.over_time || 0);

    const overtimeRate = Number(
      employee?.overtime_amt ?? emp.overtime_amt ?? emp.overtime_rate ?? 0,
    );

    const payableUnits = workingUnits + paidLeaves - unpaidLeaves;

    let baseAmount = 0;

    if (!isMonthly) {
      baseAmount = payableUnits * billingRate;
    } else {
      const totalDays = Number(emp.total_days || 0);

      if (totalDays > 0) {
        baseAmount = payableUnits * (billingRate / totalDays);
      }
    }

    const overtimeAmount = overtimeUnits * overtimeRate;

    const employeeName = employee?.name || "Employee";
    const projectName = project?.project_name || "Project";
    const employeeCode = emp.project_emp_code || "";

    const workingLabel = isHourly ? "Hours" : "Days";

    const description = [
      `Consultancy charges ${employeeName} on ${projectName} (${employeeCode})`,
      billingPeriod ? `(${billingPeriod})` : "",
      `${workingUnits} ${workingLabel}`,

      Number(unpaidLeaves) > 0
        ? `Unplanned Leave: ${unpaidLeaves}${
            emp.remark_days ? ` (${emp.remark_days})` : ""
          }`
        : "",

      Number(overtimeUnits) > 0
        ? `OT: ${overtimeUnits}${
            emp.remark_overtime ? ` (${emp.remark_overtime})` : ""
          }`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    return {
      id: `employee-${emp.employee_id}-${emp.project_id}-${index}`,
      description,
      sacCode: "9983",
      amount: Number((baseAmount + overtimeAmount).toFixed(2)),
      type: "employee",
    };
  });
};

const InvoiceEditor = ({ invoiceData, onBack, onContinue }) => {
  const [items, setItems] = useState([]);
  const [invoiceDetails, setInvoiceDetails] = useState({});

  useEffect(() => {
    const { periodMonth, billingFrom, billingTo } =
      getBillingPeriodData(invoiceData);

    setItems(getInitialItems(invoiceData));

    setInvoiceDetails({
      invoiceNo: invoiceData?.invoice?.invoice_no || "",
      issueDate: invoiceData?.invoice?.issue_date?.slice(0, 10) || "",

      billingFrom,
      billingTo,
      periodMonth,

      clientName: invoiceData?.client?.name || "",
      clientAddress: invoiceData?.client?.address || "",
      clientGst: invoiceData?.client?.gst_number || "",
      footer: "Thanks for your business.",
    });
  }, [invoiceData]);

  const subtotal = useMemo(
    () => items.reduce((total, item) => total + Number(item.amount || 0), 0),
    [items],
  );

  const gstRate = invoiceData?.client?.tax_rate || "N/A";

  const gst = useMemo(() => {
    let igst = 0;
    let cgst = 0;
    let sgst = 0;
    let gstType = "NONE";

    if (gstRate === "18%") {
      gstType = "IGST";
      igst = Math.round((subtotal * 18) / 100);
    } else if (gstRate === "9% + 9%") {
      gstType = "CGST_SGST";
      cgst = Math.round((subtotal * 9) / 100);
      sgst = Math.round((subtotal * 9) / 100);
    }

    return {
      igst,
      cgst,
      sgst,
      gstType,
      total: subtotal + igst + cgst + sgst,
    };
  }, [subtotal, gstRate]);

  const updateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        description: "",
        sacCode: "",
        amount: 0,
        type: "custom",
      },
    ]);
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateInvoiceDetail = (field, value) => {
    const nextDetails = {
      ...invoiceDetails,
      [field]: value,
    };

    setInvoiceDetails(nextDetails);

    if (["periodMonth", "billingFrom", "billingTo"].includes(field)) {
      const nextPeriod = nextDetails.periodMonth
        ? formatBillingMonth(nextDetails.periodMonth)
        : nextDetails.billingFrom && nextDetails.billingTo
          ? `${formatBillingDate(nextDetails.billingFrom)} - ${formatBillingDate(nextDetails.billingTo)}`
          : "";

      setItems((prev) =>
        prev.map((item) => {
          if (item.type !== "employee" || !item.description) {
            return item;
          }

          const lines = item.description.split("\n");

          if (lines.length > 1) {
            if (nextPeriod) {
              // Update the billing period line
              lines[1] = `(${nextPeriod})`;
            } else {
              // Remove the billing period line
              lines.splice(1, 1);
            }
          } else if (nextPeriod) {
            // Add billing period after the first line
            lines.splice(1, 0, `(${nextPeriod})`);
          }

          return {
            ...item,
            description: lines.join("\n"),
          };
        }),
      );
    }
  };

  const handleContinue = () => {
    onContinue({
      ...invoiceData,

      periodMonth: invoiceDetails.periodMonth,
      billingFrom: invoiceDetails.billingFrom,
      billingTo: invoiceDetails.billingTo,

      invoice: {
        ...invoiceData.invoice,
        invoice_no: invoiceDetails.invoiceNo,
        issue_date: invoiceDetails.issueDate,
        period_month: invoiceDetails.periodMonth,
        billing_from: invoiceDetails.billingFrom,
        billing_to: invoiceDetails.billingTo,
      },

      client: {
        ...invoiceData.client,
        name: invoiceDetails.clientName,
        address: invoiceDetails.clientAddress,
        gst_number: invoiceDetails.clientGst,
      },

      lineItems: items,
      invoiceDetails,

      totals: {
        subTotal: subtotal,
        ...gst,
      },

      totalAmount: gst.total,
    });
  };

  return (
    <div className="min-h-screen bg-slate-100 p-3">
      <div className="mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Editable Invoice
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Edit invoice details and customize line items.
            </p>
          </div>

          <button
            onClick={onBack}
            className="flex items-center gap-2 px-3 py-1.5 text-sm border rounded-lg bg-white"
          >
            <ArrowLeft size={16} />
            home
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-3 space-y-3">
          {/* Company Details - Read Only */}
          <section className="border-b pb-5">
            <div className="flex justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">
                  {invoiceData?.company?.name ||
                    "Panorama Software Solutions Pvt Ltd"}
                </h3>

                <p className="text-xs text-slate-600 mt-2">
                  {invoiceData?.company?.address || "Registered Address"}
                </p>
              </div>

              <div className="text-blue-600 font-bold">
                INVOICE NO: {invoiceDetails.invoiceNo}
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-3">
              Company information is fixed and cannot be edited here.
            </p>
          </section>

          {/* Invoice and Client Details */}
          <section className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-3">Invoice Details</h3>

              <label className="block text-xs mb-1">Invoice Number</label>
              <input
                value={invoiceDetails.invoiceNo || ""}
                onChange={(e) =>
                  updateInvoiceDetail("invoiceNo", e.target.value)
                }
                className="w-full border rounded-lg px-2 py-1.5 text-sm mb-3"
              />

              <label className="block text-xs mb-1">Invoice Date</label>
              <input
                type="date"
                value={invoiceDetails.issueDate || ""}
                onChange={(e) =>
                  updateInvoiceDetail("issueDate", e.target.value)
                }
                className="w-full border rounded-lg px-2 py-1.5 text-sm"
              />

              {invoiceDetails.periodMonth ? (
                <>
                  <label className="block text-xs mb-1 mt-3">
                    Billing Month
                  </label>
                  <input
                    type="month"
                    value={invoiceDetails.periodMonth || ""}
                    onChange={(e) =>
                      updateInvoiceDetail("periodMonth", e.target.value)
                    }
                    className="w-full border rounded-lg px-2 py-1.5 text-sm"
                  />
                </>
              ) : (
                <>
                  <label className="block text-xs mb-1 mt-3">
                    Billing From
                  </label>
                  <input
                    type="date"
                    value={invoiceDetails.billingFrom || ""}
                    onChange={(e) =>
                      updateInvoiceDetail("billingFrom", e.target.value)
                    }
                    className="w-full border rounded-lg px-2 py-1.5 text-sm mb-3"
                  />

                  <label className="block text-xs mb-1">Billing To</label>
                  <input
                    type="date"
                    value={invoiceDetails.billingTo || ""}
                    onChange={(e) =>
                      updateInvoiceDetail("billingTo", e.target.value)
                    }
                    className="w-full border rounded-lg px-2 py-1.5 text-sm"
                  />
                </>
              )}
            </div>

            <div>
              <h3 className="font-semibold mb-3">Bill To</h3>

              <label className="block text-xs mb-1">Client Name</label>
              <input
                value={invoiceDetails.clientName || ""}
                onChange={(e) =>
                  updateInvoiceDetail("clientName", e.target.value)
                }
                className="w-full border rounded-lg px-2 py-1.5 text-sm mb-3"
              />

              <label className="block text-xs mb-1">Client Address</label>
              <textarea
                value={invoiceDetails.clientAddress || ""}
                onChange={(e) =>
                  updateInvoiceDetail("clientAddress", e.target.value)
                }
                className="w-full border rounded-lg px-2 py-1.5 text-sm mb-2"
                rows={1}
              />

              <label className="block text-xs mb-1">Client GSTIN</label>
              <input
                value={invoiceDetails.clientGst || ""}
                onChange={(e) =>
                  updateInvoiceDetail("clientGst", e.target.value)
                }
                className="w-full border rounded-lg px-2 py-1.5 text-sm"
              />
            </div>
          </section>

          {/* Editable Invoice Items */}
          <section>
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold">Invoice Items</h3>

              <button
                onClick={addItem}
                className="flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded-lg text-sm"
              >
                <Plus size={16} />
                Add Row
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border p-3 text-left">Description</th>
                    <th className="border p-3">SAC Code</th>
                    <th className="border p-3">Amount (₹)</th>
                    <th className="border p-3">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="border p-2 min-w-64">
                        <textarea
                          value={item.description}
                          onChange={(e) =>
                            updateItem(item.id, "description", e.target.value)
                          }
                          rows={3}
                          className="w-full border rounded px-2 py-1.5 text-sm"
                        />
                      </td>

                      <td className="border p-2 text-center">
                        <input
                          value={item.sacCode}
                          onChange={(e) =>
                            updateItem(item.id, "sacCode", e.target.value)
                          }
                          className="w-24 border rounded px-2 py-1.5 text-sm text-center"
                        />
                      </td>

                      <td className="border p-2 text-center">
                        <input
                          type="number"
                          min="0"
                          value={item.amount}
                          onChange={(e) =>
                            updateItem(item.id, "amount", e.target.value)
                          }
                          className="w-32 border rounded px-2 py-1.5 text-sm  text-center"
                        />
                      </td>

                      <td className="border p-2 text-center">
                        <button
                          onClick={() => removeItem(item.id)}
                          className="text-red-500"
                          title="Delete row"
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {items.length === 0 && (
                    <tr>
                      <td
                        colSpan="4"
                        className="text-center p-6 text-slate-500"
                      >
                        No invoice rows. Click Add Row to create one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Totals */}
          <section className="flex justify-end">
            <div className="w-full md:w-80 space-y-2">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹ {formatINR(subtotal)}</span>
              </div>

              {gst.gstType === "IGST" && (
                <div className="flex justify-between">
                  <span>IGST 18%</span>
                  <span>₹ {formatINR(gst.igst)}</span>
                </div>
              )}

              {gst.gstType === "CGST_SGST" && (
                <>
                  <div className="flex justify-between">
                    <span>CGST 9%</span>
                    <span>₹ {formatINR(gst.cgst)}</span>
                  </div>

                  <div className="flex justify-between">
                    <span>SGST 9%</span>
                    <span>₹ {formatINR(gst.sgst)}</span>
                  </div>
                </>
              )}

              <div className="flex justify-between border-t pt-3 font-bold text-lg">
                <span>Total</span>
                <span>₹ {formatINR(gst.total)}</span>
              </div>
            </div>
          </section>

          {/* Footer */}
          <section>
            <label className="block text-xs font-semibold mb-2">
              Footer Message
            </label>

            <input
              value={invoiceDetails.footer || ""}
              onChange={(e) => updateInvoiceDetail("footer", e.target.value)}
              className="w-full border rounded-lg px-2 py-1.5 text-sm"
            />
          </section>

          <div className="flex justify-end">
            <button
              onClick={handleContinue}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg"
            >
              <FileText size={18} />
              Continue to PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InvoiceEditor;
