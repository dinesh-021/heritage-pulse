"""
HeritagePulse - Temporal Median Crowd-Eraser (AI&DS Team)
Removes moving pedestrians from burst frames of a heritage monument
without hallucinating architecture, using ORB homography alignment
and pixel-wise temporal median filtering.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import cv2
import numpy as np


def align_to_reference(reference: np.ndarray, target: np.ndarray) -> np.ndarray:
    """Align target frame to reference frame using ORB keypoints + homography."""
    ref_gray = cv2.cvtColor(reference, cv2.COLOR_BGR2GRAY)
    tgt_gray = cv2.cvtColor(target, cv2.COLOR_BGR2GRAY)

    orb = cv2.ORB_create(800)
    kp1, des1 = orb.detectAndCompute(ref_gray, None)
    kp2, des2 = orb.detectAndCompute(tgt_gray, None)

    if des1 is None or des2 is None or len(kp1) < 12 or len(kp2) < 12:
        return target

    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    matches = sorted(matcher.match(des1, des2), key=lambda m: m.distance)[:80]
    if len(matches) < 10:
        return target

    src_pts = np.float32([kp2[m.trainIdx].pt for m in matches]).reshape(-1, 1, 2)
    dst_pts = np.float32([kp1[m.queryIdx].pt for m in matches]).reshape(-1, 1, 2)

    matrix, _ = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
    if matrix is None:
        return target

    h, w = reference.shape[:2]
    return cv2.warpPerspective(target, matrix, (w, h))


def remove_moving_crowds(frame_paths: list[Path], output_path: Path) -> Path:
    """Compute pixel-wise temporal median across aligned burst frames."""
    frames = [cv2.imread(str(p)) for p in frame_paths]
    frames = [f for f in frames if f is not None]
    if len(frames) < 3:
        raise ValueError("Provide at least 3 readable image frames for median crowd removal.")

    ref = frames[0]
    aligned = [ref] + [align_to_reference(ref, frame) for frame in frames[1:]]
    stacked = np.stack(aligned, axis=0)
    clean_frame = np.median(stacked, axis=0).astype(np.uint8)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(output_path), clean_frame)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Remove moving visitors via temporal median filter.")
    parser.add_argument("--input-dir", type=Path, required=True, help="Folder containing burst frames")
    parser.add_argument("--output", type=Path, default=Path("clean_monument.jpg"), help="Output image path")
    args = parser.parse_args()

    frames = sorted(
        [p for p in args.input_dir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}]
    )
    out = remove_moving_crowds(frames, args.output)
    print(f"Saved crowd-free heritage image to {out}")


if __name__ == "__main__":
    main()
