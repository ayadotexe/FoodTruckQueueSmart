const express = require("express");
const controller = require("../controllers/orderController");

const router = express.Router();

// Get the most recent order belonging to a user
router.get("/:userId", controller.getRecentOrder);

module.exports = router;