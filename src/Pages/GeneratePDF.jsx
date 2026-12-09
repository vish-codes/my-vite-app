import { useState, useEffect } from "react";
import { jsPDF } from "jspdf";
import { Download } from "lucide-react";

// ================= DATE FORMATTERS =================

const formatToDDMMYY = (dateStr) => {
  if (!dateStr) return "N/A";

  const d = new Date(dateStr);

  if (Number.isNaN(d.getTime())) return "N/A";

  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();

  return `${day}/${month}/${year}`;
};

const formatToLongDate = (dateStr) => {
  if (!dateStr) return "N/A";

  const date = new Date(dateStr);

  if (Number.isNaN(date.getTime())) return "N/A";

  const day = date.getDate();
  const year = date.getFullYear();
  const month = date.toLocaleString("en-US", {
    month: "long",
  });

  const getSuffix = (d) => {
    if (d > 3 && d < 21) return "th";

    switch (d % 10) {
      case 1:
        return "st";
      case 2:
        return "nd";
      case 3:
        return "rd";
      default:
        return "th";
    }
  };

  return `${day}${getSuffix(day)} ${month} ${year}`;
};

// ================= INR FORMATTER =================

const formatINR = (amount) => {
  const num = Math.round(Number(amount || 0));

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(num);
};

// ================= CLIENT ADDRESS FORMATTER =================

const formatClientAddressLines = (client) => {
  const address = client?.address || "";

  if (!address) return [];

  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 4) {
    return [address];
  }

  const lines = [];

  lines.push(parts.slice(0, 4).join(", "));

  if (parts[4]) {
    lines.push(parts[4]);
  }

  if (parts[5] && parts[6]) {
    lines.push(`${parts[5]}, ${parts[6]}`);
  } else if (parts[5]) {
    lines.push(parts[5]);
  }

  if (parts.length > 7) {
    lines.push(parts.slice(7).join(", "));
  }

  return lines;
};

// ================= GENERATE PDF COMPONENT =================

const GeneratePDF = ({ invoiceData }) => {
  const [pdfUrl, setPdfUrl] = useState("");

  const { projects = [], employeeEntries = [] } = invoiceData || {};

  // ================= PDF URL CLEANUP =================

  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  // ================= COMMON INVOICE DATA =================

  const commonDataForPdf = {
    invoiceNo: invoiceData?.invoice?.invoice_no || "N/A",

    dateOfInvoice: formatToDDMMYY(invoiceData?.invoice?.issue_date),

    billingFrom: invoiceData?.billingFrom,
    billingTo: invoiceData?.billingTo,

    // COMPANY DETAILS

    companyName: invoiceData?.company?.name || "N/A",

    companyAddress: invoiceData?.company?.address || "N/A",

    companyState: invoiceData?.company?.state || "N/A",

    companyGst: invoiceData?.company?.gst_number || "N/A",

    companyPan: invoiceData?.company?.pan || "N/A",

    companyAccountNumber: invoiceData?.company?.bank_account_number || "N/A",

    companyIfscCode: invoiceData?.company?.ifsc_code || "N/A",

    // CLIENT DETAILS

    clientName: invoiceData?.client?.name || "N/A",

    clientAddress: invoiceData?.client?.address || "N/A",

    clientState: invoiceData?.client?.client_state || "N/A",

    clientGst: invoiceData?.client?.gst_number || "N/A",

    gstRate: invoiceData?.client?.tax_rate || "N/A",

    currencyType: "INR",
  };

  // ================= PER EMPLOYEE CALCULATION =================

  const resourcesArr =
    employeeEntries.length > 0
      ? employeeEntries.map((emp) => {
          const project =
            projects.find((p) => Number(p.id) === Number(emp.project_id)) ||
            projects.find((p) =>
              (p.employees || []).some((e) => e.id === emp.employee_id),
            );

          const empInsideProject =
            (project?.employees || []).find((e) => e.id === emp.employee_id) ||
            {};

          const billingMethod =
            empInsideProject?.billing_method?.toLowerCase() ||
            emp.billing_method?.toLowerCase() ||
            "days";

          const unitLabel = ["hour", "hours", "hourly"].includes(billingMethod)
            ? "Hours"
            : "Days";

          const billingAmt = Number(
            empInsideProject?.billing_amt || emp.billing_amt || 0,
          );

          const workingDays = Number(emp.days || 0);

          const paidLeaves = Number(emp.paid_leaves || 0);

          const unpaidLeaves = Number(emp.unpaid_leaves || 0);

          const overtimeRate = Number(
            empInsideProject?.overtime_amt ||
              emp.overtime_amt ||
              emp.overtime_rate ||
              0,
          );

          const overtimeDays = Number(emp.over_time || 0);

          const overtimeAmount = overtimeRate * overtimeDays;

          const totalDays = Number(emp.total_days || 0);

          const isHourly = ["hour", "hours", "hourly"].includes(billingMethod);

          const isMonthly = ["month", "months", "monthly"].includes(
            billingMethod,
          );

          let perDaySal = billingAmt;
          let baseAmount = 0;

          const payableUnits = workingDays + paidLeaves - unpaidLeaves;

          if (isHourly) {
            baseAmount = payableUnits * billingAmt;
          } else if (isMonthly) {
            if (totalDays > 0) {
              perDaySal = billingAmt / totalDays;

              baseAmount = payableUnits * perDaySal;
            }
          } else {
            baseAmount = payableUnits * billingAmt;
          }

          const totalEmpAmount = Number(
            (baseAmount + overtimeAmount).toFixed(2),
          );

          return {
            userId: emp.project_emp_code,

            employeeName: empInsideProject?.name || "Employee",

            workingOn: project?.project_name || "Project",

            sacCode: "9983",

            fromDate: formatToLongDate(commonDataForPdf.billingFrom),

            toDate: formatToLongDate(commonDataForPdf.billingTo),

            unitLabel,

            days: workingDays,

            paidLeaves,

            unpaidLeaves,

            payPerDay: perDaySal,

            baseAmount,

            overtimeRate,

            overtimeDays,

            overtimeAmount,

            totalEmpAmount,

            remark_days: emp.remark_days || "",

            remark_overtime: emp.remark_overtime || "",
          };
        })
      : [];

  // ================= GST CALCULATION =================

  const calculateTotals = (gstRateStr) => {
    const rawSubTotal = resourcesArr.reduce(
      (acc, val) => acc + val.totalEmpAmount,
      0,
    );

    const subTotal = Math.round(rawSubTotal);

    let gstType = "NONE";

    let igst = 0;
    let cgst = 0;
    let sgst = 0;

    if (!gstRateStr || gstRateStr === "N/A") {
      gstType = "NONE";
    } else if (gstRateStr === "18%") {
      gstType = "IGST";

      igst = Math.round((subTotal * 18) / 100);
    } else if (gstRateStr === "9% + 9%") {
      gstType = "CGST_SGST";

      cgst = Math.round((subTotal * 9) / 100);

      sgst = Math.round((subTotal * 9) / 100);
    }

    const total = subTotal + igst + cgst + sgst;

    return {
      subTotal,
      igst,
      cgst,
      sgst,
      total,
      gstType,
    };
  };

  const totals = invoiceData?.totals
    ? {
        subTotal: Number(invoiceData.totals.subTotal || 0),

        igst: Number(invoiceData.totals.igst || 0),

        cgst: Number(invoiceData.totals.cgst || 0),

        sgst: Number(invoiceData.totals.sgst || 0),

        total: Number(invoiceData.totals.total || 0),

        gstType: invoiceData.totals.gstType || "NONE",
      }
    : calculateTotals(commonDataForPdf.gstRate);

  // ================= ROW HEIGHT =================

  const getRowHeight = (res) => {
    let lines = 3;

    if (res.overtimeDays > 0 || res.remark_overtime) {
      lines += 1;
    }

    const lineHeight = 4.2;

    return lines * lineHeight + 4;
  };

  // ================= PDF GENERATION =================

  const generatePDF = (status) => {
    if (!invoiceData || Object.keys(invoiceData).length === 0) {
      return;
    }

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [300, 225],
    });

    // ================= HEADER =================

    doc.setFontSize(15);

    doc.setFont("helvetica", "normal");

    doc.setTextColor(0, 0, 0);

    doc.text(commonDataForPdf.companyName, 30, 32);

    doc.setFont("helvetica", "bold");

    doc.setTextColor(61, 121, 216);

    doc.text(`INVOICE NO: ${commonDataForPdf.invoiceNo}`, 133, 32);

    doc.setFont("helvetica", "normal");

    doc.setTextColor(0, 0, 0);

    doc.setFontSize(9.5);

    // ================= REGISTERED ADDRESS =================

    doc.setFont("helvetica", "bold");

    doc.text("Registered Address: ", 30, 42);

    doc.setFont("helvetica", "normal");

    doc.text("621-622, Tower 1,", 65, 42);

    doc.text("Assotech Business Cresterra Sector - 135,", 30, 46);

    doc.text("Noida, Uttar Pradesh - 201305", 30, 50);

    // ================= BANK DETAILS =================

    doc.rect(30, 56, 165, 20);

    doc.line(110, 56, 110, 76);

    doc.line(110, 62, 195, 62);

    doc.line(110, 69, 195, 69);

    doc.setFontSize(10);

    doc.setFont("helvetica", "bold");

    doc.text("Bank Details:", 32, 60.5);

    doc.setFont("helvetica", "normal");

    doc.text(`Name - ${commonDataForPdf.companyName}`, 32, 65);

    doc.text(`Account No - ${commonDataForPdf.companyAccountNumber}`, 32, 69);

    doc.text(`IFSC Code - ${commonDataForPdf.companyIfscCode}`, 32, 73);

    doc.setFontSize(8.8);

    doc.setFont("helvetica", "bold");

    doc.text("Date of Invoice: ", 130, 60.5);

    doc.setFont("helvetica", "normal");

    doc.text(commonDataForPdf.dateOfInvoice, 154.6, 60.5);

    doc.setFont("helvetica", "bold");

    doc.text("GSTIN: ", 130, 67);

    doc.setFont("helvetica", "normal");

    doc.text(commonDataForPdf.companyGst, 141.8, 67);

    doc.setFont("helvetica", "bold");

    doc.text("PAN: ", 130, 73.5);

    doc.setFont("helvetica", "normal");

    doc.text(commonDataForPdf.companyPan, 139, 73.5);

    // ================= BILL TO =================

    doc.setFont("helvetica", "bold");

    doc.setFontSize(8);

    doc.text("BILL TO", 32, 85.5);

    doc.rect(30, 81, 52, 7);

    doc.setFontSize(10);

    // Client name

    doc.text(commonDataForPdf.clientName, 30, 98);

    // Client address

    let lineY = 104;

    const addressLines = formatClientAddressLines(invoiceData?.client);

    addressLines.forEach((line) => {
      doc.text(line, 30, lineY);

      lineY += 5;
    });

    // GSTIN

    lineY += 2;

    doc.setFont("helvetica", "bold");

    doc.text("GSTIN :", 30, lineY);

    doc.text(commonDataForPdf.clientGst || "N/A", 50, lineY);

    const billToBottomY = lineY + 6;

    // ================= MULTI-PAGE TABLE =================

    const TABLE_LEFT = 30;
    const TABLE_WIDTH = 165;
    const TABLE_RIGHT = TABLE_LEFT + TABLE_WIDTH;
    const PAGE_HEIGHT = doc.internal.pageSize.getHeight();
    const BOTTOM_LIMIT = PAGE_HEIGHT - 22;

    let tableTopY = billToBottomY + 1;
    let headerBottomY = tableTopY + 7;
    let yCursor = headerBottomY;
    let currentTableTopY = tableTopY;

    // Draw the table heading on the first page and every continuation page.
    const drawTableHeader = (topY) => {
      doc.setFontSize(10.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      doc.text("DESCRIPTION", 66, topY + 5);
      doc.text("SAC CODE", 135, topY + 5);
      doc.text("AMOUNT", 169, topY + 5);
      doc.line(TABLE_LEFT, topY + 7, TABLE_RIGHT, topY + 7);
      return topY + 7;
    };

    // Close the current page's table section before moving to another page.
    const drawTableBorders = (topY, bottomY) => {
      doc.rect(TABLE_LEFT, topY, TABLE_WIDTH, Math.max(0.1, bottomY - topY));
      doc.line(130, topY, 130, bottomY);
      doc.line(160, topY, 160, bottomY);
    };

    yCursor = drawTableHeader(tableTopY);

    const startContinuationPage = () => {
      drawTableBorders(currentTableTopY, yCursor);
      doc.addPage();

      // Keep continuation pages clean and repeat the invoice number + table header.
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(`INVOICE NO: ${commonDataForPdf.invoiceNo}`, TABLE_LEFT, 13);

      currentTableTopY = 18;
      yCursor = drawTableHeader(currentTableTopY);
    };

    const ensureRowFits = (rowHeight) => {
      if (yCursor + rowHeight > BOTTOM_LIMIT) {
        startContinuationPage();
      }
    };

    // ================= INVOICE ITEMS =================

    const hasEditableItems = Array.isArray(invoiceData?.lineItems);

    if (hasEditableItems) {
      // New editable invoice line items
      invoiceData.lineItems.forEach((item) => {
        const descriptionLines = doc.splitTextToSize(
          String(item.description || ""),
          96,
        );

        const rowHeight = Math.max(12, descriptionLines.length * 3.5 + 5);
        ensureRowFits(rowHeight);

        const baseY = yCursor + 4;

        doc.setFontSize(7.5);
        doc.setFont("helvetica", "normal");

        // DESCRIPTION
        doc.text(descriptionLines, TABLE_LEFT + 1.5, baseY);

        // SAC CODE
        doc.text(String(item.sacCode || ""), 141, baseY);

        // AMOUNT - INR fixed; number right-aligned
        doc.text(commonDataForPdf.currencyType, 169, baseY);
        doc.text(formatINR(item.amount), 188, baseY, {
          align: "right",
        });

        yCursor += rowHeight;
        doc.line(TABLE_LEFT, yCursor, TABLE_RIGHT, yCursor);
      });
    } else {
      // Old employee-based PDF rows (fallback)
      resourcesArr.forEach((res) => {
        const rowH = getRowHeight(res);
        ensureRowFits(rowH);

        const baseY = yCursor + 4;

        doc.setFontSize(7.5);
        doc.setFont("helvetica", "normal");

        const remarkDaysText = res.remark_days ? ` (${res.remark_days})` : "";

        // EMPLOYEE DESCRIPTION
        doc.text(
          `Consultancy charges ${res.employeeName} on ${res.workingOn} (${res.userId})`,
          TABLE_LEFT + 1.5,
          baseY,
        );

        // BILLING PERIOD
        doc.text(
          `(${res.fromDate} - ${res.toDate})`,
          TABLE_LEFT + 1.5,
          baseY + 3.5,
        );

        // WORKING DAYS / HOURS
        doc.text(
          `${res.days} ${res.unitLabel}${remarkDaysText}`,
          TABLE_LEFT + 1.5,
          baseY + 7,
        );

        // OVERTIME DESCRIPTION
        if (res.overtimeDays > 0 || res.remark_overtime) {
          const otText =
            res.overtimeDays > 0
              ? `${res.overtimeDays} OT${
                  res.remark_overtime ? ` (${res.remark_overtime})` : ""
                }`
              : res.remark_overtime;

          doc.text(otText, TABLE_LEFT + 1.5, baseY + 10.5);
        }

        // SAC CODE
        doc.text(res.sacCode, 141, baseY + 3.5);

        const curr = commonDataForPdf.currencyType;

        // BASE AMOUNT
        doc.text(curr, 169, baseY + 3.5);
        doc.text(formatINR(res.baseAmount), 188, baseY + 3.5, {
          align: "right",
        });

        // OVERTIME AMOUNT
        if (res.overtimeAmount > 0) {
          doc.text(curr, 169, baseY + 10.5);
          doc.text(formatINR(res.overtimeAmount), 188, baseY + 10.5, {
            align: "right",
          });
        }

        yCursor += rowH;
        doc.line(TABLE_LEFT, yCursor, TABLE_RIGHT, yCursor);
      });
    }

    // ================= TOTALS INSIDE TABLE =================

    const totalsRowHeight = 8;
    const curr = commonDataForPdf.currencyType;

    const totalRowsCount =
      2 +
      (totals.gstType === "IGST" ? 1 : totals.gstType === "CGST_SGST" ? 2 : 0);

    // Keep all totals together on the final page.
    const totalsBlockHeight = totalRowsCount * totalsRowHeight;
    if (yCursor + totalsBlockHeight + 15 > BOTTOM_LIMIT) {
      startContinuationPage();
    }

    const addTotalRow = (label, value, bold = false) => {
      const textY = yCursor + 5;

      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(8);
      doc.text(label, TABLE_LEFT + 1.5, textY);
      doc.text(curr, 169, textY);
      doc.text(formatINR(value), 188, textY, { align: "right" });

      yCursor += totalsRowHeight;
      doc.line(TABLE_LEFT, yCursor, TABLE_RIGHT, yCursor);
    };

    // SUBTOTAL
    addTotalRow("SUBTOTAL", totals.subTotal, false);

    // GST ROWS
    if (totals.gstType === "IGST") {
      addTotalRow("IGST 18%", totals.igst, false);
    } else if (totals.gstType === "CGST_SGST") {
      addTotalRow("CGST 9%", totals.cgst, false);
      addTotalRow("SGST 9%", totals.sgst, false);
    }

    // TOTAL
    addTotalRow("TOTAL", totals.total, true);

    const tableBottomY = yCursor;

    // Draw the table border for the final page section.
    drawTableBorders(currentTableTopY, tableBottomY);

    // ================= FOOTER =================

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");

    const footerText =
      invoiceData?.invoiceDetails?.footer || "Thanks for your business.";
    const footerLines = doc.splitTextToSize(footerText, TABLE_WIDTH);
    const footerY = Math.min(tableBottomY + 8, PAGE_HEIGHT - 8);

    doc.text(footerLines, TABLE_LEFT, footerY);

    // ================= PDF PREVIEW =================

    const pdfBlob = doc.output("blob");

    const url = URL.createObjectURL(pdfBlob);

    setPdfUrl(url);

    // DOWNLOAD PDF

    if (status === "download") {
      doc.save(`${commonDataForPdf.companyName}.pdf`);
    }
  };

  // ================= GENERATE PDF WHEN DATA CHANGES =================

  useEffect(() => {
    if (invoiceData && Object.keys(invoiceData).length > 0) {
      generatePDF();
    }
  }, [invoiceData]);

  // ================= UI =================

  return (
    <div className="w-full">
      {pdfUrl ? (
        <div className="bg-white shadow-lg flex flex-col rounded-lg overflow-hidden">
          {/* HEADER */}

          <div className="flex items-center justify-between h-14 px-6 bg-slate-100 border-b">
            <h3 className="text-lg font-semibold text-slate-900">
              Invoice Preview
            </h3>

            <button
              onClick={() => generatePDF("download")}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </button>
          </div>

          {/* PDF IFRAME */}

          <div className="relative w-full" style={{ height: "600px" }}>
            <iframe
              src={pdfUrl}
              style={{
                width: "100%",
                height: "100%",
              }}
              title="PDF Preview"
            />
          </div>
        </div>
      ) : (
        <div className="text-center py-12 text-slate-600">
          Loading invoice preview...
        </div>
      )}
    </div>
  );
};

export default GeneratePDF;
