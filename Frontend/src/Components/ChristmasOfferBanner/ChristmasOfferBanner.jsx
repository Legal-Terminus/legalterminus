import React from "react";
import "./ChristmasOfferBanner.css";

// Offer ends at the close of 31 Dec 2026, India time. After that the strip hides itself.
const OFFER_ENDS = new Date("2027-01-01T00:00:00+05:30");

const ChristmasOfferBanner = ({ service = "Trademark", price = "₹1,199", targetId = "tm-terms" }) => {
  if (Date.now() >= OFFER_ENDS.getTime()) return null;

  const goToTerms = (e) => {
    const el = document.getElementById(targetId);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="xmas-offer" role="region" aria-label="Christmas offer">
      <p className="xmas-offer__inner">
        <span className="xmas-offer__icon" aria-hidden="true">🎄</span>
        <strong className="xmas-offer__title">Christmas Special!</strong>
        <span className="xmas-offer__text">
          Register Your {service} at Just <strong>{price}</strong> – Offer Valid Till 31st December 2026.
        </span>
        <a href={`#${targetId}`} className="xmas-offer__cta" onClick={goToTerms}>
          T&amp;C Apply!
        </a>
        <span className="xmas-offer__icon xmas-offer__snow" aria-hidden="true">❄️</span>
      </p>
    </div>
  );
};

export default ChristmasOfferBanner;
