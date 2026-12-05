import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUserId } from "../../currentUser";
import { useCart } from "../../context/CartContext";
import ProfileMenu from "../../components/ProfileMenu";
import "./JoinQueue.css";

const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function JoinQueue() {
  const navigate = useNavigate();
  const { cart, removeFromCart, clearCart } = useCart();

  const [placed, setPlaced] = useState(false);
  const [placedItems, setPlacedItems] = useState([]);
  const [queueInfo, setQueueInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Show live cart before checkout, or the snapshot of what was ordered after
  const displayItems = placed ? placedItems : cart;

  const total = displayItems
    .reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)
    .toFixed(2);

  const handleRemove = (indexToRemove) => {
    removeFromCart(indexToRemove);
    setError("");
  };

  const handlePlaceOrder = async () => {
    if (!getCurrentUserId()) {
      setError("Please log in before joining the queue.");
      return;
    }

    if (cart.length === 0) {
      setError("Add at least one item before placing your order.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/queue/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: getCurrentUserId(),
          items: cart.map((i) => ({
            menuItemId: i.id,
            quantity: i.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not join the queue.");
        return;
      }

      setPlacedItems(cart);
      setQueueInfo(data);
      setPlaced(true);
      clearCart();
    } catch {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch(
        `/api/queue/leave/${encodeURIComponent(getCurrentUserId())}`,
        { method: "DELETE" }
      );

      if (!res.ok && res.status !== 404) {
        const data = await res.json();
        setError(data.error || "Could not leave the queue.");
        return;
      }

      setPlaced(false);
      setQueueInfo(null);
      setPlacedItems([]);
    } catch {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dashboard cart-page">
      <header className="menu-header">
        <ProfileMenu />
        <button className="back-button" onClick={() => navigate(-1)}>
          &#x2190; back
        </button>
      </header>

      <h1>{placed ? "YOU'RE IN THE QUEUE" : "YOUR CART"}</h1>

      {placed && queueInfo && (
        <section className="confirm-card" aria-live="polite">
          <p className="label">You are</p>
          <p className="position">{ordinal(queueInfo.position)}</p>
          <p className="label">in line</p>
          <p className="wait">
            Estimated wait time:{" "}
            <strong>{queueInfo.estimatedWaitMinutes} minutes</strong>
          </p>
        </section>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!placed && displayItems.length === 0 ? (
        <div className="empty-cart">
          <p>Your cart is empty.</p>
          <button className="outline" onClick={() => navigate("/menu")}>
            Go to Menu
          </button>
        </div>
      ) : (
        <div className="cart-list">
          {displayItems.map((item, index) => (
            <div key={item.cartItemId || index} className="cart-item">
              <div className="cart-item-details">
                <span className="item-name">
                  {item.quantity}x {item.name}
                </span>
                {item.selectedAddons && item.selectedAddons.length > 0 && (
                  <span className="cart-addons">
                    +{item.selectedAddons.join(", ")}
                  </span>
                )}
                <span className="item-price">
                  ${(Number(item.price) * item.quantity).toFixed(2)}
                </span>
              </div>

              {!placed && (
                <button
                  type="button"
                  className="remove-cart-btn"
                  onClick={() => handleRemove(index)}
                >
                  Remove
                </button>
              )}
            </div>
          ))}

          <div className="cart-total-section">
            <h2>Total: ${total}</h2>

            {!placed ? (
              <div className="cart-actions">
                <button
                  type="button"
                  className="outline add-more-btn"
                  onClick={() => navigate("/menu")}
                >
                  Add more items
                </button>
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={handlePlaceOrder}
                  disabled={loading}
                >
                  {loading ? "Placing order..." : "Place Order & Join Queue"}
                </button>
              </div>
            ) : (
              <div className="cart-actions">
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={() => navigate("/queue-status")}
                >
                  View Queue Status
                </button>
                <button
                  type="button"
                  className="outline add-more-btn"
                  onClick={handleLeave}
                  disabled={loading}
                >
                  Leave Queue
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default JoinQueue;