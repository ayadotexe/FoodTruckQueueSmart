const db = require("../config/db");

// Get the most recent order for a customer
async function getRecentOrder(req, res) {
  const { userId } = req.params;

  // Validate the user ID format
  if (  !userId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return res.status(400).json({
      error: "A valid user ID is required.",
    });
  }

  const [rows] = await db.query(
    `
    SELECT
      latest.order_id,
      latest.created_at,
      qe.status,
      qe.position,
      oi.order_item_id,
      oi.menu_item_id,
      oi.item_name,
      oi.quantity,
      oi.unit_price,
      oi.prep_minutes,
      mi.image_url
    FROM (
      SELECT order_id, user_id, created_at
      FROM CustomerOrder
      WHERE user_id = ?
      ORDER BY created_at DESC, order_id DESC
      LIMIT 1
    ) AS latest
    LEFT JOIN QueueEntry qe
      ON qe.order_id = latest.order_id
    LEFT JOIN OrderItem oi
      ON oi.order_id = latest.order_id
    LEFT JOIN MenuItem mi
      ON mi.menu_item_id = oi.menu_item_id
    ORDER BY oi.order_item_id ASC
    `,
    [userId]
  );

  // No order was found for this customer
  if (rows.length === 0) {
    return res.status(404).json({
      error: "No recent order found.",
    });
  }

  const firstRow = rows[0];

  // Convert the database rows into one order with an items array
  const items = rows
    .filter((row) => row.order_item_id !== null)
    .map((row) => ({
      orderItemId: row.order_item_id,
      menuItemId: row.menu_item_id,
      name: row.item_name,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price),
      imageUrl: row.image_url,
      prepMinutes: row.prep_minutes,
    }));

    // Handle an order that has no items
  if (items.length === 0) {
    return res.status(404).json({
        error: "The order has no items.",
    });
  }

  // Calculate total using the historical unit prices
  const totalCents = items.reduce((sum, item) => {
    return sum + Math.round(item.unitPrice * 100) * item.quantity;
  }, 0);

  res.status(200).json({
    orderId: firstRow.order_id,
    createdAt: firstRow.created_at,
    status: firstRow.status,
    position: firstRow.position,
    total: totalCents / 100,
    items,
  });
}

module.exports = {
  getRecentOrder,
};