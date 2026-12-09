import React, { useState, useEffect, useRef } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronDown, Menu, X } from "lucide-react";

const DashboardPdf = () => {
  const [openDropdown, setOpenDropdown] = useState(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  const closeMenus = () => {
    setOpenDropdown(null);
    setIsMobileMenuOpen(false);
  };

  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!navRef.current?.contains(event.target)) {
        closeMenus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const toggleDropdown = (dropdown) => {
    setOpenDropdown((prev) => (prev === dropdown ? null : dropdown));
  };

  const closeDropdown = () => {
    setOpenDropdown(null);
  };

  return (
    <nav
      ref={navRef}
      className="bg-gradient-to-r from-blue-700 to-blue-900 shadow-lg"
    >
      <div className="mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex-shrink-0">
            <NavLink to="/dashboard">
              <img
                className="h-8 w-auto"
                src="../images/panorama-light-logo.png"
                alt="Panorama Logo"
              />
            </NavLink>
          </div>

          {/* Navigation */}
          <div className="flex items-center">
            <div className="hidden md:block">
              <div className="ml-10 flex items-baseline space-x-4">
                <NavItem to="/dashboard" label="Dashboard" />

                {/* Invoice Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => toggleDropdown("invoice")}
                    aria-expanded={openDropdown === "invoice"}
                    className="flex items-center gap-1 text-gray-300 hover:bg-blue-700 hover:text-white px-3 py-2 rounded-md text-sm font-medium"
                  >
                    Invoice
                    <ChevronDown
                      size={15}
                      strokeWidth={3}
                      className={`transition-transform duration-200 ${
                        openDropdown === "invoice" ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {openDropdown === "invoice" && (
                    <div className="absolute right-0 mt-2 w-56 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-20">
                      <div className="py-1" role="menu">
                        <DropdownItem
                          to="/genpdf/employee-onboarding"
                          label="Employee Onboarding"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/genpdf/client-onboarding"
                          label="Client Onboarding"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/genpdf/project-onboarding"
                          label="Project Onboarding"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/genpdf/create-invoice"
                          label="Generate Invoice"
                          onClick={closeDropdown}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <NavItem to="/genpayslip" label="Payslip" />

                {/* Letters Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => toggleDropdown("letters")}
                    aria-expanded={openDropdown === "letters"}
                    className="flex items-center gap-1 text-gray-300 hover:bg-blue-700 hover:text-white px-3 py-2 rounded-md text-sm font-medium"
                  >
                    Letters
                    <ChevronDown
                      size={15}
                      strokeWidth={3}
                      className={`transition-transform duration-200 ${
                        openDropdown === "letters" ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {openDropdown === "letters" && (
                    <div className="absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-20">
                      <div className="py-1" role="menu">
                        <DropdownItem
                          to="/letters/offer"
                          label="Offer Letter"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/letters/appointment"
                          label="Appointment Letter"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/letters/appraisal"
                          label="Appraisal Letter"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/letters/training"
                          label="Training Letter"
                          onClick={closeDropdown}
                        />

                        <DropdownItem
                          to="/letters/experience"
                          label="Experience Letter"
                          onClick={closeDropdown}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <button
            className="md:hidden text-white p-2"
            onClick={() => {
              setIsMobileMenuOpen((prev) => !prev);
              setOpenDropdown(null);
            }}
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          {/* Logout */}
          <div>
            <button
              onClick={handleLogout}
              className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded transition duration-300 ease-in-out"
            >
              Logout
            </button>
          </div>
        </div>
        {isMobileMenuOpen && (
          <div className="md:hidden pb-4 space-y-2">
            <NavItem to="/dashboard" label="Dashboard" onClick={closeMenus} />

            <div>
              <button
                onClick={() => toggleDropdown("invoice")}
                className="w-full flex items-center justify-between text-white px-3 py-2"
              >
                Invoice
                <ChevronDown
                  size={16}
                  className={openDropdown === "invoice" ? "rotate-180" : ""}
                />
              </button>

              {openDropdown === "invoice" && (
                <div className="pl-4 space-y-1">
                  <DropdownItem
                    to="/genpdf/employee-onboarding"
                    label="Employee Onboarding"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/genpdf/client-onboarding"
                    label="Client Onboarding"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/genpdf/project-onboarding"
                    label="Project Onboarding"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/genpdf/create-invoice"
                    label="Generate Invoice"
                    onClick={closeMenus}
                  />
                </div>
              )}
            </div>

            <NavItem to="/genpayslip" label="Payslip" onClick={closeMenus} />

            <div>
              <button
                onClick={() => toggleDropdown("letters")}
                className="w-full flex items-center justify-between text-white px-3 py-2"
              >
                Letters
                <ChevronDown
                  size={16}
                  className={openDropdown === "letters" ? "rotate-180" : ""}
                />
              </button>

              {openDropdown === "letters" && (
                <div className="pl-4 space-y-1">
                  <DropdownItem
                    to="/letters/offer"
                    label="Offer Letter"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/letters/appointment"
                    label="Appointment Letter"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/letters/appraisal"
                    label="Appraisal Letter"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/letters/training"
                    label="Training Letter"
                    onClick={closeMenus}
                  />
                  <DropdownItem
                    to="/letters/experience"
                    label="Experience Letter"
                    onClick={closeMenus}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

const NavItem = ({ to, label, onClick }) => (
  <NavLink
    to={to}
    onClick={onClick}
    className={({ isActive }) =>
      `px-3 py-2 rounded-md text-sm font-medium ${
        isActive
          ? "bg-blue-900 text-white"
          : "text-gray-300 hover:bg-blue-700 hover:text-white"
      }`
    }
  >
    {label}
  </NavLink>
);

const DropdownItem = ({ to, label, onClick }) => (
  <NavLink
    to={to}
    onClick={onClick}
    className={({ isActive }) =>
      `block px-4 py-2 text-sm ${
        isActive ? "bg-gray-100 text-gray-900" : "text-gray-700"
      } hover:bg-gray-100`
    }
    role="menuitem"
  >
    {label}
  </NavLink>
);

export default DashboardPdf;
