import express from "express";
import { getAllReviews, createReview, replyToReview, toggleReviewVisibility } from "../controller/review.controller.js";
import { protect, optionalProtect } from "../../../middleware/auth.middleware.js";

const router = express.Router();

router.get("/all", optionalProtect, getAllReviews);
router.post("/", protect, createReview);
router.put("/:id/reply", protect, replyToReview);
router.patch("/:id/visibility", protect, toggleReviewVisibility);
router.put("/:id/visibility", protect, toggleReviewVisibility);

export default router;
