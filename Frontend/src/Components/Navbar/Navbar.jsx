// NavbarAdvanced.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  FaEnvelope,
  FaMapMarkerAlt,
  FaFacebookF,
  FaInstagram,
  FaTwitter,
  FaLinkedinIn,
  FaYoutube,
  FaWhatsapp,
  FaSearch,
  FaUser,
  FaTimes,
  FaPhone,
  FaChevronRight,
  FaArrowRight,
  FaShoppingCart,
} from "react-icons/fa";
import { hasStoredSignIn } from "../../utils/storedSignIn.js";
import { useCart, unitsIn } from "../../utils/cart.js";
import { PAYMENTS_ENABLED } from "../../utils/pricing.js";
import "./Navbar.css";
import LOGO_ASSET from "../../assets/Legal-Terminus-LOGO-GIF_300-x-150.gif";

// Module-level style constants — avoids new object allocation on every render
const ROTATE_STYLE = { transform: "rotate(90deg)" };
const RELATIVE_POS = { position: "relative" };
const TEXT_LEFT = { textAlign: "left" };
const PADDING_LEFT_12 = { paddingLeft: 12 };
const MARGIN_LEFT_12 = { marginLeft: 12 };
const MARGIN_TOP_6 = { marginTop: 6 };

const LOGO_GIF = LOGO_ASSET;

// ... same navData as before (kept for brevity) ...
const navData = [
  { id: "home", label: "Home", href: "/" },
  {
    id: "setup-business",
    label: "Setting Up a Business",
    children: [
      {
        id: "profit",
        label: "Profit Making Structure",
        items: [
          {
            label: "Private Limited Company Registration In India",
            href: "/setting-up-a-business/profit-making-structures/private-limited-company-registration-in-india",
          },
          {
            label: "Incorporation Of Wholly Owned Subsidiary In India",
            href: "/setting-up-a-business/profit-making-structures/incorporation-of-wholly-owned-subsidiary-in-india",
          },
          {
            label: "Public Limited Company Registration In India",
            href: "/setting-up-a-business/profit-making-structures/public-limited-company-registration-in-india",
          },
          {
            label: "One Person Company Registration In India",
            href: "/setting-up-a-business/profit-making-structures/one-person-company-registration-in-india",
          },
          {
            label: "Limited Liability Partnership Registration In India",
            href: "/setting-up-a-business/profit-making-structures/limited-liability-partnership-registration-in-india",
          },
          {
            label: "Partnership Firm Registration In India",
            href: "/setting-up-a-business/profit-making-structures/partnership-firm-registration-in-india",
          },
          {
            label: "Proprietorship Firm Registration In India",
            href: "/setting-up-a-business/profit-making-structures/proprietorship-firm-registration-in-india",
          },
        ],
      },
      {
        id: "nonprofit",
        label: "Non-Profit Making Structures",
        items: [
          {
            label: "Non-Profit Company/ Sec-8 Company Registration In India",
            href: "/setting-up-a-business/non-profit-making-structures/non-profit-company-sec-8-company-registration-in-india",
          },
          { label: "Trust Registration In India", href: "/setting-up-a-business/non-profit-making-structures/trust-registration-in-india" },
          { label: "Society Registration In India", href: "/setting-up-a-business/non-profit-making-structures/society-registration-in-india" },
        ],
      },
    ],
  },
  {
    id: "registrations",
    label: "Registrations & Returns",
    children: [
      {
        id: "registrations-main",
        label: "Registrations",
        items: [
          { label: "GST Registration In India", href: "/registrations-returns/registrations/gst-registration-in-india" },
          { label: "Udyam Registration In India", href: "/registrations-returns/registrations/udyam-registration-in-india" },
          { label: "EPF Registration In India", href: "/registrations-returns/registrations/epf-registration-in-india" },
          { label: "ESIC Registration In India", href: "/registrations-returns/registrations/esic-registration-in-india" },
          // Hidden from menu (page kept): Professional Tax Registration -> /professional-tax
          {
            label: "Shop & Commercial Establishments Registration In India",
            href: "/registrations-returns/registrations/shop-commercial-establishments-registration-in-india",
          },
          {
            label: "Odisha Labour Welfare Fund (OLWF) Registration",
            href: "/registrations-returns/license-certifications/odisha-labour-welfare-fund-olwf-registration",
          },
          { label: "Startup India Registration", href: "/registrations-returns/registrations/startup-india-registration" },
          { label: "Startup Odisha Registration", href: "/registrations-returns/registrations/startup-odisha-registration" },
        ],
      },
      {
        id: "licenses",
        label: "License & Certifications",
        items: [
          { label: "Importer Exporter Code Registration", href: "/registrations-returns/license-certifications/importer-exporter-code-registration" },
          { label: "Food License And Registration", href: "/registrations-returns/license-certifications/food-license-and-registration" },
          { label: "Trade License Registration", href: "/registrations-returns/license-certifications/trade-license-registration" },
          { label: "Labour License Registration", href: "/registrations-returns/license-certifications/labour-license-registration" },
          { label: "Bar Code Registration", href: "/registrations-returns/license-certifications/bar-code-registration" },
          { label: "ISO Certification In India", href: "/registrations-returns/license-certifications/iso-certification-in-india" },
        ],
      },
      {
        id: "return-filing",
        label: "Return Filing",
        items: [
          { label: "GST Return Filing", href: "/registrations-returns/return-filing/gst-return-filing" },
          { label: "ITR Filing (Business)", href: "/registrations-returns/return-filing/itr-filing-company" },
          { label: "ITR Filing (Individual)", href: "/registrations-returns/return-filing/itr-filing-individual" },
          { label: "Annual Filing (Company)", href: "/registrations-returns/return-filing/annual-filing-company" },
          { label: "Annual Filing (LLP)", href: "/registrations-returns/return-filing/annual-filing-llp" },
          { label: "EPF Return Filing", href: "/registrations-returns/return-filing/epf-return-filing" },
          { label: "ESI Return Filing", href: "/registrations-returns/return-filing/esi-return-filing" },
          // Hidden from menu (page kept): Professional Tax Return Filing -> /professional-tax-return
        ],
      },
    ],
  },
  {
    id: "event-compliances",
    label: "Event Based Compliances",
    children: [
      {
        id: "conversion",
        label: "Conversion In Form Of Business",
        items: [
          {
            label: "Proprietorship Firm To OPC Private Limited Company",
            href: "/event-based-compliances/conversion-in-form-of-business/conversion-of-proprietorship-into-opc-private-limited-company",
          },
          {
            label: "Proprietorship Firm To Private Limited Company",
            href: "/event-based-compliances/conversion-in-form-of-business/conversion-of-proprietorship-into-private-limited-company",
          },
          {
            label: "Partnership Firm To Limited Liability Partnership",
            href: "/event-based-compliances/conversion-in-form-of-business/conversion-of-partnership-into-limited-liability-partnership",
          },
          {
            label: "Partnership Firm To Private Limited Company",
            href: "/event-based-compliances/conversion-in-form-of-business/partnership-firm-to-private-limited-company",
          },
          {
            label: "LLP To Private Limited Company",
            href: "/event-based-compliances/conversion-in-form-of-business/conversion-of-llp-into-private-limited-company",
          },
          {
            label: "Private Limited Company To Limited Liability Partnership",
            href: "/event-based-compliances/conversion-in-form-of-business/conversion-of-private-limited-company-into-llp",
          },
          // Hidden from menu (pages kept):
          // Private Limited Company To Public Limited Company -> /conversion/private-to-public
          // Public Limited Company To Private Limited Company -> /conversion/public-to-private
        ],
      },
      // Hidden from menu (pages kept):
      // Updation Services category:
      //   Change In Name (LLP) -> /updation/change-name-llp
      //   Change In Registered Office Address (Company) -> /updation/change-address-company
      //   Change In Object (Company) -> /updation/change-object-company
      //   Increase In Authorised Capital (Company) -> /updation/increase-authorised-capital
      //   Add Or Remove A Director (Company) -> /updation/add-remove-director
      //   Change In Name (Company) -> /updation/change-name-company
      //   Change In Registered Office Address (LLP) -> /updation/change-address-llp
      //   Change In Object (LLP) -> /updation/change-object-llp
      // Windup Services category:
      //   Dissolve A Private Limited Company -> /windup/dissolve-private
      //   Dissolve A Limited Liability Partnership -> /windup/dissolve-llp
      //   Dissolve A Partnership Firm -> /windup/dissolve-partnership
    ],
  },
  {
    id: "trademark",
    label: "Trademark",
    align: "left",
    children: [
      {
        id: "tm-services",
        label: "Registration And Compliance Services",
        items: [
          { label: "Trademark Application", href: "/trademark/registration-and-compliance-services/trademark-registration-in-india" },
          { label: "Trademark Renewal", href: "/trademark/registration-and-compliance-services/trademark-renewal-in-india" },
          {
            label: "Reply Of Examination Report",
            href: "/trademark/registration-and-compliance-services/reply-to-examination-report-trademark",
          },
          { label: "Trademark Opposition", href: "/trademark/registration-and-compliance-services/trademark-opposition-in-india" },
          { label: "Trademark Hearing", href: "/trademark/registration-and-compliance-services/trademark-hearing-in-india" },
        ],
      },
    ],
  },
  // Software services sold by the firm, delivered by Infynia Labs — a plain
  // link, not a mega menu: it is one page.
  { id: "technology", label: "Technology Services", href: "/technology-services" },
  {
    id: "know-us",
    label: "Know Us",
    align: "left",
    children: [
      { label: "About Us", href: "/about" },
      { label: "Contact Us", href: "/contact/us" },
      { label: "Media", href: "/media" },
      { label: "Our Blog", href: "/blog" },
      {
        label: "Policies",
        href: "#policies",
        children: [
          { label: "Terms & Conditions", href: "/policies/terms" },
          { label: "Privacy Policy", href: "/policies/privacy" },
          { label: "Refund Policy", href: "/policies/refund" },
          {
            label: "Confidentiality Policy",
            href: "/policies/confidentiality",
          },
        ],
      },
    ],
  },
];

/** #244: the cart link in the header, with a count of the services in it. */
function CartIcon() {
  // #244: every unit is a service (3 Trademark Registrations count 3).
  const count = unitsIn(useCart());
  const label = count ? `Cart, ${count} service${count === 1 ? "" : "s"}` : "Cart, empty";
  return (
    <div className="user-login-wrap">
      <a href="/cart" className="icon-btn user-login-btn nav-cart-btn" aria-label={label}>
        <FaShoppingCart />
        {count > 0 && <span className="nav-cart-count" aria-hidden="true">{count}</span>}
      </a>
      <span className="user-login-tooltip">Cart</span>
    </div>
  );
}

export default function NavbarAdvanced() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  // Listen for auth state changes. #476: Firebase is loaded only when this
  // browser holds a sign-in, or when one happens on this page (Login, Signup and
  // the checkout announce it with "lt-auth-change"), so signed-out visitors do
  // not download it.
  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;
    let started = false;
    const listen = () => {
      if (started) return;
      started = true;
      Promise.all([import("firebase/auth"), import("../../utils/firebase")]).then(
        ([{ onAuthStateChanged }, { getFirebaseAuth }]) => {
          if (cancelled) return;
          try {
            unsubscribe = onAuthStateChanged(getFirebaseAuth(), (user) => {
              setLoggedIn(!!user);
            });
          } catch {
            // Firebase not configured in this environment — continue unauthenticated
          }
        },
        () => {},
      );
    };
    hasStoredSignIn().then((signedIn) => { if (signedIn) listen(); });
    window.addEventListener("lt-auth-change", listen);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener("lt-auth-change", listen);
    };
  }, []);
  const [scrolled, setScrolled] = useState(false);
  const [megaOpenFor, setMegaOpenFor] = useState(null);
  const [activeMegaTab, setActiveMegaTab] = useState(null);
  const [mobileExpanded, setMobileExpanded] = useState({});
  const [nestedOpenItem, setNestedOpenItem] = useState(null);

  // NEW refs & state for positioning the right panel to run parallel to the left item
  const leftColRef = useRef(null); // container for left column
  const megaLeftRefs = useRef({}); // map: catId -> DOM node of the left tab button
  const [rightPanelStyle, setRightPanelStyle] = useState({
    top: 0,
    left: null,
  });

  const drawerRef = useRef(null);
  const megaTimeoutRef = useRef(null);

  // MOBILE two-step state:
  const [mobileActiveSub, setMobileActiveSub] = useState(null);

  // HEADER ref + dynamic spacer for fixed header behavior
  const headerRef = useRef(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          setScrolled(window.scrollY > 10);
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const measure = useCallback(() => {
    const h = headerRef.current
      ? headerRef.current.getBoundingClientRect().height
      : 0;
    setHeaderHeight(Math.ceil(h));
    document.documentElement.style.setProperty(
      "--site-header-height",
      `${Math.ceil(h)}px`
    );
  }, []);

  // Register resize listener once on mount only
  useEffect(() => {
    measure();
    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(measure, 100);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(resizeTimer);
    };
  }, [measure]);

  // Re-measure when header visually changes (scroll state or menu open)
  useEffect(() => {
    measure();
  }, [scrolled, isMenuOpen, measure]);

  useEffect(() => {
    if (isMenuOpen) {
      document.body.classList.add("no-scroll");
      setTimeout(() => drawerRef.current?.focus(), 0);
    } else {
      document.body.classList.remove("no-scroll");
      setMobileExpanded({});
      setMobileActiveSub(null);
    }
    return () => document.body.classList.remove("no-scroll");
  }, [isMenuOpen]);

  const isMenuOpenRef = useRef(isMenuOpen);
  isMenuOpenRef.current = isMenuOpen;

  const onKey = useCallback((e) => {
    if (e.key === "Escape") {
      setIsMenuOpen(false);
      setMegaOpenFor(null);
      setActiveMegaTab(null);
      setNestedOpenItem(null);
    }
  }, []);

  const onOutsideClick = useCallback((e) => {
    if (
      isMenuOpenRef.current &&
      drawerRef.current &&
      !drawerRef.current.contains(e.target)
    ) {
      setIsMenuOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onOutsideClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onOutsideClick);
    };
  }, [onKey, onOutsideClick]);

  const openMegaCompact = (id) => {
    clearTimeout(megaTimeoutRef.current);
    setMegaOpenFor(id);
    setActiveMegaTab(null);
    setNestedOpenItem(null);
  };

  const closeMegaDelayed = () => {
    clearTimeout(megaTimeoutRef.current);
    megaTimeoutRef.current = setTimeout(() => {
      setMegaOpenFor(null);
      setActiveMegaTab(null);
      setNestedOpenItem(null);
      setRightPanelStyle({ top: 0, left: null });
    }, 350);
  };

  // compute and set the right panel position so it lines up with the hovered left tab
  const showRightPanel = (tabId) => {
    setActiveMegaTab(tabId);
    setNestedOpenItem(null);

    const buttonEl = megaLeftRefs.current[tabId];
    const leftContainer = leftColRef.current;
    const outer =
      leftContainer?.closest(".mega-inner-compact") || leftContainer;

    const panelWidth = 360;
    const gap = 10;

    const topItem = navData.find((n) => n.id === megaOpenFor);
    const isLeftAligned = !!(topItem && topItem.align === "left");

    if (buttonEl && leftContainer && outer) {
      const btnRect = buttonEl.getBoundingClientRect();
      const leftRect = leftContainer.getBoundingClientRect();
      const outerRect = outer.getBoundingClientRect();

      const top = Math.round(btnRect.top - outerRect.top);

      let left;
      if (isLeftAligned) {
        left = Math.round(leftRect.left - outerRect.left - panelWidth - gap);
      } else {
        left = Math.round(leftRect.right - outerRect.left + gap);
      }

      setRightPanelStyle({ top, left });
    } else {
      setRightPanelStyle({ top: 0, left: null });
    }
  };

  const activeMegaTabRef = useRef(activeMegaTab);
  activeMegaTabRef.current = activeMegaTab;

  useEffect(() => {
    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (activeMegaTabRef.current) showRightPanel(activeMegaTabRef.current);
      }, 60);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(resizeTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nestedKey = (topId, catId, idx) =>
    `${topId}__${catId || "child"}__${idx}`;

  const openNested = (key) => setNestedOpenItem(key);
  const closeNested = () => setNestedOpenItem(null);

  const toggleMobileSection = (id) => {
    setMobileExpanded((prev) => {
      const newState = { ...prev, [id]: !prev[id] };
      if (!newState[id]) {
        if (mobileActiveSub && mobileActiveSub.startsWith(`${id}__`)) {
          setMobileActiveSub(null);
        }
      }
      return newState;
    });
  };

  const toggleMobileSub = (topId, catId) => {
    const key = `${topId}__${catId}`;
    setMobileActiveSub((prev) => (prev === key ? null : key));
  };

  return (
    <>
      {/* HEADER (fixed) */}
      <header
        ref={headerRef}
        className={`header-wrapper ${scrolled ? "scrolled" : ""} header-fixed`}
        aria-label="Site header"
        role="banner"
      >
        {/* TOP BAR */}
        <div className="topbar">
          <div className="topbar-inner">
            <div className="topbar-left">
              <div className="topbar-contact">
                <a
                  href="mailto:sales21@legalterminus.com"
                  className="topbar-link"
                >
                  <FaEnvelope className="topbar-icon" />
                  sales21@legalterminus.com
                </a>
                <span className="topbar-sep">|</span>
                <a href="tel:8280093456" className="topbar-link">
                  <FaPhone
                    className="topbar-icon"
                    style={ROTATE_STYLE}
                  />
                  8280093456
                </a>
                <span className="topbar-sep">/</span>
                <a href="tel:8280045432" className="topbar-link">
                  8280045432
                </a>
              </div>
            </div>

            <div className="topbar-right">
<div className="topbar-socials">
                <a
                  className="social"
                  href="https://www.facebook.com/LegalTerminusofficial"
                  aria-label="Facebook"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaFacebookF />
                </a>
                <a
                  className="social"
                  href="https://www.instagram.com/legalterminus/"
                  aria-label="Instagram"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaInstagram />
                </a>
                <a
                  className="social"
                  href="https://twitter.com/legalterminus"
                  aria-label="Twitter"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaTwitter />
                </a>
                <a
                  className="social"
                  href="https://www.youtube.com/@LegalTerminus"
                  aria-label="youtube"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaYoutube />
                </a>
                <a
                  className="social"
                  href="https://www.linkedin.com/company/legalterminus/"
                  aria-label="LinkedIn"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaLinkedinIn />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* MAIN NAV */}
        <nav
          className="main-nav"
          role="navigation"
          aria-label="Main navigation"
        >
          <div className="nav-inner">
            <div className="nav-left">
              <a className="brand" href="/">
                <img
                  src={LOGO_GIF}
                  alt="Industrify Logo"
                  className={`brand-logo ${scrolled ? "small" : ""}`}
                  width={scrolled ? 160 : 200}
                  height={scrolled ? 45 : 55}
                />
              </a>
            </div>

            <div className="nav-center" aria-hidden={false}>
              <ul className="nav-list" role="menubar">
                {navData.map((it) => {
                  const hasMega =
                    Array.isArray(it.children) && it.children.length > 0;
                  return (
                    <li
                      key={it.id}
                      className="nav-list-item"
                      role="none"
                      onMouseEnter={() => hasMega && openMegaCompact(it.id)}
                      onMouseLeave={() => hasMega && closeMegaDelayed()}
                    >
                      {hasMega ? (
                        <button
                          className="nav-link nav-link-button"
                          aria-haspopup="true"
                          aria-expanded={megaOpenFor === it.id}
                          onFocus={() => openMegaCompact(it.id)}
                          onBlur={() => closeMegaDelayed()}
                        >
                          {it.label}
                        </button>
                      ) : (
                        // Only Home is bold (decided May 2026). The style used to apply to every
                        // link without a dropdown, which made Technology Services bold too.
                        <a role="menuitem" href={it.href} className="nav-link" style={it.id === "home" ? { fontWeight: 700 } : undefined}>
                          {it.label}
                        </a>
                      )}

                      {/* MEGA */}
                      {hasMega && (
                        <div
                          className={`mega-menu ${
                            megaOpenFor === it.id
                              ? activeMegaTab
                                ? "expanded"
                                : "compact"
                              : ""
                          } ${it.align === "left" ? "left-align" : ""}`}
                          onMouseEnter={() => openMegaCompact(it.id)}
                          onMouseLeave={() => closeMegaDelayed()}
                          aria-hidden={megaOpenFor !== it.id}
                        >
                          <div className="mega-inner-compact">
                            {Array.isArray(it.children) &&
                            it.children[0] &&
                            it.children[0].items ? (
                              /* CATEGORY MODE */
                              <>
                                <div
                                  className="mega-left-compact"
                                  role="tablist"
                                  aria-label={`${it.label} categories`}
                                  ref={leftColRef}
                                >
                                  {it.children.map((cat) => (
                                    <button
                                      key={cat.id}
                                      ref={(el) => {
                                        if (el)
                                          megaLeftRefs.current[cat.id] = el;
                                      }}
                                      className={`mega-tab-compact ${
                                        activeMegaTab === cat.id ? "active" : ""
                                      }`}
                                      onMouseEnter={() =>
                                        showRightPanel(cat.id)
                                      }
                                      onFocus={() => showRightPanel(cat.id)}
                                      onClick={() => showRightPanel(cat.id)}
                                      aria-selected={activeMegaTab === cat.id}
                                    >
                                      {it.align === "left" ? (
                                        <>
                                          <span>{cat.label}</span>
                                          <FaChevronRight
                                            className={`mini-left`}
                                          />
                                        </>
                                      ) : (
                                        <>
                                          <span>{cat.label}</span>
                                          <FaChevronRight className="mini-right" />
                                        </>
                                      )}
                                    </button>
                                  ))}
                                </div>

                                <div
                                  className={`mega-right-panel ${
                                    activeMegaTab ? "visible" : ""
                                  }`}
                                  role="region"
                                  aria-live="polite"
                                  style={{
                                    top:
                                      rightPanelStyle.top != null
                                        ? `${rightPanelStyle.top}px`
                                        : undefined,
                                    left:
                                      rightPanelStyle.left != null
                                        ? `${rightPanelStyle.left}px`
                                        : undefined,
                                  }}
                                >
                                  {it.children.map((cat) => (
                                    <div
                                      key={cat.id}
                                      className={`mega-col ${
                                        activeMegaTab === cat.id
                                          ? "visible"
                                          : ""
                                      }`}
                                    >
                                      <ul className="mega-links">
                                        {cat.items.map((item, idx) => {
                                          const key = nestedKey(
                                            it.id,
                                            cat.id,
                                            idx
                                          );
                                          const hasNested =
                                            !!item.children &&
                                            Array.isArray(item.children) &&
                                            item.children.length > 0;
                                          return (
                                            <li
                                              key={key}
                                              className="mega-link-row"
                                            >
                                              {hasNested ? (
                                                <button
                                                  className="mega-link nested-trigger"
                                                  type="button"
                                                  onMouseEnter={() =>
                                                    openNested(key)
                                                  }
                                                  onFocus={() =>
                                                    openNested(key)
                                                  }
                                                  onClick={() =>
                                                    openNested(key)
                                                  }
                                                  aria-haspopup="true"
                                                  aria-expanded={
                                                    nestedOpenItem === key
                                                  }
                                                >
                                                  <span>{item.label}</span>
                                                </button>
                                              ) : (
                                                <a
                                                  className="mega-link"
                                                  href={item.href}
                                                  onClick={() => {
                                                    setMegaOpenFor(null);
                                                    setActiveMegaTab(null);
                                                  }}
                                                >
                                                  <span>{item.label}</span>
                                                </a>
                                              )}

                                              {hasNested && (
                                                <div
                                                  className={`nested-panel ${
                                                    nestedOpenItem === key
                                                      ? "open"
                                                      : ""
                                                  }`}
                                                  onMouseEnter={() =>
                                                    openNested(key)
                                                  }
                                                  onMouseLeave={() =>
                                                    setTimeout(() => {
                                                      if (
                                                        nestedOpenItem === key
                                                      )
                                                        setNestedOpenItem(null);
                                                    }, 300)
                                                  }
                                                  aria-hidden={
                                                    nestedOpenItem !== key
                                                  }
                                                >
                                                  <ul className="nested-links">
                                                    {item.children.map(
                                                      (sub, sidx) => (
                                                        <li
                                                          key={`${key}__${sidx}`}
                                                        >
                                                          <a
                                                            href={sub.href}
                                                            onClick={() => {
                                                              setMegaOpenFor(
                                                                null
                                                              );
                                                              setActiveMegaTab(
                                                                null
                                                              );
                                                              setNestedOpenItem(
                                                                null
                                                              );
                                                            }}
                                                          >
                                                            {sub.label}
                                                          </a>
                                                        </li>
                                                      )
                                                    )}
                                                  </ul>
                                                </div>
                                              )}
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    </div>
                                  ))}
                                </div>
                              </>
                            ) : (
                              /* DIRECT-CHILD MODE */
                              <>
                                <div
                                  className="mega-left-compact"
                                  role="tablist"
                                  aria-label={`${it.label} links`}
                                  ref={leftColRef}
                                >
                                  {it.children.map((child, idx) => {
                                    const key = nestedKey(it.id, null, idx);
                                    const hasNested =
                                      !!child.children &&
                                      Array.isArray(child.children) &&
                                      child.children.length > 0;

                                    return (
                                      <div
                                        key={key}
                                        style={RELATIVE_POS}
                                      >
                                        {!hasNested ? (
                                          <a
                                            href={child.href}
                                            className="mega-tab-compact"
                                            onClick={() => {
                                              setMegaOpenFor(null);
                                              setNestedOpenItem(null);
                                            }}
                                            style={TEXT_LEFT}
                                          >
                                            {child.label}
                                          </a>
                                        ) : (
                                          <button
                                            ref={(el) => {
                                              if (el)
                                                megaLeftRefs.current[key] = el;
                                            }}
                                            className={`mega-tab-compact ${
                                              nestedOpenItem === key
                                                ? "active"
                                                : ""
                                            }`}
                                            onMouseEnter={() => openNested(key)}
                                            onClick={() => openNested(key)}
                                          >
                                            {child.label}
                                            <FaChevronRight className="mini-right" />
                                          </button>
                                        )}

                                        {hasNested && (
                                          <div
                                            className={`nested-panel ${
                                              nestedOpenItem === key
                                                ? "open"
                                                : ""
                                            }`}
                                            onMouseEnter={() => openNested(key)}
                                            onMouseLeave={() =>
                                              setTimeout(() => setNestedOpenItem(null), 300)
                                            }
                                          >
                                            <ul className="nested-links">
                                              {child.children.map((sub, si) => (
                                                <li key={sub.href || sub.label}>
                                                  <a
                                                    href={sub.href}
                                                    onClick={() => {
                                                      setMegaOpenFor(null);
                                                      setNestedOpenItem(null);
                                                    }}
                                                  >
                                                    {sub.label}
                                                  </a>
                                                </li>
                                              ))}
                                            </ul>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="mega-right-panel" />
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="nav-right">
              {/* #244: the cart, with how many services are in it. Shown only
                  where online payment is switched on. */}
              {PAYMENTS_ENABLED && <CartIcon />}
              <div className="user-login-wrap">
                <a
                  href={loggedIn ? "/my-profile" : "/login"}
                  className="icon-btn user-login-btn"
                  aria-label={loggedIn ? 'My Portal' : 'User Login'}
                >
                  <FaUser />
                </a>
                <span className="user-login-tooltip">{loggedIn ? 'My Portal' : 'User Login'}</span>
              </div>

              <button
                className={`menu-trigger ${isMenuOpen ? "open" : ""}`}
                aria-expanded={isMenuOpen}
                aria-controls="premium-drawer"
                onClick={() => setIsMenuOpen((s) => !s)}
              >
                <span className="menu-bar" />
                <span className="menu-bar" />
                <span className="menu-bar" />
              </button>
            </div>
          </div>
        </nav>

        {/* Drawer overlay */}
        <div
          className={`premium-drawer-overlay ${isMenuOpen ? "active" : ""}`}
          onClick={() => setIsMenuOpen(false)}
          aria-hidden={!isMenuOpen}
        />

        {/* MOBILE DRAWER */}
        <aside
          id="premium-drawer"
          ref={drawerRef}
          className={`premium-drawer ${isMenuOpen ? "open" : ""}`}
          aria-hidden={!isMenuOpen}
          tabIndex={-1}
        >
          <div className="premium-drawer-header">
            <div className="premium-drawer-brand">
              <img
                src={LOGO_GIF}
                alt="Industrify Logo"
                className="premium-drawer-logo"
                width={180}
                height={50}
              />
              <span className="premium-drawer-tagline">
                Excellence in Every Pixel
              </span>
            </div>

            <button
              className="premium-close-btn"
              onClick={() => setIsMenuOpen(false)}
              aria-label="Close menu"
            >
              <FaTimes />
            </button>
          </div>

          <div className="premium-drawer-content">
            <div className="drawer-about">
              <h3 className="drawer-about-title">About Us</h3>
              <p className="drawer-about-text">
                At Legal Terminus, we simplify complex legal processes with trusted, professional, and client-focused solutions. Our team is committed to delivering reliable legal support with transparency, accuracy, and dedicated guidance for individuals, startups, and businesses.
              </p>

              <div className="drawer-cta-wrap">
                <a
                  href="/contact/us"
                  className="drawer-cta"
                  onClick={() => setIsMenuOpen(false)}
                >
                  Get In Touch <FaArrowRight />
                </a>
              </div>
            </div>

            {/* Drawer navigation */}
            <nav aria-label="Drawer Navigation">
              <ul className="premium-nav-list">
                {navData.map((item) => {
                  const hasChildren = !!item.children;
                  return (
                    <li key={item.id} className="premium-nav-item">
                      {!hasChildren ? (
                        <a
                          className="premium-nav-link"
                          href={item.href}
                          onClick={() => setIsMenuOpen(false)}
                        >
                          <span className="premium-link-text">
                            {item.label}
                          </span>
                          <FaChevronRight className="premium-link-arrow" />
                        </a>
                      ) : (
                        <>
                          <button
                            className="premium-nav-link"
                            onClick={() => toggleMobileSection(item.id)}
                            aria-expanded={!!mobileExpanded[item.id]}
                          >
                            <span className="premium-link-text">
                              {item.label}
                            </span>
                            <FaChevronRight className="premium-link-arrow" />
                          </button>

                          <div
                            className={`premium-sublist ${
                              mobileExpanded[item.id] ? "expanded" : ""
                            }`}
                          >
                            {item.children.map((cat) => {
                              if (cat.items) {
                                const subKey = `${item.id}__${cat.id}`;
                                const isActiveSub = mobileActiveSub === subKey;
                                return (
                                  <div
                                    key={cat.id}
                                    className="premium-subsection"
                                  >
                                    <button
                                      className="premium-nav-link simple"
                                      onClick={() =>
                                        toggleMobileSub(item.id, cat.id)
                                      }
                                      aria-expanded={isActiveSub}
                                    >
                                      <span className="premium-link-text">
                                        <strong>{cat.label}</strong>
                                      </span>
                                      <FaChevronRight className="premium-link-arrow" />
                                    </button>

                                    <div
                                      className={`premium-sublist ${
                                        isActiveSub ? "expanded" : ""
                                      }`}
                                      style={PADDING_LEFT_12}
                                    >
                                      <ul className="premium-sublinks">
                                        {cat.items.map((sub, i) => (
                                          <li key={i}>
                                            <a
                                              href={sub.href}
                                              onClick={() => {
                                                setIsMenuOpen(false);
                                                setMobileActiveSub(null);
                                              }}
                                              className="premium-nav-link simple"
                                            >
                                              <span className="premium-link-text">
                                                {sub.label}
                                              </span>
                                              <FaChevronRight className="premium-link-arrow" />
                                            </a>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  </div>
                                );
                              } else {
                                const hasInnerChildren =
                                  !!cat.children &&
                                  Array.isArray(cat.children) &&
                                  cat.children.length > 0;
                                return (
                                  <div
                                    key={cat.label}
                                    className="premium-subsection"
                                  >
                                    <a
                                      href={cat.href}
                                      onClick={() => setIsMenuOpen(false)}
                                      className="premium-nav-link simple"
                                    >
                                      <span className="premium-link-text">
                                        {cat.label}
                                      </span>
                                      <FaChevronRight className="premium-link-arrow" />
                                    </a>

                                    {hasInnerChildren && (
                                      <div style={MARGIN_LEFT_12}>
                                        {cat.children.map((c2, idx2) => (
                                          <a key={c2.href || c2.label}
                                            href={c2.href}
                                            onClick={() => setIsMenuOpen(false)}
                                            className="premium-nav-link simple"
                                            style={MARGIN_TOP_6}
                                          >
                                            <span className="premium-link-text">
                                              {c2.label}
                                            </span>
                                            <FaChevronRight className="premium-link-arrow" />
                                          </a>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                            })}
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>

            {loggedIn && (
              <div style={{ borderTop: "1px solid #eee", paddingTop: 12, marginTop: 12 }}>
                <a
                  href="/my-profile"
                  onClick={() => setIsMenuOpen(false)}
                  className="premium-nav-link"
                  style={{ display: "block", padding: "10px 0" }}
                >
                  <span className="premium-link-text">
                    <FaUser style={{ marginRight: 8, verticalAlign: "middle" }} />
                    My Portal
                  </span>
                  <FaChevronRight className="premium-link-arrow" />
                </a>
              </div>
            )}

            <div className="drawer-contact">
              <h4 className="drawer-contact-title">Contact Info</h4>

              <div className="drawer-contact-item">
                <FaMapMarkerAlt className="drawer-contact-icon" />
                <div className="drawer-contact-text">
                  Flat No 1B, RK Enclave, Plot No A/155, Saheed Nagar, Bhubaneswar, Odisha 751007
                </div>
              </div>

              <div className="drawer-contact-item">
                <FaPhone
                  className="drawer-contact-icon"
                  style={ROTATE_STYLE}
                />
                <div className="drawer-contact-text">8280093456 / 8280045432</div>
              </div>

              <div className="drawer-contact-item">
                <FaEnvelope className="drawer-contact-icon" />
                <div className="drawer-contact-text">
                  sales21@legalterminus.com
                </div>
              </div>
            </div>

            <div className="premium-social-section">
              <div className="premium-social-grid">
                <a
                  className="premium-social-link"
                  href="https://www.facebook.com/LegalTerminusofficial"
                  aria-label="Facebook"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaFacebookF />
                </a>
                <a
                  className="premium-social-link"
                  href="https://www.instagram.com/legalterminus/"
                  aria-label="Instagram"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaInstagram />
                </a>
                <a
                  className="premium-social-link"
                  href="https://x.com/legalterminus"
                  aria-label="Twitter"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaTwitter />
                </a>
                <a
                  className="premium-social-link"
                  href="https://www.linkedin.com/company/legalterminus/"
                  aria-label="LinkedIn"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaLinkedinIn />
                </a>
              </div>
            </div>
          </div>
        </aside>
      </header>

      {/* Spacer to keep document flow — height is the measured header height */}
      <div
        aria-hidden="true"
        style={{
          height: headerHeight ? `${headerHeight}px` : "auto",
          width: "100%",
        }}
      />
    </>
  );
}
