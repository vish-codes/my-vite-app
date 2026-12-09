import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, Pencil, CopyPlus } from "lucide-react";
import { AgGridReact } from "ag-grid-react";
import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import DashboardPdf from "../Components/DashboardPdf";
import GeneratePDF from "./GeneratePDF";
import LoaderOverlay from "./LoaderOverlay";
import toast, { Toaster } from "react-hot-toast";

import InvoiceEditor from "../Components/InvoiceEditor";

const API_URL =
  import.meta.env.VITE_STATE === "DEV"
    ? `${import.meta.env.VITE_BASE_URL_DEV}/invoices`
    : `${import.meta.env.VITE_BASE_URL_PROD}/invoices`;

const CLIENT_API_URL =
  import.meta.env.VITE_STATE === "DEV"
    ? `${import.meta.env.VITE_BASE_URL_DEV}/clients`
    : `${import.meta.env.VITE_BASE_URL_PROD}/clients`;
const COMPANY_URL =
  import.meta.env.VITE_STATE === "DEV"
    ? `${import.meta.env.VITE_BASE_URL_DEV}/companies`
    : `${import.meta.env.VITE_BASE_URL_PROD}/companies`;
const emptyForm = {
  invoice_no: "",
  client_id: "",
  issue_date: "",
  billing_from: "",
  period_month: "",
  billing_to: "",
  remark_days: "",
  remark_overtime: "",
};

const ActionCellRenderer = ({ data, onEdit, onDelete, onDuplicate }) => (
  <div className="flex gap-2 justify-end h-full items-center">
    <button
      onClick={() => onEdit(data)}
      className="inline-flex items-center gap-1 px-3 py-1 text-blue-600 hover:bg-blue-50 rounded transition-colors font-medium text-sm"
    >
      <Pencil className="h-4 w-4" />
    </button>
    {/* <button
      onClick={() => onDuplicate(data)}
      title="Duplicate Invoice"
      className="inline-flex items-center px-2 py-1 text-green-600 hover:bg-green-50 rounded transition-colors"
    >
      <CopyPlus className="h-4 w-4" />
    </button> */}
    <button
      onClick={() => onDelete(data.invoice_id)}
      className="cursor-pointer text-red-500"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  </div>
);

const CreateInvoice = () => {
  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [formData, setFormData] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [pdfInvoiceData, setPdfInvoiceData] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [loading, setLoading] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const gridApiRef = useRef(null);
  const [deleteId, setDeleteId] = useState(null);
  const [projectsWithEmployees, setProjectsWithEmployees] = useState([]);
  const [checkedProjects, setCheckedProjects] = useState(new Set());
  const [employeeInputsByProject, setEmployeeInputsByProject] = useState({});
  const [checkedEmployees, setCheckedEmployees] = useState(new Set());
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const onGridReady = (params) => {
    gridApiRef.current = params.api;
    params.api.sizeColumnsToFit();
    window.addEventListener("resize", () => {
      setTimeout(() => params.api.sizeColumnsToFit());
    });
  };

  useEffect(() => {
    fetchInvoices();
    fetchClients();
  }, []);

  async function fetchInvoices() {
    setLoading(true);
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error("Failed to fetch invoices");
      const data = await res.json();
      const rows = Array.isArray(data) ? data : [];
      const normalizedRows = rows.map((r) => ({
        ...r,
        total_amount: Number(r.total_amount || 0),
      }));
      setInvoices(normalizedRows);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function fetchClients() {
    try {
      const res = await fetch(CLIENT_API_URL);
      if (!res.ok) throw new Error("Failed to fetch clients");
      const data = await res.json();
      setClients(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error fetching clients:", err);
      toast.error("Error fetching clients");
    }
  }

  const fetchClientDetails = async (clientId) => {
    if (!clientId) return;
    setLoading(true);
    try {
      const res = await fetch(`${CLIENT_API_URL}/${clientId}/details`);
      if (!res.ok) throw new Error("Failed to fetch client details");
      const data = await res.json();

      let normalized = [];
      if (Array.isArray(data.projectsWithEmployees)) {
        normalized = data.projectsWithEmployees.map((p) => ({
          id: p.id,
          project_name: p.project_name || p.name,
          billing_amt: p.billing_amt || 0,
          billing_method: p.billing_method || "days",
          overtime_amt: p.overtime_amt || 0,
          employees: Array.isArray(p.employees) ? p.employees : [],
        }));
      }

      // ----------------------------------------
      // Case 2: { projects: [...], employees_by_project: {...} }
      // ----------------------------------------
      else if (Array.isArray(data.projects)) {
        const employeesByProject = data.employees_by_project || {};
        normalized = data.projects.map((p) => ({
          id: p.id,
          project_name: p.project_name || p.name,
          billing_amt: p.billing_amt || 0,
          billing_method: p.billing_method || "days",
          overtime_amt: p.overtime_amt || 0,
          employees: employeesByProject[p.id] || [],
        }));
      }

      // ----------------------------------------
      // Case 3: Flat array (your current backend)
      // ----------------------------------------
      else if (Array.isArray(data)) {
        const map = new Map();

        data.forEach((row) => {
          const pid = row.project_id;
          const pname = row.project_name;

          if (!map.has(pid)) {
            map.set(pid, {
              id: pid,
              project_name: pname,
              billing_amt: row.billing_amt || 0,
              billing_method: row.billing_method || "days",
              overtime_amt: row.overtime_amt || 0,
              employees: [],
            });
          }

          if (row.employee_id) {
            map.get(pid).employees.push({
              id: row.employee_id,
              name: row.employee_name,
              project_emp_code: row.project_emp_code,
              billing_amt: row.billing_amt,
              billing_method: row.billing_method,
              overtime_amt: row.overtime_amt,
            });
          }
        });

        normalized = Array.from(map.values());
      }
      setProjectsWithEmployees(normalized);

      // Auto-select all projects
      const projSet = new Set(normalized.map((p) => p.id));

      const empSet = new Set(
        normalized.flatMap((p) => (p.employees || []).map((e) => e.id)),
      );

      const inputsByProject = {};
      normalized.forEach((p) => {
        inputsByProject[p.id] = inputsByProject[p.id] || {};
        (p.employees || []).forEach((e) => {
          inputsByProject[p.id][e.id] = employeeInputsByProject?.[p.id]?.[
            e.id
          ] || {
            days: "",
            paid_leaves: "",
            unpaid_leaves: "",
            over_time: "",
            overtime_rate: e.overtime_amt || 0,
            remark_days: "",
            remark_overtime: "",
          };
        });
      });

      setCheckedProjects(projSet);
      setCheckedEmployees(empSet);
      setEmployeeInputsByProject(inputsByProject);
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error ? err.message : "Failed to fetch client details",
      );
    } finally {
      setLoading(false);
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.invoice_no.trim())
      errors.invoice_no = "Invoice number is required";
    if (!formData.client_id) errors.client_id = "Client is required";
    if (!formData.issue_date) errors.issue_date = "Issue date is required";
    const hasDateRange = formData.billing_from && formData.billing_to;

    const hasPeriodMonth = formData.period_month;

    if (!hasDateRange && !hasPeriodMonth) {
      errors.billing_from = "Select a billing date range or period month";
      errors.period_month = "Select a billing date range or period month";
    }

    if (formData.billing_from && !formData.billing_to) {
      errors.billing_to = "Billing To date is required";
    }

    if (!formData.billing_from && formData.billing_to) {
      errors.billing_from = "Billing From date is required";
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const resetAllViews = () => {
    setShowForm(false);
    setShowPreview(false);
    setShowSample(false);
    setShowEditor(false);
    setPdfInvoiceData(null);
    setDeleteId(null);
  };

  const handleOpenForm = () => {
    setFormData(emptyForm);
    setEditingId(null);
    resetAllViews();
    setProjectsWithEmployees([]);
    setCheckedProjects(new Set());
    setCheckedEmployees(new Set());
    setEmployeeInputsByProject({});
    setShowForm(true);
    setValidationErrors({});
  };

  const handleEdit = (invoice) => {
    if (!invoice) {
      console.error("❌ handleEdit called without invoice");
      return;
    }

    setFormData({
      invoice_no: invoice.invoice_no || "",
      client_id: invoice.client_id?.toString?.() || "",
      issue_date: invoice.issue_date ? invoice.issue_date.slice(0, 10) : "",
      billing_from: invoice.billing_from
        ? invoice.billing_from.slice(0, 10)
        : "",
      billing_to: invoice.billing_to ? invoice.billing_to.slice(0, 10) : "",
      period_month: invoice.period_month
        ? String(invoice.period_month).slice(0, 7)
        : "",
      remark_days: invoice.remark_days || "",
      remark_overtime: invoice.remark_overtime || "",
    });

    const id = invoice.id || invoice.invoice_id || invoice._id || null;

    if (!id) {
      console.error("❌ Invoice ID missing:", invoice);
    }

    setEditingId(id);

    resetAllViews();
    setShowForm(true);
    setValidationErrors({});

    if (invoice.client_id) fetchClientDetails(invoice.client_id);
  };

  const handleDuplicate = (invoice) => {
    if (!invoice) return;

    setFormData({
      invoice_no: "",
      client_id: invoice.client_id?.toString?.() || "",
      issue_date: invoice.issue_date ? invoice.issue_date.slice(0, 10) : "",
      billing_from: invoice.billing_from
        ? invoice.billing_from.slice(0, 10)
        : "",
      billing_to: invoice.billing_to ? invoice.billing_to.slice(0, 10) : "",
      period_month: invoice.period_month
        ? String(invoice.period_month).slice(0, 7)
        : "",
      remark_days: invoice.remark_days || "",
      remark_overtime: invoice.remark_overtime || "",
    });

    setEditingId(null);

    resetAllViews();
    setShowForm(true);
    setValidationErrors({});

    if (invoice.client_id) {
      fetchClientDetails(invoice.client_id);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => {
      const updated = {
        ...prev,
        [name]: value,
      };

      // If user selects a month, clear date range
      if (name === "period_month" && value) {
        updated.billing_from = "";
        updated.billing_to = "";
      }

      // If user selects billing dates, clear month
      if ((name === "billing_from" || name === "billing_to") && value) {
        updated.period_month = "";
      }

      // Check whether invoice number or billing period changed

      return updated;
    });

    if (validationErrors[name]) {
      setValidationErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }

    if (name === "client_id") {
      setProjectsWithEmployees([]);
      setCheckedProjects(new Set());
      setCheckedEmployees(new Set());
      setEmployeeInputsByProject({});

      if (value) fetchClientDetails(value);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    resetAllViews();
    setShowPreview(true);
  };

  const handleEditPreview = () => {
    resetAllViews();
    setShowForm(true);
  };

  const handleEditorContinue = async (updatedInvoiceData) => {
    setLoading(true);

    try {
      const invoiceId = updatedInvoiceData.invoice.id;

      const payload = {
        invoice_no: updatedInvoiceData.invoice.invoice_no,
        client_id: updatedInvoiceData.invoice.client_id,
        issue_date: updatedInvoiceData.invoice.issue_date,
        total_amount: Number(
          Math.round(Number(updatedInvoiceData.totalAmount) * 100) / 100,
        ),
      };

      const res = await fetch(`${API_URL}/${invoiceId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Failed to update invoice");
      }

      await res.json();

      // Update PDF with edited data
      setPdfInvoiceData(updatedInvoiceData);

      // Refresh invoice list with updated database amount
      await fetchInvoices();

      setShowEditor(false);
      setShowSample(true);

      toast.success("Invoice updated successfully!");
    } catch (err) {
      toast.error(err.message || "Failed to update invoice");
    } finally {
      setLoading(false);
    }
  };

  const handleFinalSubmit = async () => {
    setLoading(true);

    try {
      // 1 - collect project ids
      const project_ids = Array.from(checkedProjects);

      // 2 - build employee_entries
      const employee_entries = [];
      Object.keys(employeeInputsByProject).forEach((projIdStr) => {
        const projId = Number(projIdStr);
        const empMap = employeeInputsByProject[projId] || {};
        Object.keys(empMap).forEach((eid) => {
          const idNum = Number(eid);
          if (!checkedEmployees.has(idNum)) return;

          const vals = empMap[eid] || {};
          const proj = projectsWithEmployees.find((p) => p.id === projId);
          const empFullData =
            proj?.employees.find((e) => e.id === idNum) || null;

          employee_entries.push({
            project_id: projId,
            employee_id: idNum,
            project_emp_code: empFullData?.project_emp_code || null,
            billing_amt: empFullData?.billing_amt || 0,
            billing_method: empFullData?.billing_method || null,
            overtime_amt: empFullData?.overtime_amt || vals.overtime_rate || 0,
            days: Number(vals.days || 0),
            paid_leaves: Number(vals.paid_leaves || 0),
            unpaid_leaves: Number(vals.unpaid_leaves || 0),
            over_time: Number(vals.over_time || 0),
            overtime_rate: Number(vals.overtime_rate || 0),
            remark_days: String(vals.remark_days || ""),
            remark_overtime: String(vals.remark_overtime || ""),
            total_days: Number(vals.total_days || 0),
          });
        });
      });

      // 3 - compute total
      const totalAmount = computePreviewTotal();

      // 4 - payload
      const payload = {
        ...formData,

        billing_from: formData.period_month
          ? null
          : formData.billing_from || null,

        billing_to: formData.period_month ? null : formData.billing_to || null,

        period_month: formData.period_month || null,

        project_ids,
        employees: employee_entries,
        total_amount: Number(Math.round(totalAmount.total * 100) / 100),
      };

      // 5 - Create or Update Invoice
      const res = await fetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || "Failed to save invoice");
      }

      const result = await res.json();
      const savedInvoice = result.invoice;
      // const companyId = savedInvoice.company_id;
      const comp_id =
        clients.find((c) => String(c.id) === String(formData.client_id)) ||
        null;
      const companyRes = await fetch(`${COMPANY_URL}/${comp_id.company_id}`);
      if (!companyRes.ok) throw new Error("Failed to fetch company details");

      const companyDetails = await companyRes.json();

      const pdfData = {
        invoice: savedInvoice,
        billingFrom: formData.billing_from,
        billingTo: formData.billing_to,
        periodMonth: formData.period_month,
        client:
          clients.find((c) => String(c.id) === String(formData.client_id)) ||
          null,
        company: companyDetails.company,
        projects: projectsWithEmployees,
        employeesRaw: employeeInputsByProject,
        employeeEntries: employee_entries,
        selectedProjects: Array.from(checkedProjects),
        selectedEmployees: Array.from(checkedEmployees),
        totalAmount: Number(Math.round(totalAmount.total * 100) / 100),
      };

      setPdfInvoiceData(pdfData);

      setShowEditor(true);
      setShowSample(false);
      setShowForm(false);
      setShowPreview(false);
      toast.success(editingId ? "Invoice updated!" : "Invoice created!");

      // Clear the form
      setFormData(emptyForm);
      setEditingId(null);
      setProjectsWithEmployees([]);
      setCheckedProjects(new Set());
      setCheckedEmployees(new Set());
      setEmployeeInputsByProject({});

      if (fetchInvoices) fetchInvoices();
    } catch (err) {
      toast.error(err?.message || "Failed to create invoice");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (id) => {
    setDeleteId(id);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/${deleteId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete invoice");
      toast.success("Invoice deleted successfully!");
      await fetchInvoices(); // refresh table
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete invoice",
      );
    } finally {
      setDeleteId(null);
      setShowDeleteModal(false);
      setLoading(false);
    }
  };

  const cancelDelete = () => {
    setDeleteId(null);
    setShowDeleteModal(false);
  };

  const handleGeneratePdf = async (id) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/${id}`);
      if (!res.ok) throw new Error("Failed to fetch invoice details");
      const apiRes = await res.json();

      const invoiceFromServer = apiRes.invoice;
      const clientFromServer = apiRes.client;

      const totalFromApi =
        apiRes.totalAmount ?? invoiceFromServer?.total_amount ?? null;
      const computedTotalFallback = computePreviewTotal();
      const pdfData = {
        invoice: invoiceFromServer,
        client: clientFromServer,
        projects: apiRes.projects || projectsWithEmployees,
        employeesRaw: apiRes.employeesRaw || employeeInputsByProject,
        employeeEntries: apiRes.employeeEntries || [],
        selectedProjects:
          apiRes.selectedProjects || Array.from(checkedProjects),
        selectedEmployees:
          apiRes.selectedEmployees || Array.from(checkedEmployees),
        totalAmount: Number(totalFromApi ?? computedTotalFallback.total),
      };

      setPdfInvoiceData(pdfData);
      setShowSample(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate PDF",
      );
    } finally {
      setLoading(false);
    }
  };

  // toggle project checked
  const toggleProject = (projectId) => {
    const next = new Set(checkedProjects);
    if (next.has(projectId)) {
      next.delete(projectId);
      const proj = projectsWithEmployees.find((p) => p.id === projectId);
      if (proj?.employees) {
        const nextEmp = new Set(checkedEmployees);
        proj.employees.forEach((e) => nextEmp.delete(e.id));
        setCheckedEmployees(nextEmp);
      }
    } else {
      next.add(projectId);
      const proj = projectsWithEmployees.find((p) => p.id === projectId);
      if (proj?.employees) {
        const nextEmp = new Set(checkedEmployees);
        proj.employees.forEach((e) => nextEmp.add(e.id));
        setCheckedEmployees(nextEmp);
      }
    }
    setCheckedProjects(next);
  };

  // toggle employee checked
  const toggleEmployee = (employeeId) => {
    const next = new Set(checkedEmployees);
    if (next.has(employeeId)) next.delete(employeeId);
    else next.add(employeeId);
    setCheckedEmployees(next);
  };

  // handle per-employee numeric input change
  const handleEmployeeInputChange = (projectId, employeeId, field, value) => {
    setEmployeeInputsByProject((prev) => {
      const byProj = { ...prev };
      byProj[projectId] = { ...(byProj[projectId] || {}) };
      byProj[projectId][employeeId] = {
        ...(byProj[projectId][employeeId] || {
          days: "",
          paid_leaves: "",
          unpaid_leaves: "",
          over_time: "",
        }),
        [field]: value,
      };
      return byProj;
    });
  };

  const computePreviewTotal = () => {
    const resources = [];

    Object.keys(employeeInputsByProject).forEach((projIdStr) => {
      const projId = Number(projIdStr);
      const proj = projectsWithEmployees.find((p) => p.id === projId);
      if (!proj) return;
      const empMap = employeeInputsByProject[projId] || {};

      Object.keys(empMap).forEach((eid) => {
        const empId = Number(eid);
        if (!checkedEmployees.has(empId)) return;

        const vals = empMap[eid] || {};

        const workingUnits = Number(vals.days || 0);
        const paidLeaves = Number(vals.paid_leaves || 0);
        const unpaidLeaves = Number(vals.unpaid_leaves || 0);
        const overtimeHours = Number(vals.over_time || 0);

        const employee = (proj.employees || []).find(
          (e) => Number(e.id) === empId,
        );

        const billingMethod = String(
          employee?.billing_method || proj.billing_method || "days",
        )
          .trim()
          .toLowerCase();

        const billingAmt = Number(
          employee?.billing_amt ?? proj.billing_amt ?? 0,
        );

        const overtimeRate = Number(
          employee?.overtime_amt ?? vals.overtime_rate ?? 0,
        );

        let baseAmount = 0;

        // Hourly billing
        if (["hour", "hours", "hourly"].includes(billingMethod)) {
          const payableHours = workingUnits + paidLeaves - unpaidLeaves;

          baseAmount = payableHours * billingAmt;
        }

        // Daily billing
        else if (["day", "days", "daily"].includes(billingMethod)) {
          const payableDays = workingUnits + paidLeaves - unpaidLeaves;

          baseAmount = payableDays * billingAmt;
        }

        // Monthly billing
        else if (["month", "months", "monthly"].includes(billingMethod)) {
          const totalDays = Number(vals.total_days || 0);

          if (totalDays > 0) {
            const perDayRate = billingAmt / totalDays;

            const payableDays = workingUnits + paidLeaves - unpaidLeaves;

            baseAmount = payableDays * perDayRate;
          }
        }

        const overtimeAmount = overtimeRate * overtimeHours;

        const totalEmpAmount = Number((baseAmount + overtimeAmount).toFixed(2));

        resources.push({
          projectId: projId,
          employeeId: empId,
          totalEmpAmount,
        });
      });
    });

    // subtotal
    const rawSubTotal = resources.reduce(
      (acc, r) => acc + (Number(r.totalEmpAmount) || 0),
      0,
    );
    const subTotal = Math.round(rawSubTotal);

    // GST logic — reuse same rules as GeneratePDF
    const gstRateStr =
      clients.find((c) => String(c.id) === String(formData.client_id))
        ?.tax_rate ||
      clients.find((c) => String(c.id) === String(formData.client_id))
        ?.gst_rate ||
      null;
    // Fallback to form/client value if available in invoiceData
    const gstRateFromInvoiceData =
      pdfInvoiceData?.client?.tax_rate ?? pdfInvoiceData?.client?.gst_rate;
    const gstRateFinal = (gstRateFromInvoiceData ?? gstRateStr) || null;

    let igst = 0,
      cgst = 0,
      sgst = 0,
      gstType = "NONE";

    if (!gstRateFinal || gstRateFinal === "N/A") {
      gstType = "NONE";
    } else if (gstRateFinal.toString().includes("18")) {
      gstType = "IGST";
      igst = Math.round((subTotal * 18) / 100);
    } else if (gstRateFinal.toString().includes("9")) {
      gstType = "CGST_SGST";
      cgst = Math.round((subTotal * 9) / 100);
      sgst = Math.round((subTotal * 9) / 100);
    }

    const total = subTotal + igst + cgst + sgst;

    return { subTotal, igst, cgst, sgst, total, gstType };
  };

  const columnDefs = [
    {
      field: "invoice_no",
      headerName: "Invoice No",
      minWidth: 130,
      filter: true,
      floatingFilter: true,
      sortable: true,
      resizable: true,
    },
    {
      field: "client_name",
      headerName: "Client Name",
      minWidth: 150,
      filter: true,
      floatingFilter: true,
      sortable: true,
      resizable: true,
    },
    {
      field: "issue_date",
      headerName: "Issue Date",
      minWidth: 130,
      filter: true,
      floatingFilter: true,
      sortable: true,
      resizable: true,
      valueFormatter: (params) => {
        if (!params.value) return "";
        const d = new Date(params.value);
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
      },
    },
    {
      field: "total_amount",
      headerName: "Total Amount",
      minWidth: 130,
      filter: true,
      floatingFilter: true,
      sortable: true,
      resizable: true,
      valueFormatter: (params) => {
        const v = Number(params.value || 0);
        return v.toLocaleString("en-IN", {
          style: "currency",
          currency: "INR",
        });
      },
    },
    {
      field: "Actions",
      headerName: "Actions",
      minWidth: 100,
      cellRenderer: (params) => (
        <ActionCellRenderer
          data={params.data}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onGeneratePdf={handleGeneratePdf}
        />
      ),
      sortable: false,
      filter: false,
      resizable: true,
    },
  ];

  return (
    <div className="min-h-screen font-sans">
      <Toaster position="top-right" reverseOrder={false} />
      <LoaderOverlay isLoading={loading} message="Processing..." />

      <DashboardPdf />
      <div className=" mx-auto p-4 md:p-8">
        {/* Header */}
        <div className={!showForm && !showPreview ? "mb-0" : "mb-8"}>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 mb-2">
                Invoice Management
              </h1>

              <p className="text-slate-600">
                Create, manage, and generate invoices
              </p>
            </div>

            {!showForm && !showPreview && !showSample && (
              <button
                onClick={handleOpenForm}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-md transition-colors"
              >
                <Plus className="h-5 w-5" />
                Add Invoice
              </button>
            )}
          </div>
        </div>

        {showForm && (
          <div className="mb-8 bg-white rounded-lg shadow-md overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-2xl font-bold text-slate-900">
                {editingId ? "Edit Invoice" : "Add New Invoice"}
              </h2>
              <p className="text-slate-600 text-sm mt-1">
                {editingId
                  ? "Update invoice information"
                  : "Fill in the details to create a new invoice"}
              </p>
            </div>
            <div className="p-6">
              <form onSubmit={handleFormSubmit} className="space-y-6">
                {/* Invoice No and Client */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Invoice No <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      name="invoice_no"
                      value={formData.invoice_no}
                      onChange={handleChange}
                      placeholder="Enter invoice number"
                      className={`w-full px-3 py-2 h-10 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition ${
                        validationErrors.invoice_no
                          ? "border-red-500 bg-red-50"
                          : "border-slate-300 bg-white"
                      }`}
                    />
                    {validationErrors.invoice_no && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.invoice_no}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Select Client <span className="text-red-600">*</span>
                    </label>
                    <select
                      name="client_id"
                      value={formData.client_id}
                      onChange={handleChange}
                      className={`w-full px-3 h-10 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition ${
                        validationErrors.client_id
                          ? "border-red-500 bg-red-50"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      <option value="">-- Select Client --</option>
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name}
                        </option>
                      ))}
                    </select>
                    {validationErrors.client_id && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.client_id}
                      </p>
                    )}
                  </div>
                </div>

                {/* Issue Date + Billing From + Billing To */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Issue Date */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Issue Date
                    </label>
                    <input
                      type="date"
                      name="issue_date"
                      min={formData.billing_from || undefined}
                      value={formData.issue_date}
                      onClick={(e) => e.currentTarget.showPicker?.()}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    {validationErrors.issue_date && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.issue_date}
                      </p>
                    )}
                  </div>

                  {/* Billing From */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Billing From
                    </label>
                    <input
                      type="date"
                      name="billing_from"
                      value={formData.billing_from}
                      onChange={handleChange}
                      onClick={(e) => e.currentTarget.showPicker?.()}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    {validationErrors.billing_from && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.billing_from}
                      </p>
                    )}
                  </div>

                  {/* Billing To */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Billing To
                    </label>
                    <input
                      type="date"
                      name="billing_to"
                      min={formData.billing_from || undefined}
                      value={formData.billing_to}
                      onChange={handleChange}
                      onClick={(e) => e.currentTarget.showPicker?.()}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    {validationErrors.billing_to && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.billing_to}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-900 mb-2">
                      Period Month
                    </label>
                    <input
                      type="month"
                      name="period_month"
                      min={formData.period_month || undefined}
                      value={formData.period_month}
                      onChange={handleChange}
                      onClick={(e) => e.currentTarget.showPicker?.()}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    {validationErrors.period_month && (
                      <p className="text-red-600 text-sm mt-1">
                        {validationErrors.period_month}
                      </p>
                    )}
                  </div>
                </div>

                {/* Projects & Employees nested UI */}
                <div>
                  {/* Projects */}
                  {projectsWithEmployees.length > 0 && (
                    <div className="mb-4">
                      <h3 className="text-lg font-medium text-slate-900 mb-2">
                        Projects
                      </h3>
                      <div className="space-y-3">
                        {projectsWithEmployees.map((proj) => (
                          <div
                            key={proj.id}
                            className="bg-slate-50 rounded-lg p-4 border"
                          >
                            <div className="flex items-center justify-between mb-3">
                              <label className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={checkedProjects.has(proj.id)}
                                  onChange={() => toggleProject(proj.id)}
                                  className="h-4 w-4 accent-blue-600"
                                />
                                <span className="font-semibold text-slate-800">
                                  {proj.project_name || proj.name}
                                </span>
                              </label>
                            </div>

                            {/* Employees for the project */}
                            <div className="space-y-2">
                              {(proj.employees || []).map((emp) => {
                                const empId = emp.id;

                                const billingMethod = String(
                                  emp.billing_method ||
                                    proj.billing_method ||
                                    "days",
                                )
                                  .trim()
                                  .toLowerCase();

                                const isHourly = [
                                  "hour",
                                  "hours",
                                  "hourly",
                                ].includes(billingMethod);

                                const isMonthly = [
                                  "month",
                                  "months",
                                  "monthly",
                                ].includes(billingMethod);
                                const empVals = (employeeInputsByProject[
                                  proj.id
                                ] &&
                                  employeeInputsByProject[proj.id][empId]) || {
                                  days: "",
                                  paid_leaves: "",
                                  unpaid_leaves: "",
                                  over_time: "",
                                };
                                return (
                                  <div
                                    key={emp.id}
                                    className="grid grid-cols-12 gap-3 items-center bg-white p-2 rounded-md"
                                  >
                                    <div className="col-span-3 flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={checkedEmployees.has(empId)}
                                        onChange={() => toggleEmployee(empId)}
                                        className="h-4 w-4 accent-blue-600"
                                      />
                                      <div className="text-sm font-medium text-slate-900">
                                        {emp.name}
                                      </div>
                                    </div>

                                    <div className="col-span-9 grid grid-cols-4 gap-2">
                                      {/* ⭐ Working Days */}
                                      <div className="flex flex-col">
                                        <label className="mb-1 ml-2 text-xs font-semibold text-slate-600">
                                          {isHourly
                                            ? "Working Hours"
                                            : isMonthly
                                              ? "Payable Days"
                                              : "Working Days"}
                                        </label>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          placeholder={
                                            isHourly
                                              ? "Working Hours"
                                              : isMonthly
                                                ? "Payable Days"
                                                : "Working Days"
                                          }
                                          value={empVals.days}
                                          onChange={(e) =>
                                            handleEmployeeInputChange(
                                              proj.id,
                                              empId,
                                              "days",
                                              e.target.value,
                                            )
                                          }
                                          className="w-full px-2 py-2 border border-slate-200 rounded-md 
  focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />

                                        {/* ⭐ Total Days (ONLY for Monthly billing) */}
                                        {isMonthly && (
                                          <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="Total days"
                                            value={empVals.total_days || ""}
                                            onChange={(e) =>
                                              handleEmployeeInputChange(
                                                proj.id,
                                                empId,
                                                "total_days",
                                                e.target.value,
                                              )
                                            }
                                            className="w-full mt-2 px-2 py-2 border border-slate-200 rounded-md 
  focus:outline-none focus:ring-1 focus:ring-blue-400"
                                          />
                                        )}
                                      </div>

                                      {/* ⭐ Paid Leaves */}
                                      <div className="flex flex-col">
                                        <label className="mb-1 ml-2 text-xs font-semibold text-slate-600">
                                          {isHourly
                                            ? "Paid Leave Hours"
                                            : isMonthly
                                              ? "Paid Leave Days"
                                              : "Paid Leaves"}
                                        </label>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          placeholder={
                                            isHourly
                                              ? "Paid Leave Hours"
                                              : isMonthly
                                                ? "Paid Leave Days"
                                                : "Paid Leaves"
                                          }
                                          value={empVals.paid_leaves}
                                          onChange={(e) =>
                                            handleEmployeeInputChange(
                                              proj.id,
                                              empId,
                                              "paid_leaves",
                                              e.target.value,
                                            )
                                          }
                                          className="w-full px-2 py-2 border border-slate-200 rounded-md 
  focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />
                                      </div>

                                      {/* ⭐ Unpaid Leaves */}
                                      <div className="flex flex-col">
                                        <label className="mb-1 ml-2 text-xs font-semibold text-slate-600">
                                          {isHourly
                                            ? "Unpaid Leave Hours"
                                            : isMonthly
                                              ? "Unpaid Leave Days"
                                              : "Unpaid Leaves"}
                                        </label>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          placeholder={
                                            isHourly
                                              ? "Unpaid Leave Hours"
                                              : isMonthly
                                                ? "Unpaid Leave Days"
                                                : "Unpaid Leaves"
                                          }
                                          value={empVals.unpaid_leaves}
                                          onChange={(e) =>
                                            handleEmployeeInputChange(
                                              proj.id,
                                              empId,
                                              "unpaid_leaves",
                                              e.target.value,
                                            )
                                          }
                                          className="w-full px-2 py-2 border border-slate-200 rounded-md 
  focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />

                                        {/* ⭐ Remark appears ONLY if paid or unpaid leaves entered */}
                                        {(empVals.paid_leaves ||
                                          empVals.unpaid_leaves) && (
                                          <input
                                            type="text"
                                            placeholder="Remark"
                                            value={empVals.remark_days || ""}
                                            onChange={(e) =>
                                              handleEmployeeInputChange(
                                                proj.id,
                                                empId,
                                                "remark_days",
                                                e.target.value,
                                              )
                                            }
                                            className="w-full mt-2 px-2 py-2 border border-slate-200 rounded-md 
  focus:outline-none focus:ring-1 focus:ring-blue-400"
                                          />
                                        )}
                                      </div>

                                      {/* ⭐ Overtime + Remark */}
                                      <div className="flex flex-col">
                                        <label className="mb-1 ml-2 text-xs font-semibold text-slate-600">
                                          Overtime
                                        </label>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          placeholder="Overtime"
                                          value={empVals.over_time}
                                          onChange={(e) => {
                                            const value = e.target.value;
                                            handleEmployeeInputChange(
                                              proj.id,
                                              empId,
                                              "over_time",
                                              value,
                                            );

                                            if (value === "") {
                                              handleEmployeeInputChange(
                                                proj.id,
                                                empId,
                                                "remark_overtime",
                                                "",
                                              );
                                            }
                                          }}
                                          className="w-full px-2 py-2 border border-slate-200 rounded-md 
                    focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />

                                        {empVals.over_time !== "" && (
                                          <input
                                            type="text"
                                            placeholder="Remark"
                                            value={empVals.remark_overtime}
                                            onChange={(e) =>
                                              handleEmployeeInputChange(
                                                proj.id,
                                                empId,
                                                "remark_overtime",
                                                e.target.value,
                                              )
                                            }
                                            className="w-full mt-2 px-2 py-2 border border-slate-200 rounded-md 
                      focus:outline-none focus:ring-1 focus:ring-blue-400"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* If no projects loaded but a client chosen, show message */}
                  {formData.client_id && projectsWithEmployees.length === 0 && (
                    <p className="text-sm text-slate-500">
                      No projects/employees found for the selected client.
                    </p>
                  )}
                </div>

                {/* Buttons */}
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setFormData(emptyForm);
                      setEditingId(null);
                      setValidationErrors({});
                      setProjectsWithEmployees([]);
                      setCheckedProjects(new Set());
                      setCheckedEmployees(new Set());
                      setEmployeeInputsByProject({});
                    }}
                    className="px-4 py-2 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium rounded-lg transition-colors"
                  >
                    {loading ? "Loading..." : "Preview"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showPreview && (
          <div className="mt-3 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Preview & Confirm
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review the information before submitting
                </p>
              </div>

              <span className="inline-flex items-center w-fit px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-700">
                Invoice Preview
              </span>
            </div>

            <div className="p-4 space-y-3">
              {/* Invoice Details */}
              <div>
                <h3 className="text-base font-semibold text-slate-900 mb-4">
                  Invoice Details
                </h3>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {[
                    {
                      label: "Invoice No",
                      value: formData.invoice_no,
                    },
                    {
                      label: "Client",
                      value:
                        clients.find(
                          (c) => String(c.id) === String(formData.client_id),
                        )?.name || "—",
                    },
                    {
                      label: "Issue Date",
                      value: formData.issue_date,
                    },
                    {
                      label: "Billing From",
                      value: formData.billing_from,
                    },
                    {
                      label: "Billing To",
                      value: formData.billing_to,
                    },

                    {
                      label: "Period Month",
                      value: formData.period_month
                        ? new Date(
                            `${formData.period_month}-01T00:00:00`,
                          ).toLocaleDateString("en-US", {
                            month: "long",
                            year: "numeric",
                          })
                        : "—",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide mb-1">
                        {item.label}
                      </p>

                      <p className="text-sm font-semibold text-slate-900">
                        {item.value || "—"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Projects & Employees */}
              <div>
                <h3 className="text-base font-semibold text-slate-900 mb-4">
                  Projects & Employees
                </h3>

                <div className="space-y-4">
                  {projectsWithEmployees
                    .filter((p) => checkedProjects.has(p.id))
                    .map((p) => (
                      <div
                        key={p.id}
                        className="border border-slate-200 rounded-xl overflow-hidden"
                      >
                        {/* Project Name */}
                        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200">
                          <h4 className="font-semibold text-slate-800">
                            {p.project_name}
                          </h4>
                        </div>

                        {/* Employees */}
                        <div className="px-3 py-2 space-y-2">
                          {(p.employees || [])
                            .filter((e) => checkedEmployees.has(e.id))
                            .map((e) => {
                              const vals =
                                employeeInputsByProject[p.id]?.[e.id] || {};

                              const billingMethod = String(
                                e.billing_method || p.billing_method || "days",
                              )
                                .trim()
                                .toLowerCase();

                              const isHourly = [
                                "hour",
                                "hours",
                                "hourly",
                              ].includes(billingMethod);

                              return (
                                <div
                                  key={e.id}
                                  className="flex flex-row items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="font-medium text-slate-900">
                                      {e.name}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-1">
                                      Employee
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap gap-2 text-xs">
                                    <span className="px-3 py-2 rounded-lg bg-blue-50 text-blue-700">
                                      {isHourly ? "Hours" : "Days"}:{" "}
                                      {vals.days || 0}
                                    </span>

                                    <span className="px-3 py-2 rounded-lg bg-green-50 text-green-700">
                                      Paid: {vals.paid_leaves || 0}
                                    </span>

                                    <span className="px-3 py-2 rounded-lg bg-red-50 text-red-700">
                                      Unpaid: {vals.unpaid_leaves || 0}
                                    </span>

                                    <span className="px-3 py-2 rounded-lg bg-purple-50 text-purple-700">
                                      OT: {vals.over_time || 0}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Total Amount */}
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 flex flex-row items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-blue-700">
                    Total Invoice Amount
                  </p>
                  <p className="text-xs text-blue-600 mt-1">
                    Including applicable GST
                  </p>
                </div>

                <p className="text-lg font-bold text-blue-900">
                  {computePreviewTotal().total.toLocaleString("en-IN", {
                    style: "currency",
                    currency: "INR",
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-5 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleEditPreview}
                  className="px-4 py-2 text-sm border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Edit Details
                </button>

                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={loading}
                  className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-lg shadow-sm transition-colors"
                >
                  {loading ? "Submitting..." : "Confirm & Submit"}
                </button>
              </div>
            </div>
          </div>
        )}

        {deleteId && (
          <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-50">
            <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-sm">
              <h2 className="text-lg font-semibold text-slate-900 mb-2">
                Delete Invoice?
              </h2>
              <p className="text-sm text-slate-600 mb-6">
                This action cannot be undone.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setDeleteId(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={loading}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-medium rounded-lg transition-colors"
                >
                  {loading ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showDeleteModal && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
            <div className="bg-white p-6 rounded shadow-md w-96">
              <h2 className="text-lg font-semibold mb-4">Confirm Delete</h2>
              <p>Are you sure you want to delete this invoice?</p>
              <div className="flex justify-end gap-4 mt-6">
                <button
                  onClick={cancelDelete}
                  className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {showSample && pdfInvoiceData && (
          <div className="mt-4">
            <GeneratePDF invoiceData={pdfInvoiceData} />
            <div className="flex justify-center mt-4">
              <button
                onClick={() => {
                  setShowSample(false);
                  setPdfInvoiceData(null);
                }}
                className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white font-semibold rounded-lg shadow-md transition-colors"
              >
                Back to List
              </button>
            </div>
          </div>
        )}

        {showEditor && pdfInvoiceData && (
          <InvoiceEditor
            invoiceData={pdfInvoiceData}
            onBack={() => {
              setShowEditor(false);
              setPdfInvoiceData(null);
              // setShowPreview(true);
            }}
            onContinue={handleEditorContinue}
          />
        )}

        {!showForm && !showPreview && !showSample && (
          <div className="bg-white rounded-lg overflow-hidden">
            <div className="py-4">
              <h3 className="text-lg font-semibold text-slate-900">
                Invoices{" "}
                <span className="text-slate-500 font-normal">
                  ({invoices.length})
                </span>
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                {loading
                  ? "Loading invoices..."
                  : `Managing ${invoices.length} invoice${invoices.length !== 1 ? "s" : ""}`}
              </p>
            </div>
            <div
              className="ag-theme-quartz all-grid"
              style={{ height: "395px", width: "100%" }}
            >
              <AgGridReact
                rowData={invoices}
                columnDefs={columnDefs}
                pagination={true}
                paginationPageSize={10}
                paginationPageSizeSelector={[10, 20, 50, 100]}
                animateRows={true}
                onGridReady={onGridReady}
                ref={gridApiRef}
                defaultColDef={{
                  resizable: true,
                  sortable: true,
                  filter: true,
                }}
                overlayNoRowsTemplate={
                  invoices.length === 0
                    ? "<span>No invoices yet. Create your first invoice to get started!</span>"
                    : ""
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateInvoice;
