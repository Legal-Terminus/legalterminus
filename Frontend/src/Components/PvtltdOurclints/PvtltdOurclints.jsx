import React, { useRef, useEffect, useState } from "react";
import "./PvtltdOurclints.css";

import { clientLogos } from "../../assets/clientLogos.js";

const OurClients = () => {
  const logos = clientLogos;


  const logosDup = [...logos, ...logos];

  const trackRef = useRef(null);
  const rafRef = useRef(null);
  const lastRef = useRef(null);
  const desiredRef = useRef(0);
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef(null);

  // #476: the logos wait until the section is near the screen, then all load
  // at once. Plain loading="lazy" is not enough here: inside the scrolling strip
  // a logo would only start loading as it scrolled into view, showing an empty
  // tile first.
  const [nearScreen, setNearScreen] = useState(false);
  useEffect(() => {
    const section = trackRef.current?.closest(".clients-root");
    if (!section || typeof IntersectionObserver === "undefined") {
      setNearScreen(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearScreen(true);
        io.disconnect();
      }
    }, { rootMargin: "800px 0px" });
    io.observe(section);
    return () => io.disconnect();
  }, []);

  const SPEED = 60;
  const SMOOTHING = 0.12;

  // ------------------------------------
  // Auto-scroll logic remains unchanged
  // ------------------------------------
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const scroller = track.parentElement;

    scroller.style.overflowX = "auto";
    scroller.style.scrollBehavior = "auto";

    const loop = (t) => {
      if (pausedRef.current) {
        lastRef.current = t;
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      if (!lastRef.current) lastRef.current = t;
      const dt = (t - lastRef.current) / 1000;
      lastRef.current = t;

      desiredRef.current += SPEED * dt;

      const half = track.scrollWidth / 2;
      if (desiredRef.current >= half) desiredRef.current -= half;

      const current = scroller.scrollLeft;
      const diff = desiredRef.current - current;
      const step = diff * SMOOTHING;

      scroller.scrollLeft = current + step;

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafRef.current);
      clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseAuto = (ms = 1200) => {
    pausedRef.current = true;
    clearTimeout(resumeTimerRef.current);

    if (ms !== Infinity) {
      resumeTimerRef.current = setTimeout(() => {
        const track = trackRef.current;
        if (track?.parentElement) {
          desiredRef.current = track.parentElement.scrollLeft;
        }
        pausedRef.current = false;
      }, ms);
    }
  };

  const scrollByCard = (dir) => {
    const track = trackRef.current;
    if (!track) return;

    const scroller = track.parentElement;
    const card = track.querySelector(".clients-card");
    const gap = parseInt(getComputedStyle(track).gap || "40", 10);
    const cardWidth = Math.round(card?.getBoundingClientRect().width || 160);
    const amount = cardWidth + gap;

    pauseAuto(900);

    if (dir === "left") desiredRef.current -= amount;
    else desiredRef.current += amount;

    const half = track.scrollWidth / 2;
    if (desiredRef.current >= half) desiredRef.current -= half;
    if (desiredRef.current < 0) desiredRef.current += half;

    scroller.scrollBy({
      left: dir === "left" ? -amount : amount,
      behavior: "smooth",
    });

    setTimeout(() => {
      if (scroller.scrollLeft >= half) scroller.scrollLeft -= half;
      desiredRef.current = scroller.scrollLeft;
    }, 950);
  };

  // --------------------------------------------
  // Updated clean class names applied below
  // --------------------------------------------

  return (
    <section className="clients-root">
      <div className="clients-container">
        <h2 className="clients-title">OUR CLIENTS</h2>

        <div className="clients-carousel">
          <button className="clients-arrow clients-arrow-left"
            onClick={() => scrollByCard("left")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path d="M15 18L9 12L15 6" stroke="#fff" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className="clients-scroller">
            <ul className="clients-track" ref={trackRef}>
              {logosDup.map((src, i) => (
                <li className="clients-card" key={`logo-${i}`}>
                  <figure className="clients-logo">
                    {/* #476: the list twice, for the endless scroll (same files,
                        fetched once). The tile (.clients-logo) has a fixed size,
                        so a logo arriving late moves nothing. */}
                    <img src={src} alt={`client-${i}`} className="clients-img" loading={nearScreen ? "eager" : "lazy"} decoding="async" />
                  </figure>
                </li>
              ))}
            </ul>
          </div>

          <button className="clients-arrow clients-arrow-right"
            onClick={() => scrollByCard("right")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path d="M9 6L15 12L9 18" stroke="#fff" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
};

export default OurClients;
