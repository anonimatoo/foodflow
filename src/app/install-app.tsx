"use client";

import { useEffect } from "react";

export function InstallApp() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/foodflow-sw.js", { updateViaCache: "none" }).catch(() => {});
    }
  }, []);
  return null;
}
