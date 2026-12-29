import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import PageLoader from "./PageLoader";
import { isHydrating } from "../../utils/hydration";

const RouteLoaderWrapper = ({ children }) => {
  const location = useLocation();
  // #474: a hydrated page is already on screen — no loader over it.
  const [loading, setLoading] = useState(() => !isHydrating());
  const skipFirst = useRef(isHydrating());

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), 100);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <>
      <PageLoader active={loading} />
      {children}
    </>
  );
};

export default RouteLoaderWrapper;
