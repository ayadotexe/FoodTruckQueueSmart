import { useState, useEffect } from "react";
import "./BestTimeCard.css";

function BestTimeCard() {
  const [data, setData] = useState(null);

  // history changes slowly, so load once instead of polling
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/queue/best-times");
        if (res.ok && !cancelled) setData(await res.json());
      } catch {
        // card is optional, so stay quiet if the request fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return null;

  return (
    <section className="best-time-card" aria-labelledby="best-time-heading">
      <h2 id="best-time-heading">Best time to join</h2>

      {!data.available ? (
        <p className="estimate-note">
          Not enough history yet. Check back once the truck has served more orders.
        </p>
      ) : (
        <>
          <p>{data.message}</p>
          <ul className="best-time-list">
            {data.suggestions.map((s) => (
              <li key={`${s.day}-${s.hour}`}>
                <span>{s.label}</span>
                <span>about {s.medianWaitMinutes} min</span>
              </li>
            ))}
          </ul>
          {data.currentWaitMinutes !== null && (
            <p className="estimate-note">
              Right now is typically about {data.currentWaitMinutes} min.
            </p>
          )}
        </>
      )}
    </section>
  );
}

export default BestTimeCard;