import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUserId } from "../../currentUser";
import ProfileMenu from "../../components/ProfileMenu";
import "./ViewOrder.css";

function ViewOrder() {
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchRecentOrder() {
      try {
        setLoading(true);
        setError("");

        const userId = encodeURIComponent(getCurrentUserId());

        const response = await fetch(`/api/orders/${userId}`);

        if (response.status === 404) {
          if (!cancelled) setOrder(null);
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to retrieve your recent order.");
        }

        const data = await response.json();

        if (!cancelled) {
          setOrder(data);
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

    fetchRecentOrder();

    return () => {
      cancelled = true;
    };
  }, []);

  const formatPrice = (price) =>
    Number(price).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    });

  const formatDate = (date) => {
    if (!date) return "Unavailable";

    return new Date(date).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  if (loading) {
    return (
      <div className="dashboard customer-view-order-page">
        <header className="customer-order-header">
          <ProfileMenu />
        </header>
        <p>Loading your recent order...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard customer-view-order-page">
        <header className="customer-order-header">
          <ProfileMenu />
          <button
            className="customer-back-button"
            onClick={() => navigate(-1)}
          >
            &#x2190; Back
          </button>
        </header>
        <p className="customer-order-error" role="alert">
          {error}
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="dashboard customer-view-order-page">
        <header className="customer-order-header">
          <ProfileMenu />
          <button
            className="customer-back-button"
            onClick={() => navigate(-1)}
          >
            &#x2190; Back
          </button>
        </header>
        <h1>Your Recent Order</h1>
        <p>You don't have a recent order.</p>
      </div>
    );
  }

  return (
    <div className="dashboard customer-view-order-page">
      <header className="customer-order-header">
        <ProfileMenu />
        <button
          className="customer-back-button"
          onClick={() => navigate(-1)}
        >
          &#x2190; Back
        </button>
      </header>

      <h1>Your Recent Order</h1>

      <section className="customer-order-summary">
        <p>
          <span>Order number:</span> #{order.orderId}
        </p>
        <p>
          <span>Placed:</span> {formatDate(order.createdAt)}
        </p>
        <p>
          <span>Status:</span>{" "}
          {order.status || "Unavailable"}
        </p>

        {order.position != null && (
          <p>
            <span>Queue position:</span> {order.position}
          </p>
        )}
      </section>

      <section
        className="customer-order-items"
        aria-label="Items in your recent order"
      >
        {order.items?.map((item) => (
          <article
            className="customer-order-item"
            key={item.orderItemId}
          >
            {item.imageUrl ? (
              <img
                className="customer-order-image"
                src={item.imageUrl}
                alt={item.name}
              />
            ) : (
              <div className="customer-order-image-placeholder">
                No image
              </div>
            )}

            <div className="customer-order-item-details">
              <h2>{item.name}</h2>

              <p>
                <span>Quantity:</span> {item.quantity}
              </p>

              <p>
                <span>Price:</span> {formatPrice(item.unitPrice)}
              </p>

              <p>
                <span>Subtotal:</span>{" "}
                {formatPrice(
                  Number(item.unitPrice) * Number(item.quantity)
                )}
              </p>
            </div>
          </article>
        ))}
      </section>

      <div className="customer-order-total">
        TOTAL <span>{formatPrice(order.total)}</span>
      </div>
    </div>
  );
}

export default ViewOrder;