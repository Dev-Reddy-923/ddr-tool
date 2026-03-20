import { NextResponse } from "next/server";
import {
  deleteReview,
  getReviewDetail,
} from "@/lib/backend/historyRepo";

export async function GET(req, { params }) {
  try {
    const reviewId = params?.review_id;
    if (!reviewId) {
      return NextResponse.json({ detail: "Missing review_id" }, { status: 400 });
    }

    const review = await getReviewDetail(reviewId);
    if (!review) {
      return NextResponse.json({ detail: "Review not found" }, { status: 404 });
    }
    return NextResponse.json(review);
  } catch (e) {
    return NextResponse.json(
      { detail: `Failed to get review detail: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

export async function DELETE(req, { params }) {
  try {
    const reviewId = params?.review_id;
    if (!reviewId) {
      return NextResponse.json({ detail: "Missing review_id" }, { status: 400 });
    }

    const result = await deleteReview(reviewId);
    if (!result?.deleted) {
      return NextResponse.json({ detail: "Review not found" }, { status: 404 });
    }
    return NextResponse.json({ message: "Review deleted" });
  } catch (e) {
    return NextResponse.json(
      { detail: `Failed to delete review: ${String(e?.message || e)}` },
      { status: 500 }
    );
  }
}

