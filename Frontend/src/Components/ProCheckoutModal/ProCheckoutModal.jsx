import React, { lazy, Suspense } from "react";

/**
 * #476: the checkout (Buy Now / cart) needs Firebase Auth and Firestore, about
 * 236 KiB. Some 60 pricing sections import this modal, so a static import put
 * Firebase on every service page although the modal opens only on a click.
 * The pricing sections mount the modal only when it opens; the body, and
 * Firebase with it, is fetched at that moment. Same props as before.
 */
const ProCheckoutModalBody = lazy(() => import("./ProCheckoutModalBody"));

export default function ProCheckoutModal(props) {
  return (
    <Suspense fallback={null}>
      <ProCheckoutModalBody {...props} />
    </Suspense>
  );
}
