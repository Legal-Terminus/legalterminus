import React from "react";
import "./ChristmasOfferBanner.css";

// Seasonal offer strip for the Odisha landing pages.
// Offer ends at the close of 10 Jan 2027, India time. After that the strip hides itself.
const OFFER_ENDS = new Date("2027-01-11T00:00:00+05:30");

const ChristmasOfferBanner = ({ service = "Trademark", price = "₹1,199", targetId = "tm-consult-form" }) => {
  if (Date.now() >= OFFER_ENDS.getTime()) return null;

  // "T&C Apply!" takes the visitor to the page's lead form and puts the cursor in it.
  const goToLeadForm = (e) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const field = el.querySelector("input, select, textarea");
    if (field) setTimeout(() => field.focus({ preventScroll: true }), 500);
  };

  return (
    <div className="xmas-offer" role="region" aria-label="New Year offer">
      <p className="xmas-offer__inner">
        <span className="xmas-offer__icon" aria-hidden="true">🎉</span>
        <strong className="xmas-offer__title">New Year Special Offer!</strong>
        <span className="xmas-offer__text">
          Register Your {service} at Just <strong>{price}</strong> – Offer Valid Till 10th January 2027.
        </span>
        <a href={`#${targetId}`} className="xmas-offer__cta" onClick={goToLeadForm}>
          T&amp;C Apply!
        </a>
        <span className="xmas-offer__icon xmas-offer__snow" aria-hidden="true">✨</span>
      </p>
    </div>
  );
};

export default ChristmasOfferBanner;
