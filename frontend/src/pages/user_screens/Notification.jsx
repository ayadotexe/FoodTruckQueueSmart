import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUserId } from "../../currentUser";

function Notifications() {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchNotifications() {
      try {
        const userId = getCurrentUserId();

        if (!userId) {
          throw new Error("Unable to identify your account. Please log in again.");
        }

        const response = await fetch(
          `/api/queue/notifications/${encodeURIComponent(userId)}`
        );

        if (!response.ok) {
          throw new Error("Unable to load your notifications.");
        }

        const data = await response.json();

        if (!cancelled) {
          setNotifications(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Something went wrong.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchNotifications();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="dashboard">
      <button type="button" onClick={() => navigate(-1)}>
        &#8592; Back
      </button>

      <h1>Notifications</h1>

      {loading && <p>Loading notifications...</p>}

      {error && <p role="alert">{error}</p>}

      {!loading && !error && notifications.length === 0 && (
        <p>You don't have any notifications yet.</p>
      )}

      {!loading && !error && notifications.length > 0 && (
        <ul>
          {notifications.map((notification) => (
            <li key={notification.notification_id}>
              {notification.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default Notifications;