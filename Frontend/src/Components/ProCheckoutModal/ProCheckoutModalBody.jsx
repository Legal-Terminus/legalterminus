import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "../../utils/firebase";
import {
  startOrder, startCartOrder, confirmPayment, reportFailure, simulatePayment, payWithRazorpay, resultUrl,
  quoteOrder, isCouponError,
} from "../../utils/checkout";
import { addToCart, clearCart } from "../../utils/cart.js";
import { getUserProfile, saveUserProfile } from "../../utils/userProfile.js";
import { withGst, inr, loadPricing } from "../../utils/pricing.js";
import { registerUser } from "../../utils/registerUser.js";
import { isStrongPassword, PASSWORD_RULES_MESSAGE } from "../../utils/passwordRules.js";
import PasswordChecklist, { TermsAgreement, GoogleTermsNote } from "../PasswordChecklist/PasswordChecklist.jsx";
import {
  startGoogleSignIn, googleSignInMessage, UNSUPPORTED_BROWSER_MESSAGE,
} from "../../utils/googleSignIn.js";
import { getServiceDisplayName } from "../../utils/serviceConfig.js";
import "./ProCheckoutModal.css";

const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Delhi", "Jammu & Kashmir", "Ladakh", "Puducherry", "Chandigarh",
];

// Maps every possible failure code → what the user sees
const FAILURE_REASONS = {
  cancelled: {
    icon: "↩",
    colour: "#f57c00",
    title: "Payment Cancelled",
    message: "You cancelled the payment before it was completed.",
    tip: "No money has been deducted. Click \"Go Back\" to choose a payment method and try again.",
    tryLabel: "Go Back to Payment",
  },
  wrong_upi: {
    icon: "📲",
    colour: "#e53935",
    title: "Invalid UPI ID",
    message: "The UPI ID or VPA you entered could not be found.",
    tip: "Double-check the UPI ID and make sure it is active (e.g. yourname@upi).",
    tryLabel: "Try Again",
  },
  card_auth_failed: {
    icon: "💳",
    colour: "#e53935",
    title: "Card Authentication Failed",
    message: "We could not verify your card details. OTP may have expired or was entered incorrectly.",
    tip: "Re-enter your card details carefully and make sure to approve the OTP within 5 minutes.",
    tryLabel: "Try Again",
  },
  insufficient_balance: {
    icon: "💰",
    colour: "#e53935",
    title: "Insufficient Balance",
    message: "Your account does not have enough balance to complete this transaction.",
    tip: "Add funds to your account or choose a different payment method.",
    tryLabel: "Try Another Method",
  },
  bank_declined: {
    icon: "🏦",
    colour: "#e53935",
    title: "Transaction Declined by Bank",
    message: "Your bank has declined this transaction.",
    tip: "Contact your bank for details or use a different card / payment method.",
    tryLabel: "Try Another Method",
  },
  network_error: {
    icon: "📡",
    colour: "#e53935",
    title: "Network Error",
    message: "The payment could not be completed due to a connection issue.",
    tip: "Check your internet connection and try again. No amount has been deducted.",
    tryLabel: "Try Again",
  },
  timeout: {
    icon: "⏱",
    colour: "#e53935",
    title: "Payment Timed Out",
    message: "Your payment session expired before the transaction could be processed.",
    tip: "Please start the payment again. Sessions expire after 10 minutes for security.",
    tryLabel: "Try Again",
  },
};

// Picks a realistic failure reason for demo purposes
function pickFailureReason(paymentMethod) {
  const pool = {
    upi:        ["wrong_upi", "insufficient_balance", "network_error", "timeout"],
    card:       ["card_auth_failed", "insufficient_balance", "bank_declined", "network_error"],
    netbanking: ["bank_declined", "network_error", "timeout"],
    wallet:     ["insufficient_balance", "network_error", "timeout"],
  };
  const options = pool[paymentMethod] || ["network_error"];
  return options[Math.floor(Math.random() * options.length)];
}

// Base URL for backend API calls
const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

const STEPS = ["order-summary", "login", "checkout", "redirecting", "failed"];

/** Which of the failure screens above fits an error from the checkout. */
function failureKeyFor(err) {
  if (err?.code === "DECLINED") return "bank_declined";
  if (err?.code === "CANCELLED") return "cancelled";
  return "network_error";
}

/**
 * One checkout for one plan (`plan` + `source`, from a pricing card) or, #244,
 * for the whole website cart (`cartLines`, from the cart page). Either way the
 * page sends only plans; the server prices the order.
 *
 * #221: `option` is the answer to the product's question ("Prior User"), when
 * it asks one — `{ id, name, label, surcharge }`. `plan.price` then already
 * includes the surcharge (for display); the page sends only `option.id`.
 */
const ProCheckoutModal = ({ plan, option = null, onClose, source = 'unknown', cartLines = null }) => {
  const isCart = Array.isArray(cartLines) && cartLines.length > 0;
  const [step, setStep] = useState("order-summary");
  // #244: "Add to Cart" from a plan's summary — what happened, to say so.
  const [cartNote, setCartNote] = useState("");
  const [failureReason, setFailureReason] = useState(null);
  // E24-S02: the order the server created for this attempt.
  const [order, setOrderState] = useState(null);
  const orderRef = useRef(null);
  const setOrder = (o) => { orderRef.current = o?.orderId ?? null; setOrderState(o); };
  const [loggedInUser, setLoggedInUser] = useState(null);
  // Inline auth state
  const [authMode, setAuthMode] = useState("login"); // "login" | "signup"
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authTerms, setAuthTerms] = useState(false); // #35
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [form, setForm] = useState({
    fullName:     "",
    mobile:       "",
    email:        "",
    businessName: "",
    state:        "",
  });
  const [errors, setErrors] = useState({});
  const [isProcessing, setIsProcessing] = useState(false);
  // #256: a coupon code. `quote` is the SERVER's price with the code applied —
  // the page never works a discount out itself — and it is what Pay charges.
  const [couponInput, setCouponInput] = useState("");
  const [quote, setQuote] = useState(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const saveTimerRef = useRef(null);
  const modalRef = useRef(null);

  const orderId = useRef(
    `LT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`
  ).current;

  const paymentDate = useRef(
    new Date().toLocaleDateString("en-IN", {
      day: "numeric", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    })
  ).current;

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Track auth state on mount
  useEffect(() => {
    const auth = getFirebaseAuth();
    const cu = auth.currentUser;
    setLoggedInUser(cu || null);
  }, []);

  // Fill form from Firestore/localStorage for a given user
  const fillFormFromUser = useCallback(async (currentUser) => {
    // Start with localStorage cache
    const cached = getUserProfile();
    const base = {
      fullName:     cached?.fullName     || "",
      mobile:       cached?.mobile       || "",
      email:        cached?.email        || currentUser.email || "",
      businessName: cached?.businessName || "",
      state:        cached?.state        || "",
    };
    setForm(base);

    // Overlay with Firestore data
    try {
      const db = getFirebaseDb();
      const snap = await getDoc(doc(db, "users", currentUser.uid));
      if (snap.exists()) {
        const d = snap.data();
        setForm({
          fullName:     d.fullName     || d.name  || base.fullName,
          email:        d.email        || currentUser.email || base.email,
          mobile:       d.mobile       || d.phone || base.mobile,
          businessName: d.businessName || base.businessName,
          state:        d.state        || base.state,
        });
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (modalRef.current) modalRef.current.scrollTop = 0;
  }, [step]);

  // #212: the plan's price is exclusive of GST, which is added here. This is
  // only what is SHOWN before the order exists; the amount charged is the
  // server's (`order.amount`), worked out from the same price and rate.
  // #244: the lines shown — the cart's, or this one plan. Each line's GST is
  // the same sum the server does; the order total is their sum.
  // #221: a line names the answer to its question, so the customer sees what they chose.
  // #244: a cart line of several units is the unit's figures × its quantity —
  // the server's sum, unit by unit.
  const r2 = (n) => Math.round(n * 100) / 100;
  const cartLine = (l) => {
    const u = withGst(l.price);
    const q = l.quantity ?? 1;
    return {
      key: l.productKey,
      name: `${l.label} — ${l.planName}${l.optionName ? ` (${l.optionName})` : ""}${q > 1 ? ` × ${q}` : ""}`,
      quantity: q, gstPercent: u.gstPercent, price: r2(u.price * q), gst: r2(u.gst * q), total: r2(u.total * q),
    };
  };
  const lines = isCart
    ? cartLines.map(cartLine)
    : [{ key: source, name: `${plan.name} Plan${option ? ` (${option.name})` : ""}`, price: plan.price, ...withGst(plan.price) }];
  const sum = (k) => Math.round(lines.reduce((s, l) => s + l[k], 0) * 100) / 100;
  const gst = sum("gst");
  const total = sum("total");
  const { gstPercent } = lines[0];

  // #256: what is being bought, as the server prices it — the plans, never a price.
  const wanted = isCart ? cartLines : { productKey: source, planId: plan.id, optionId: option?.id };

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    setCouponMsg("");
    try {
      setQuote(await quoteOrder(wanted, code));
    } catch (err) {
      setQuote(null);
      setCouponMsg(err?.message || "This code could not be applied.");
    } finally {
      setCouponBusy(false);
    }
  };

  const removeCoupon = () => {
    setQuote(null);
    setCouponInput("");
    setCouponMsg("");
  };

  const handleAddToCart = async () => {
    const catalog = await loadPricing();
    const result = addToCart({
      productKey: source, planId: plan.id, planName: plan.name,
      label: catalog?.[source]?.label || getServiceDisplayName(source),
      // #221: the cart keeps the answer and the PLAN's own price; the surcharge is
      // worked out again there, and by the server.
      price: plan.basePrice ?? plan.price,
      ...(option ? { optionId: option.id, optionName: option.name, optionSurcharge: option.surcharge } : {}),
    });
    setCartNote({
      added: "Added to your cart.",
      swapped: `Your cart now has the ${plan.name} plan${option ? ` (${option.name})` : ""} for this service.`,
      already: "This plan is already in your cart. You can change how many there.",
      full: "Your cart is full. Pay for it first, or remove a service.",
    }[result]);
  };

  /** Off to the result page. A cart that has been paid for is emptied. */
  const goToResult = (orderId) => {
    if (isCart) clearCart();
    window.location.assign(resultUrl(orderId));
  };

  const stepIndex = STEPS.indexOf(step);
  const showProgress = step === "order-summary" || step === "checkout";

  // Debounced auto-save: whenever the user edits the form, persist to Firestore + localStorage
  const updateField = (key, value) => {
    setForm((f) => {
      const updated = { ...f, [key]: value };
      // Debounce save to avoid hammering Firestore on every keystroke
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveUserProfile(updated);
        const auth = getFirebaseAuth();
        const cu = auth.currentUser;
        if (cu) {
          const db = getFirebaseDb();
          setDoc(doc(db, 'users', cu.uid), {
            fullName:     updated.fullName,
            businessName: updated.businessName,
            state:        updated.state,
            mobile:       updated.mobile,
            updatedAt:    new Date().toISOString(),
          }, { merge: true }).catch(() => {});
        }
      }, 1000);
      return updated;
    });
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const validate = () => {
    const e = {};
    if (!form.fullName.trim()) e.fullName = "Full name is required";
    if (!/^\d{10}$/.test(form.mobile.trim())) e.mobile = "Enter a valid 10-digit mobile number";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = "Enter a valid email address";
    if (!form.state) e.state = "Please select your state";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // After a successful auth inside the modal, fill form and advance
  // #35: `termsAccepted` — a new account ticked the box, or chose Google with the
  // agreement line beside the button.
  const afterAuth = useCallback(async (currentUser, provider = "email", termsAccepted = false) => {
    // Create/sync the Firestore user doc via the backend chokepoint (ISO
    // createdAt, normalized fields, role). Runs for every auth path through the
    // modal — login and signup, email and Google — replacing direct setDoc writes.
    await registerUser(currentUser, {
      provider,
      fullName: currentUser.displayName || "",
      termsAccepted,
    });
    setLoggedInUser(currentUser);
    await fillFormFromUser(currentUser);
    setStep("checkout");
  }, [fillFormFromUser]);

  // Inline email/password login
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (!authEmail.trim() || !authPassword) {
      setAuthError("Please enter your email and password.");
      return;
    }
    if (authMode === "signup" && !authName.trim()) {
      setAuthError("Please enter your name.");
      return;
    }
    if (authMode === "signup" && !isStrongPassword(authPassword)) {
      setAuthError(PASSWORD_RULES_MESSAGE);
      return;
    }
    if (authMode === "signup" && !authTerms) {
      setAuthError("Please agree to the Terms & Conditions and Privacy Policy to continue.");
      return;
    }
    setAuthLoading(true);
    const auth = getFirebaseAuth();
    try {
      let userCredential;
      if (authMode === "login") {
        userCredential = await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword);
      } else {
        userCredential = await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword);
        // Set displayName so the backend register picks up the entered name.
        if (authName.trim()) {
          await updateProfile(userCredential.user, { displayName: authName.trim() });
        }
      }
      await afterAuth(userCredential.user, "email", authMode === "signup");
    } catch (err) {
      const map = {
        "auth/user-not-found":      "No account found with this email.",
        "auth/wrong-password":      "Incorrect password.",
        "auth/invalid-credential": "Incorrect email or password.",
        "auth/email-already-in-use": "An account with this email already exists.",
        "auth/weak-password":       PASSWORD_RULES_MESSAGE,
        // From a Firebase password policy, if one is switched on (#35).
        "auth/password-does-not-meet-requirements": PASSWORD_RULES_MESSAGE,
        "auth/invalid-email":       "Invalid email address.",
        "auth/too-many-requests":   "Too many attempts. Please try again later.",
      };
      setAuthError(map[err.code] || "Something went wrong. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  };

  // Google sign-in inside modal
  const handleGoogleAuth = async () => {
    setAuthError("");
    setAuthLoading(true);
    const auth = getFirebaseAuth();
    try {
      // #213: redirect on a phone, pop-up on a desktop — see utils/googleSignIn.js.
      // After a redirect the page reloads signed in with this popup closed;
      // Buy Now then goes straight to checkout.
      const result = await startGoogleSignIn(auth);
      if (result === "redirecting") return;
      if (result === "unsupported") {
        setAuthError(UNSUPPORTED_BROWSER_MESSAGE);
        return;
      }
      await afterAuth(result.user, "google", true);
    } catch (err) {
      console.error("[google-sign-in]", err?.code, err);
      // null = the user closed the Google window themselves — say nothing.
      const message = googleSignInMessage(err?.code);
      if (message) setAuthError(message);
    } finally {
      setAuthLoading(false);
    }
  };

  // "Proceed to Checkout" — requires login
  const handleProceedToCheckout = async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setStep("login");
      return;
    }
    setLoggedInUser(currentUser);
    await fillFormFromUser(currentUser);
    setStep("checkout");
  };

  // Back button behaviour depends on current step
  const handleBack = () => {
    if (step === "checkout") setStep(loggedInUser ? "order-summary" : "login");
    if (step === "login") setStep("order-summary");
  };

  const showBackButton = step === "checkout" || step === "login";

  const handlePay = async () => {
    if (!validate()) return;

    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    // Should never reach here without a user (Proceed to Checkout already guards this),
    // but keep as a safety net.
    if (!currentUser) {
      // (This called setShowLoginPrompt, which was never defined — reaching it
      // would have thrown. Send them to sign in instead.)
      setStep("login");
      return;
    }

    setIsProcessing(true);

    // Do a final save before redirecting (in case debounce hadn't fired yet)
    saveUserProfile(form);
    const db = getFirebaseDb();
    setDoc(doc(db, 'users', currentUser.uid), {
      fullName:     form.fullName,
      businessName: form.businessName,
      state:        form.state,
      mobile:       form.mobile,
      updatedAt:    new Date().toISOString(),
    }, { merge: true }).catch(() => {});

    // E24-S02: the page names the product and the plan — never an amount. The
    // server prices the order and says which gateway to open.
    try {
      const customer = { name: form.fullName, phone: form.mobile, businessName: form.businessName, state: form.state };
      // #256: only the code is sent; the server checks it and prices the order again.
      const couponCode = quote?.coupon?.code;
      const created = isCart
        ? await startCartOrder(cartLines, customer, couponCode)
        : await startOrder(source, plan.id, customer, couponCode, option?.id);
      setOrder(created);

      if (created.checkout?.gateway === 'simulated') {
        // Test environments: a panel stands in for the gateway's own screen.
        setIsProcessing(false);
        setStep('simulate');
        return;
      }

      setStep('redirecting');
      const result = await payWithRazorpay(created, { name: form.fullName, email: form.email, phone: form.mobile });
      await confirmPayment(created.orderId, result);
      goToResult(created.orderId);
    } catch (err) {
      console.error('Payment error:', err);
      setIsProcessing(false);
      // #256: the code stopped working between Apply and Pay (used up, expired,
      // switched off). Nothing was charged: say why, drop the code, and let the
      // customer pay without it — a bad code never blocks paying.
      if (isCouponError(err) && !orderRef.current) {
        setQuote(null);
        setCouponMsg(`${err.message} You can pay without the code.`);
        return;
      }
      // Tell the server the attempt ended, so the order does not sit "in progress".
      if (orderRef.current) reportFailure(orderRef.current, err?.message);
      setFailureReason(failureKeyFor(err));
      setStep('failed');
    }
  };

  // The simulated gateway's panel: what "the customer did" at the payment screen.
  const handleSimulate = async (outcome) => {
    if (!order) return;
    setIsProcessing(true);
    try {
      if (outcome === 'success') {
        const result = await simulatePayment(order.orderId, 'success');
        await confirmPayment(order.orderId, result);
        goToResult(order.orderId);
        return;
      }
      if (outcome === 'close_tab') {
        // Paid, but the browser never comes back: only the gateway's own message
        // (the webhook) tells the server. The result page shows what it learned.
        await simulatePayment(order.orderId, 'success_webhook');
        goToResult(order.orderId);
        return;
      }
      const declined = await simulatePayment(order.orderId, 'failure');
      await reportFailure(order.orderId, declined?.error?.reason);
      setIsProcessing(false);
      setFailureReason('bank_declined');
      setStep('failed');
    } catch (err) {
      console.error('Simulated payment error:', err);
      setIsProcessing(false);
      setFailureReason(failureKeyFor(err));
      setStep('failed');
    }
  };

  const handleTryAgain = () => {
    setFailureReason(null);
    setIsProcessing(false);
    setStep("checkout");
  };

  const progressSteps = [
    { label: "Order", key: "order-summary" },
    { label: "Details", key: "checkout" },
  ];

  const failure = failureReason ? FAILURE_REASONS[failureReason] : null;

  return (
    <div className="pco-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pco-modal" ref={modalRef}>

        {/* Sticky header */}
        <div className="pco-modal-head">
          {showBackButton ? (
            <button className="pco-back-btn" onClick={handleBack}>← Back</button>
          ) : (
            <div />
          )}
          <button className="pco-close-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Progress indicator */}
        {showProgress && (
          <div className="pco-progress">
            {progressSteps.map((ps, i) => {
              const isDone = stepIndex > i;
              const isActive = stepIndex === i;
              return (
                <React.Fragment key={ps.key}>
                  <div className={`pco-progress-item ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}>
                    <div className="pco-progress-circle">{isDone ? "✓" : i + 1}</div>
                    <span className="pco-progress-label">{ps.label}</span>
                  </div>
                  {i < progressSteps.length - 1 && (
                    <div className={`pco-progress-line ${isDone ? "done" : ""}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* ── STEP 1: ORDER SUMMARY ── */}
        {step === "order-summary" && (
          <div className="pco-step">
            <div className="pco-plan-header-row">
              <div className="pco-plan-avatar">👤</div>
              <h2 className="pco-section-title">{isCart ? `Your Cart (${lines.reduce((n, l) => n + l.quantity, 0)})` : "Your Selected Plan"}</h2>
            </div>

            {!isCart && (<>
            <div className="pco-selected-plan-box">
              <div className="pco-plan-gift-icon">🎁</div>
              <div>
                <div className="pco-plan-name-tag">{plan.name} Plan</div>
                {/* #221: the answer chosen above the plans, and what it added. */}
                {option && (
                  <div className="pco-plan-option-tag">
                    {option.label}: <strong>{option.name}</strong>
                    {option.surcharge > 0 && <> · includes {inr(option.surcharge)}</>}
                  </div>
                )}
                <div className="pco-plan-price-tag">₹{plan.price.toLocaleString("en-IN")}</div>
              </div>
            </div>

            <div className="pco-includes">
              <div className="pco-includes-label">Includes:</div>
              {(plan.services ?? []).map((s) => (
                <div key={s} className="pco-include-row">
                  <span className="pco-green-check">✓</span>
                  <span>{s}</span>
                </div>
              ))}
            </div>
            </>)}

            <div className="pco-summary-box">
              {lines.map((l) => (
                <div key={l.key} className="pco-summary-row">
                  <span>{l.name}</span>
                  <span>{inr(l.price)}</span>
                </div>
              ))}
              <div className="pco-summary-row">
                <span>GST ({gstPercent}%)</span>
                <span>{inr(gst)}</span>
              </div>
              <div className="pco-summary-divider" />
              <div className="pco-summary-total-row">
                <span>Total</span>
                <span className="pco-total-amount">{inr(total)}</span>
              </div>
            </div>

            <button className="pco-btn-primary" onClick={handleProceedToCheckout}>
              {isCart ? "Checkout — pay for all" : "Proceed to Checkout"}
            </button>
            {/* #244: or keep shopping and pay for several services at once. */}
            {!isCart && (
              <button type="button" className="pco-btn-outline pco-btn-mt" onClick={handleAddToCart}>
                Add to Cart
              </button>
            )}
            {cartNote && (
              <p role="status" className="pco-cart-note">
                {cartNote} <a href="/cart">View cart</a>
              </p>
            )}
          </div>
        )}

        {/* ── STEP 2: INLINE LOGIN / SIGNUP ── */}
        {step === "login" && (
          <div className="pco-step">
            <div style={{ textAlign: "center", marginBottom: "24px" }}>
              <div style={{ fontSize: "36px", marginBottom: "8px" }}>🔐</div>
              <h2 className="pco-step-heading" style={{ marginBottom: "4px" }}>
                {authMode === "login" ? "Sign in to continue" : "Create your account"}
              </h2>
              <p style={{ color: "#666", fontSize: "14px", margin: 0 }}>
                Your payment will be linked to your account
              </p>
            </div>

            {/* Google button */}
            <button
              type="button"
              disabled={authLoading}
              onClick={handleGoogleAuth}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
                width: "100%", padding: "11px 16px", border: "1.5px solid #dadce0", borderRadius: "8px",
                background: "#fff", cursor: authLoading ? "not-allowed" : "pointer",
                fontSize: "15px", fontWeight: "500", color: "#3c4043", marginBottom: "20px",
                opacity: authLoading ? 0.6 : 1,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"/><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"/></svg>
              Continue with Google
            </button>
            <div style={{ marginTop: "-12px", marginBottom: "16px" }}><GoogleTermsNote /></div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
              <div style={{ flex: 1, height: "1px", background: "#e5e7eb" }} />
              <span style={{ color: "#9ca3af", fontSize: "13px" }}>or</span>
              <div style={{ flex: 1, height: "1px", background: "#e5e7eb" }} />
            </div>

            <form onSubmit={handleAuthSubmit} noValidate>
              {authMode === "signup" && (
                <div className="pco-field">
                  <label className="pco-field-label">Full Name</label>
                  <input
                    className="pco-input"
                    type="text"
                    placeholder="Enter your name"
                    value={authName}
                    onChange={(e) => { setAuthName(e.target.value); setAuthError(""); }}
                    autoComplete="name"
                  />
                </div>
              )}
              <div className="pco-field">
                <label className="pco-field-label">Email</label>
                <input
                  className="pco-input"
                  type="email"
                  placeholder="Enter your email"
                  value={authEmail}
                  onChange={(e) => { setAuthEmail(e.target.value); setAuthError(""); }}
                  autoComplete="email"
                />
              </div>
              <div className="pco-field">
                <label className="pco-field-label">Password</label>
                <input
                  className="pco-input"
                  type="password"
                  placeholder={authMode === "signup" ? "Create a password" : "Enter your password"}
                  value={authPassword}
                  onChange={(e) => { setAuthPassword(e.target.value); setAuthError(""); }}
                  autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                  aria-describedby={authMode === "signup" ? "pco-password-rules" : undefined}
                />
                {authMode === "signup" && <PasswordChecklist password={authPassword} id="pco-password-rules" />}
              </div>
              {authMode === "signup" && (
                <TermsAgreement id="pco-terms" checked={authTerms} onChange={(v) => { setAuthTerms(v); setAuthError(""); }} />
              )}

              {authError && (
                <div style={{ color: "#e53935", fontSize: "13px", marginBottom: "12px", padding: "8px 12px", background: "#fff5f5", borderRadius: "6px", border: "1px solid #ffcdd2" }}>
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="pco-btn-primary"
                disabled={authLoading}
                style={{ width: "100%", marginBottom: "12px" }}
              >
                {authLoading ? "Please wait…" : authMode === "login" ? "Sign In" : "Create Account"}
              </button>
            </form>

            <p style={{ textAlign: "center", fontSize: "14px", color: "#666", margin: 0 }}>
              {authMode === "login" ? (
                <>Don't have an account?{" "}
                  <button type="button" onClick={() => { setAuthMode("signup"); setAuthError(""); }} style={{ background: "none", border: "none", color: "#1a73e8", cursor: "pointer", fontWeight: "600", padding: 0 }}>
                    Sign up
                  </button>
                </>
              ) : (
                <>Already have an account?{" "}
                  <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); }} style={{ background: "none", border: "none", color: "#1a73e8", cursor: "pointer", fontWeight: "600", padding: 0 }}>
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        )}

        {/* ── STEP 3: CHECKOUT ── */}
        {step === "checkout" && (
          <div className="pco-step">
            <h2 className="pco-step-heading">Checkout</h2>

            {loggedInUser && (
              <div className="pco-autofill-banner">
                <span className="pco-autofill-icon">✓</span>
                Details pre-filled from your account. Any changes are saved automatically.
              </div>
            )}

            <div className="pco-form-group">
              <h3 className="pco-form-group-title">Personal Details</h3>

              <div className="pco-field">
                <label className="pco-field-label">Full Name</label>
                <input
                  className={`pco-input${errors.fullName ? " pco-input-error" : ""}`}
                  type="text"
                  placeholder="Enter your full name"
                  value={form.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                />
                {errors.fullName && <span className="pco-error-msg">{errors.fullName}</span>}
              </div>

              <div className="pco-field">
                <label className="pco-field-label">Mobile Number</label>
                <input
                  className={`pco-input${errors.mobile ? " pco-input-error" : ""}`}
                  type="tel"
                  placeholder="Enter mobile number"
                  value={form.mobile}
                  maxLength={10}
                  onChange={(e) => updateField("mobile", e.target.value.replace(/\D/g, ""))}
                />
                {errors.mobile && <span className="pco-error-msg">{errors.mobile}</span>}
              </div>

              <div className="pco-field">
                <label className="pco-field-label">Email Address</label>
                <input
                  className={`pco-input${errors.email ? " pco-input-error" : ""}`}
                  type="email"
                  placeholder="Enter email address"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                />
                {errors.email && <span className="pco-error-msg">{errors.email}</span>}
              </div>
            </div>

            <div className="pco-form-group">
              <h3 className="pco-form-group-title">Business Details</h3>

              <div className="pco-field">
                <label className="pco-field-label">
                  Business Name <span className="pco-field-optional">(Optional)</span>
                </label>
                <input
                  className="pco-input"
                  type="text"
                  placeholder="Enter business name"
                  value={form.businessName}
                  onChange={(e) => updateField("businessName", e.target.value)}
                />
              </div>

              <div className="pco-field">
                <label className="pco-field-label">State</label>
                <select
                  className={`pco-select${errors.state ? " pco-input-error" : ""}`}
                  value={form.state}
                  onChange={(e) => updateField("state", e.target.value)}
                >
                  <option value="">Select State</option>
                  {STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {errors.state && <span className="pco-error-msg">{errors.state}</span>}
              </div>
            </div>

            {/* #256: a coupon code, checked and priced by the server. */}
            <div className="pco-coupon">
              {quote?.coupon ? (
                <>
                  <p className="pco-field-label">Coupon code</p>
                  <div className="pco-coupon-applied" role="status">
                    <span><strong>{quote.coupon.code}</strong> applied · {quote.coupon.label}</span>
                    <button type="button" className="pco-coupon-btn pco-coupon-remove" onClick={removeCoupon}
                      aria-label={`Remove coupon ${quote.coupon.code}`}>
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <label htmlFor="pco-coupon-input" className="pco-field-label">Have a coupon code?</label>
                  <div className="pco-coupon-row">
                    <input
                      id="pco-coupon-input"
                      className="pco-input pco-coupon-input"
                      type="text"
                      placeholder="Enter code"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={30}
                      value={couponInput}
                      onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponMsg(""); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                    />
                    <button type="button" className="pco-coupon-btn" onClick={applyCoupon} disabled={couponBusy || !couponInput.trim()}>
                      {couponBusy ? "Checking…" : "Apply"}
                    </button>
                  </div>
                </>
              )}
              {couponMsg && <p className="pco-coupon-error" role="alert">{couponMsg}</p>}
            </div>

            <div className="pco-summary-box" aria-label="Amount to pay">
              {quote ? (<>
                {quote.lines.map((l) => (
                  <div key={l.productKey} className="pco-summary-row">
                    <span>{l.label} — {l.planName}{l.quantity > 1 ? ` × ${l.quantity}` : ""}</span>
                    <span>{inr(l.listPrice)}</span>
                  </div>
                ))}
                <div className="pco-summary-row pco-summary-discount">
                  <span>Discount ({quote.coupon.code})</span>
                  <span>−{inr(quote.discount)}</span>
                </div>
                <div className="pco-summary-row">
                  <span>GST ({quote.gstPercent}%)</span>
                  <span>{inr(quote.gst)}</span>
                </div>
                <div className="pco-summary-divider" />
                <div className="pco-summary-total-row">
                  <span>Total Amount</span>
                  <span className="pco-total-amount">{inr(quote.amount)}</span>
                </div>
                <p className="pco-summary-saved">Was {inr(total)} with GST — you save {inr(Math.round((total - quote.amount) * 100) / 100)}</p>
              </>) : (<>
                {lines.map((l) => (
                  <div key={l.key} className="pco-summary-row">
                    <span>{l.name}</span>
                    <span>{inr(l.price)}</span>
                  </div>
                ))}
                <div className="pco-summary-row">
                  <span>GST ({gstPercent}%)</span>
                  <span>{inr(gst)}</span>
                </div>
                <div className="pco-summary-divider" />
                <div className="pco-summary-total-row">
                  <span>Total Amount</span>
                  <span className="pco-total-amount">{inr(total)}</span>
                </div>
              </>)}
            </div>

            <button
              className="pco-btn-primary"
              disabled={isProcessing}
              onClick={handlePay}
            >
              {isProcessing ? 'Processing…' : '🔒 Proceed to Payment'}
            </button>

            <div className="pco-secured-row">
              <span className="pco-secured-text">Secured by</span>
              <div className="pco-payment-badges">
                <span className="pco-badge pco-badge-razorpay">PayU</span>
                <span className="pco-badge pco-badge-upi">UPI</span>
                <span className="pco-badge pco-badge-visa">VISA</span>
                <span className="pco-badge pco-badge-mc">MC</span>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 3: REDIRECTING TO PAYU ── */}
        {step === "redirecting" && (
          <div className="pco-step" style={{ textAlign: 'center', padding: '48px 24px' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
            <h2 className="pco-step-heading">Opening secure payment…</h2>
            <p style={{ color: '#666', marginTop: 8 }}>
              Complete your payment in the secure window. Do not close this page.
            </p>
          </div>
        )}

        {/* ── TEST PAYMENT (simulated gateway — test environments only) ── */}
        {step === "simulate" && order && (
          <div className="pco-step" style={{ padding: '32px 24px' }}>
            <div role="note" style={{ background: '#fff7e6', border: '1px solid #ffd591', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 16 }}>
              <strong>Test payment.</strong> This is a test site: no money moves. Choose what the payment should do.
            </div>
            <h2 className="pco-step-heading">Pay {inr(order.amount)}</h2>
            <p style={{ color: '#666', margin: '6px 0 18px' }}>
              {order.label} — {order.planName} · Order {order.orderId}
            </p>
            <button className="pco-btn-primary" disabled={isProcessing} onClick={() => handleSimulate('success')}>
              Pay successfully
            </button>
            <button className="pco-btn-outline pco-btn-mt" disabled={isProcessing} onClick={() => handleSimulate('failure')}>
              Payment is declined
            </button>
            <button className="pco-btn-outline pco-btn-mt" disabled={isProcessing} onClick={() => handleSimulate('close_tab')}>
              Pay, then close the window before returning
            </button>
          </div>
        )}

        {/* ── STEP 4: PAYMENT SUCCESS ── */}
        {step === "success" && (
          <div className="pco-step pco-success-step">
            <div className="pco-success-circle">
              <span className="pco-success-tick">✓</span>
            </div>
            <h2 className="pco-success-title">Payment Successful!</h2>
            <p className="pco-success-sub">Thank you! Your payment has been received.</p>

            <div className="pco-order-detail-box">
              {[
                { label: "Order ID", value: orderId },
                { label: "Amount Paid", value: inr(order?.amount ?? total) },
                { label: "Date", value: paymentDate },
              ].map(({ label, value }) => (
                <div key={label} className="pco-detail-row">
                  <span className="pco-detail-label">{label}</span>
                  <span className="pco-detail-value">{value}</span>
                </div>
              ))}
            </div>

            <div className="pco-services-box">
              <div className="pco-services-title">Services Purchased</div>
              {(isCart ? [] : plan.services ?? []).map((s) => (
                <div key={s} className="pco-service-row">
                  <span className="pco-green-check">✓</span>
                  <span>{s}</span>
                </div>
              ))}
            </div>

            <div className="pco-next-box">
              <div className="pco-next-title">What Happens Next?</div>
              <ol className="pco-next-list">
                <li>Our team will contact you within 2 working hours.</li>
                <li>Required documents will be collected.</li>
                <li>Your registration process will begin.</li>
                <li>Updates will be shared via WhatsApp &amp; Email.</li>
              </ol>
            </div>

            <button className="pco-btn-outline" onClick={() => setStep("thankyou")}>
              Continue →
            </button>
          </div>
        )}

        {/* ── STEP 5: PAYMENT FAILED ── */}
        {step === "failed" && failure && (
          <div className="pco-step pco-failed-step">
            <div className="pco-failed-circle" style={{ background: failure.colour, boxShadow: `0 8px 24px ${failure.colour}55` }}>
              <span className="pco-failed-icon">{failure.icon}</span>
            </div>

            <h2 className="pco-failed-title">{failure.title}</h2>
            <p className="pco-failed-sub">{failure.message}</p>

            <div className="pco-failed-tip-box">
              <span className="pco-failed-tip-icon">💡</span>
              <p className="pco-failed-tip">{failure.tip}</p>
            </div>

            <button className="pco-btn-primary" onClick={handleTryAgain}>
              {failure.tryLabel}
            </button>
            <button className="pco-btn-outline pco-btn-mt" onClick={onClose}>
              Cancel Order
            </button>
          </div>
        )}

        {/* ── STEP 6: THANK YOU ── */}
        {step === "thankyou" && (
          <div className="pco-step pco-thankyou-step">
            <div className="pco-thankyou-illustration">🎉</div>
            <h2 className="pco-thankyou-title">Thank You!</h2>
            <p className="pco-thankyou-sub">
              We have received your order.<br />
              Our team will connect with you soon.
            </p>

            <div className="pco-contact-cards">
              <div className="pco-contact-card">
                <div className="pco-contact-card-icon pco-icon-whatsapp">📱</div>
                <div className="pco-contact-card-body">
                  <div className="pco-contact-card-label">We will update you on WhatsApp</div>
                  <div className="pco-contact-card-value">+91 82800 93456</div>
                </div>
              </div>

              <div className="pco-contact-card">
                <div className="pco-contact-card-icon pco-icon-email">✉️</div>
                <div className="pco-contact-card-body">
                  <div className="pco-contact-card-label">A confirmation email has been sent to</div>
                  <div className="pco-contact-card-value">{form.email || "your email"}</div>
                </div>
              </div>

              <div className="pco-contact-card">
                <div className="pco-contact-card-icon pco-icon-support">👤</div>
                <div className="pco-contact-card-body">
                  <div className="pco-contact-card-label">Need Help?</div>
                  <div className="pco-contact-card-value">+91 82800 93456</div>
                  <div className="pco-contact-card-value">sales21@legalterminus.com</div>
                </div>
              </div>
            </div>

            <button className="pco-btn-primary" onClick={onClose}>
              Back to Home
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProCheckoutModal;
