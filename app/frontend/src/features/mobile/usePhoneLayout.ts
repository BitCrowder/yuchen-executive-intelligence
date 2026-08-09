import { useEffect, useState } from "react";
import { PHONE_LAYOUT_QUERY } from "./model";

export function usePhoneLayout() {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(PHONE_LAYOUT_QUERY).matches,
  );

  useEffect(() => {
    const query = window.matchMedia(PHONE_LAYOUT_QUERY);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return matches;
}
