const express = require("express");
const {
  getReport,
  downloadReport,
} = require("../controllers/reportController");
const router = express.Router();

function requireAdmin(req, res, next) {
  if (req.header("x-user-role") !== "admin") {
    return res.status(403).json({
      error: "Administrator access required",
    });
  }

  next();
}

router.get("/", requireAdmin, getReport);
router.get("/pdf", requireAdmin, downloadReport);

module.exports = router;