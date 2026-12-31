#!/usr/bin/env python3
"""Local portrait pre-processing pipeline for Jardín de mi Flor.

Reads IMG-20261204-WA0355~2.jpg from the repository root (without modifying it)
and outputs:
  - public/assets/florcita-open.png   (512x512 RGBA cutout, decontaminated edges)
  - public/assets/florcita-closed.png (512x512 RGBA with natural closed eyelids)
  - public/assets/florcita-depth.png  (512x512 grayscale smooth Z-relief map)
  - public/assets/face-regions.json   (normalized bounding boxes & importance weights)
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

REPO_ROOT = Path(__file__).resolve().parent.parent
INPUT_IMAGE = REPO_ROOT / "IMG-20261204-WA0355~2.jpg"
OUTPUT_DIR = REPO_ROOT / "public" / "assets"
OUTPUT_SIZE = 512
MODEL_CACHE_PATH = Path("/tmp/face_landmarker.task")
FACE_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)

# MediaPipe 468/478 Face Mesh landmark indices
# Right eye (viewer's left side of image): 33 outer -> 133 inner
RIGHT_EYE_UPPER = [33, 246, 161, 160, 159, 158, 157, 173, 133]
RIGHT_EYE_LOWER = [33, 7, 163, 144, 145, 153, 154, 155, 133]
# Left eye (viewer's right side of image): 362 inner -> 263 outer
LEFT_EYE_UPPER = [362, 398, 384, 385, 386, 387, 388, 466, 263]
LEFT_EYE_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263]

RIGHT_EYEBROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]
LEFT_EYEBROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
NOSE_INDICES = [168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 327, 48, 278, 129, 358]
LIPS_INDICES = [
    61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291,
    375, 321, 405, 314, 17, 84, 181, 91, 146,
]
FACE_OVAL_INDICES = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]
LEFT_CHEEK_CENTER = [425, 280, 330, 347, 348]
RIGHT_CHEEK_CENTER = [205, 50, 101, 118, 119]
FOREHEAD_CENTER = [151, 9, 10, 108, 337]


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(edge1 - edge0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def ensure_landmarker_model() -> Path:
    if MODEL_CACHE_PATH.exists() and MODEL_CACHE_PATH.stat().st_size > 1_000_000:
        return MODEL_CACHE_PATH
    print(f"Downloading MediaPipe FaceLandmarker model to {MODEL_CACHE_PATH}...")
    urllib.request.urlretrieve(FACE_LANDMARKER_URL, str(MODEL_CACHE_PATH))
    return MODEL_CACHE_PATH


def detect_landmarks(rgb: np.ndarray) -> np.ndarray:
    """Return array of shape (N, 3) with pixel x, y and normalized z."""
    import mediapipe as mp

    h, w = rgb.shape[:2]

    # Prefer modern MediaPipe Tasks API (0.10.21+ / 1.x)
    if hasattr(mp, "tasks") and hasattr(mp.tasks, "vision"):
        model_path = ensure_landmarker_model()
        BaseOptions = mp.tasks.BaseOptions
        FaceLandmarker = mp.tasks.vision.FaceLandmarker
        FaceLandmarkerOptions = mp.tasks.vision.FaceLandmarkerOptions
        VisionRunningMode = mp.tasks.vision.RunningMode

        options = FaceLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model_path)),
            running_mode=VisionRunningMode.IMAGE,
            num_faces=1,
            output_face_blendshapes=False,
            output_facial_transformation_matrixes=False,
            min_face_detection_confidence=0.4,
            min_face_presence_confidence=0.4,
        )
        with FaceLandmarker.create_from_options(options) as landmarker:
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
            result = landmarker.detect(mp_image)
            if not result.face_landmarks:
                raise RuntimeError("MediaPipe FaceLandmarker could not detect a face.")
            lms = result.face_landmarks[0]
            return np.array([[lm.x * w, lm.y * h, lm.z] for lm in lms], dtype=np.float32)

    # Legacy fallback (mp.solutions.face_mesh)
    if hasattr(mp, "solutions") and hasattr(mp.solutions, "face_mesh"):
        with mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.4,
        ) as mesh:
            res = mesh.process(rgb)
            if not res.multi_face_landmarks:
                raise RuntimeError("MediaPipe FaceMesh could not detect a face.")
            lms = res.multi_face_landmarks[0].landmark
            return np.array([[lm.x * w, lm.y * h, lm.z] for lm in lms], dtype=np.float32)

    raise RuntimeError("Unsupported MediaPipe version: neither tasks.vision nor solutions.face_mesh found.")


def remove_background(pil_img: Image.Image) -> np.ndarray:
    """Remove background using rembg with alpha matting, trying best portrait models."""
    from rembg import new_session, remove

    model_candidates = ["birefnet-portrait", "birefnet-general", "isnet-general-use"]
    session = None
    chosen = None
    for name in model_candidates:
        try:
            print(f"Loading rembg model: {name}...")
            session = new_session(name)
            chosen = name
            break
        except Exception as exc:
            print(f"  Could not load {name}: {exc}")

    if session is None:
        raise RuntimeError("Failed to initialize any rembg model.")

    print(f"Running background removal with {chosen} + alpha matting...")
    out_img = remove(
        pil_img,
        session=session,
        alpha_matting=True,
        alpha_matting_foreground_threshold=240,
        alpha_matting_background_threshold=15,
        alpha_matting_erode_size=6,
    )
    rgba = np.array(out_img.convert("RGBA"), dtype=np.uint8)
    print("Background removal complete.")
    return rgba


def decontaminate_edges(rgba: np.ndarray) -> np.ndarray:
    """Remove bright-wall / brown-wood color spill on semi-transparent hair edges."""
    rgb = rgba[:, :, :3].astype(np.float32) / 255.0
    alpha = rgba[:, :, 3].astype(np.float32) / 255.0

    # Solid core foreground mask
    opaque = (alpha > 0.90).astype(np.float32)
    fg_est = np.zeros_like(rgb)

    # Multi-scale blur estimate so fine loose curls pull clean dark hair tone
    # from nearest solid foreground pixels
    w_near = gaussian_filter(opaque, sigma=4.0)
    w_far = gaussian_filter(opaque, sigma=14.0)
    for c in range(3):
        c_near = gaussian_filter(rgb[:, :, c] * opaque, sigma=4.0) / np.maximum(w_near, 1e-4)
        c_far = gaussian_filter(rgb[:, :, c] * opaque, sigma=14.0) / np.maximum(w_far, 1e-4)
        blend_w = np.clip(w_near / 0.15, 0.0, 1.0)
        fg_est[:, :, c] = blend_w * c_near + (1.0 - blend_w) * c_far

    # Apply strongest decontamination on semi-transparent edge halo pixels
    edge_mask = np.logical_and(alpha > 0.02, alpha < 0.96).astype(np.float32)
    # Stronger replacement where alpha is lower (more background mixed in)
    strength = edge_mask * np.clip(1.0 - (alpha - 0.18) / 0.78, 0.0, 1.0)
    # Also darken excessively bright rim pixels on outer hairline against #04020a
    luma_rgb = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    luma_fg = 0.299 * fg_est[:, :, 0] + 0.587 * fg_est[:, :, 1] + 0.114 * fg_est[:, :, 2]
    spill = np.clip((luma_rgb - luma_fg) * 2.2, 0.0, 1.0) * edge_mask
    total_w = np.clip(np.maximum(strength * 0.92, spill * 0.95), 0.0, 0.98)[:, :, None]

    clean_rgb = rgb * (1.0 - total_w) + fg_est * total_w

    # Gentle alpha polish on ultra-faint background noise
    clean_alpha = np.where(alpha < 0.025, 0.0, alpha)
    out = np.zeros_like(rgba)
    out[:, :, :3] = np.clip(clean_rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(clean_alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
    return out


def compute_square_crop(w: int, h: int, lms: np.ndarray) -> tuple[int, int, int]:
    """Square crop centered horizontally on the face."""
    face_pts = lms[FACE_OVAL_INDICES, :2]
    face_cx = float(np.mean(face_pts[:, 0]))
    size = min(w, h)
    x0 = int(round(face_cx - size * 0.5))
    x0 = max(0, min(w - size, x0))
    y0 = 0 if h == size else max(0, min(h - size, int(round(np.mean(face_pts[:, 1]) - size * 0.42))))
    return x0, y0, size


def apply_edge_alpha_fades(rgba: np.ndarray) -> np.ndarray:
    """Apply smooth bottom torso fade, lower-right arm fade, and faint top feather."""
    out = rgba.copy()
    h, w = out.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yn = yy / float(h - 1)
    xn = xx / float(w - 1)

    # Bottom 16% torso fade: 1.0 at y=0.82 -> 0.0 at y=0.985
    bottom_fade = 1.0 - smoothstep(0.82, 0.985, yn)

    # Soft lower-right fade for outstretched right arm hitting the edge
    arm_diag = smoothstep(0.75, 0.98, xn) * smoothstep(0.55, 0.85, yn)
    arm_right = smoothstep(0.89, 0.995, xn) * smoothstep(0.48, 0.72, yn)
    arm_fade = 1.0 - np.clip(np.maximum(arm_diag, arm_right), 0.0, 1.0)

    # Faint left edge feather if any hair touches border
    left_fade = smoothstep(0.0, 0.03, xn)

    # Tiny top feather (2.5%) so top hair strands have no hard cut
    top_fade = smoothstep(0.0, 0.025, yn)

    alpha = out[:, :, 3].astype(np.float32) * bottom_fade * arm_fade * left_fade * top_fade
    out[:, :, 3] = np.clip(alpha + 0.5, 0, 255).astype(np.uint8)
    return out


def synthesize_closed_eyes(rgba: np.ndarray, lms_512: np.ndarray) -> np.ndarray:
    """Replace open eyes with naturally closed upper eyelids and soft lashes."""
    out = rgba.copy()
    rgb = out[:, :, :3].astype(np.float32)
    h, w = rgb.shape[:2]

    eye_defs = [
        ("right", RIGHT_EYE_UPPER, RIGHT_EYE_LOWER, True),   # viewer left; outer is idx 0 (33)
        ("left", LEFT_EYE_UPPER, LEFT_EYE_LOWER, False),    # viewer right; outer is idx -1 (263)
    ]

    for side, upper_ids, lower_ids, outer_is_first in eye_defs:
        u_pts = lms_512[upper_ids, :2].copy()
        l_pts = lms_512[lower_ids, :2].copy()

        # Eye dimensions
        eye_w = float(np.linalg.norm(u_pts[-1] - u_pts[0]))
        eye_h = float(np.max(np.linalg.norm(l_pts - u_pts, axis=1)))
        pad_x = max(2.5, eye_w * 0.05)

        # Compute upward normal from lower->upper midpoints (pointing toward eyebrow)
        mid_vec = np.mean(u_pts - l_pts, axis=0)
        norm_len = float(np.linalg.norm(mid_vec)) + 1e-6
        up_dir = mid_vec / norm_len  # points up relative to tilted head

        # Expand polygon gently upward so original upper lash/eyeliner edge is softly covered
        # while avoiding cutting sharply into natural brow hairs or winged eyeliner tips
        u_expanded = u_pts + up_dir * (max(1.8, eye_h * 0.28))
        l_expanded = l_pts - up_dir * (max(1.4, eye_h * 0.20))

        # Horizontal expansion outward along eye axis
        axis = u_pts[-1] - u_pts[0]
        axis /= float(np.linalg.norm(axis)) + 1e-6
        u_expanded[0] -= axis * (pad_x * 0.55)
        u_expanded[-1] += axis * (pad_x * 0.55)
        l_expanded[0] -= axis * (pad_x * 0.55)
        l_expanded[-1] += axis * (pad_x * 0.55)

        poly = np.vstack([u_expanded, l_expanded[::-1]]).astype(np.int32)
        mask = np.zeros((h, w), dtype=np.float32)
        cv2.fillPoly(mask, [poly], 1.0)
        # Wider soft feather mask so lid blends seamlessly into surrounding skin
        mask = cv2.GaussianBlur(mask, (0, 0), sigmaX=max(2.6, eye_w * 0.062))
        mask = np.clip(mask, 0.0, 1.0)

        # Sample clean eyelid skin tone directly from curved bands above & below each eye
        n_samples = len(u_pts)
        top_colors = []
        bot_colors = []
        for i in range(n_samples):
            p_top = u_pts[i] + up_dir * max(4.2, eye_h * 0.78)
            p_bot = l_pts[i] - up_dir * max(3.6, eye_h * 0.68)

            tx, ty = int(np.clip(round(p_top[0]), 2, w - 3)), int(np.clip(round(p_top[1]), 2, h - 3))
            bx, by = int(np.clip(round(p_bot[0]), 2, w - 3)), int(np.clip(round(p_bot[1]), 2, h - 3))

            top_patch = rgb[ty - 2 : ty + 3, tx - 2 : tx + 3].reshape(-1, 3)
            bot_patch = rgb[by - 2 : by + 3, bx - 2 : bx + 3].reshape(-1, 3)
            top_luma = top_patch @ np.array([0.299, 0.587, 0.114])
            bot_luma = bot_patch @ np.array([0.299, 0.587, 0.114])
            top_clean = top_patch[top_luma >= np.percentile(top_luma, 30)]
            bot_clean = bot_patch[bot_luma >= np.percentile(bot_luma, 30)]
            top_colors.append(np.median(top_clean, axis=0))
            bot_colors.append(np.median(bot_clean, axis=0))

        top_colors = gaussian_filter(np.array(top_colors, dtype=np.float32), sigma=(1.6, 0.0))
        bot_colors = gaussian_filter(np.array(bot_colors, dtype=np.float32), sigma=(1.4, 0.0))

        ys, xs = np.where(mask > 0.005)
        origin = u_pts[0]
        pts = np.stack([xs, ys], axis=1).astype(np.float32)
        rel = pts - origin
        eye_len = float(np.linalg.norm(u_pts[-1] - u_pts[0])) + 1e-6
        t_param = np.clip((rel @ axis) / eye_len, 0.0, 1.0)

        s_grid = np.linspace(0.0, 1.0, n_samples)
        u_y = np.interp(t_param, s_grid, (u_expanded - origin) @ up_dir)
        l_y = np.interp(t_param, s_grid, (l_expanded - origin) @ up_dir)
        cur_y = rel @ up_dir
        v_param = np.clip((u_y - cur_y) / np.maximum(u_y - l_y, 1.0), 0.0, 1.0)

        c_top = np.column_stack([np.interp(t_param, s_grid, top_colors[:, c]) for c in range(3)])
        c_bot = np.column_stack([np.interp(t_param, s_grid, bot_colors[:, c]) for c in range(3)])
        lid_rgb = c_top * (1.0 - v_param[:, None]) + c_bot * v_param[:, None]

        # Very gentle natural eyelid shading (no hard bright dome or dark oval rim)
        dome = np.exp(-((v_param - 0.50) ** 2) / 0.12) * np.sin(np.pi * t_param)
        top_shadow = np.exp(-((v_param - 0.10) ** 2) / 0.06) * np.sin(np.pi * t_param)
        lid_shade = 0.96 + 0.03 * dome - 0.055 * top_shadow
        lid_rgb *= lid_shade[:, None]

        # Subtle skin texture matching surrounding tone
        rng = np.random.default_rng(42 if side == "right" else 99)
        grain = rng.normal(0.0, 1.4, size=(len(xs), 1)).astype(np.float32)
        lid_rgb = np.clip(lid_rgb + grain, 0.0, 255.0)

        w_px = mask[ys, xs][:, None]
        rgb[ys, xs] = rgb[ys, xs] * (1.0 - w_px) + lid_rgb * w_px

        # Serene closed-lash curve gracefully meeting both inner & outer corners
        lash_pts = 0.24 * u_pts + 0.76 * l_pts
        t_arc = np.linspace(0.0, 1.0, len(lash_pts))
        bow = np.sin(np.pi * t_arc) ** 1.1
        lash_pts -= up_dir[None, :] * (bow[:, None] * eye_h * 0.16)
        # Extend outer tip smoothly into her natural winged liner flick
        if outer_is_first:
            outer_ext = lash_pts[0] - axis * (eye_w * 0.085) + up_dir * (eye_h * 0.14)
            lash_pts = np.vstack([outer_ext, lash_pts])
            t_arc = np.linspace(0.0, 1.0, len(lash_pts))
        else:
            outer_ext = lash_pts[-1] + axis * (eye_w * 0.085) + up_dir * (eye_h * 0.12)
            lash_pts = np.vstack([lash_pts, outer_ext])
            t_arc = np.linspace(0.0, 1.0, len(lash_pts))

        dense_t = np.linspace(0.0, 1.0, 96)
        dense_x = gaussian_filter(np.interp(dense_t, t_arc, lash_pts[:, 0]), sigma=2.0)
        dense_y = gaussian_filter(np.interp(dense_t, t_arc, lash_pts[:, 1]), sigma=2.0)

        lash_color = np.array([24.0, 18.0, 18.0], dtype=np.float32)
        lash_layer = np.zeros((h, w), dtype=np.float32)

        for i in range(len(dense_t) - 1):
            t_mid = dense_t[i]
            outer_bias = (1.0 - t_mid) if outer_is_first else t_mid
            strength = (np.sin(np.pi * t_mid) ** 0.58) * (0.72 + 0.58 * outer_bias)
            thick = max(1, int(round(eye_w * (0.045 + 0.022 * outer_bias))))
            p1 = (int(round(dense_x[i] * 4)), int(round(dense_y[i] * 4)))
            p2 = (int(round(dense_x[i + 1] * 4)), int(round(dense_y[i + 1] * 4)))
            cv2.line(lash_layer, p1, p2, float(strength), thickness=thick, lineType=cv2.LINE_AA, shift=2)

        # Feather soft lash shadow downward for natural curled eyelashes
        lash_shadow = cv2.GaussianBlur(lash_layer, (0, 0), sigmaX=max(1.8, eye_w * 0.045))
        lash_core = cv2.GaussianBlur(lash_layer, (0, 0), sigmaX=0.9)

        alpha_shadow = np.clip(lash_shadow * 0.34, 0.0, 0.42)[:, :, None]
        alpha_core = np.clip(lash_core * 0.86, 0.0, 0.90)[:, :, None]
        rgb = rgb * (1.0 - alpha_shadow) + (lash_color * 1.45)[None, None, :] * alpha_shadow
        rgb = rgb * (1.0 - alpha_core) + lash_color[None, None, :] * alpha_core

    out[:, :, :3] = np.clip(rgb + 0.5, 0, 255).astype(np.uint8)
    # Preserve exact same alpha channel as open image
    out[:, :, 3] = rgba[:, :, 3]
    return out


def compute_box(pts: np.ndarray, pad_frac_x: float = 0.18, pad_frac_y: float = 0.25) -> dict:
    """Return normalized [0, 1] bounding box and center from 512px coordinates."""
    xmin, ymin = float(np.min(pts[:, 0])), float(np.min(pts[:, 1]))
    xmax, ymax = float(np.max(pts[:, 0])), float(np.max(pts[:, 1]))
    bw = max(xmax - xmin, 1.0)
    bh = max(ymax - ymin, 1.0)
    x0 = max(0.0, (xmin - bw * pad_frac_x) / OUTPUT_SIZE)
    y0 = max(0.0, (ymin - bh * pad_frac_y) / OUTPUT_SIZE)
    x1 = min(1.0, (xmax + bw * pad_frac_x) / OUTPUT_SIZE)
    y1 = min(1.0, (ymax + bh * pad_frac_y) / OUTPUT_SIZE)
    return {
        "x": round(x0, 4),
        "y": round(y0, 4),
        "w": round(x1 - x0, 4),
        "h": round(y1 - y0, 4),
        "cx": round((x0 + x1) * 0.5, 4),
        "cy": round((y0 + y1) * 0.5, 4),
    }


def detect_pendant_region(rgba: np.ndarray, lms_512: np.ndarray) -> dict:
    """Locate the bright crystal pendant hanging below the chin landmark."""
    h, w = rgba.shape[:2]
    chin = lms_512[152, :2]
    cx0 = int(np.clip(chin[0] - 0.11 * w, 0, w - 1))
    cx1 = int(np.clip(chin[0] + 0.11 * w, 0, w - 1))
    cy0 = int(np.clip(chin[1] + 0.05 * h, 0, h - 1))
    cy1 = int(np.clip(chin[1] + 0.25 * h, 0, h - 1))

    roi_rgb = rgba[cy0:cy1, cx0:cx1, :3].astype(np.float32)
    roi_a = rgba[cy0:cy1, cx0:cx1, 3].astype(np.float32) / 255.0
    luma = (0.299 * roi_rgb[:, :, 0] + 0.587 * roi_rgb[:, :, 1] + 0.114 * roi_rgb[:, :, 2]) * roi_a
    # Crystal pendant is distinctly bright with cool/white saturation compared to warm skin
    sat = (np.max(roi_rgb, axis=2) - np.min(roi_rgb, axis=2)) / np.maximum(np.max(roi_rgb, axis=2), 1.0)
    score = smoothstep(185.0, 238.0, luma) * (1.0 - smoothstep(0.12, 0.35, sat))

    binary = (score > 0.35).astype(np.uint8)
    binary = cv2.morphologyEx(binary, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))

    num_labels, _, stats, _ = cv2.connectedComponentsWithStats(binary)
    best_box = None
    best_area = 0
    for lbl in range(1, num_labels):
        area = int(stats[lbl, cv2.CC_STAT_AREA])
        if area > best_area and area > 20:
            best_area = area
            bx = stats[lbl, cv2.CC_STAT_LEFT] + cx0
            by = stats[lbl, cv2.CC_STAT_TOP] + cy0
            bw = stats[lbl, cv2.CC_STAT_WIDTH]
            bh = stats[lbl, cv2.CC_STAT_HEIGHT]
            best_box = (bx, by, bw, bh)

    if best_box is not None:
        bx, by, bw, bh = best_box
        pad_x = max(8, bw * 0.45)
        pad_y = max(8, bh * 0.25)
        x0 = max(0.0, (bx - pad_x) / w)
        y0 = max(0.0, (by - pad_y) / h)
        x1 = min(1.0, (bx + bw + pad_x) / w)
        y1 = min(1.0, (by + bh + pad_y) / h)
    else:
        # Geometric fallback centered below chin
        x0 = max(0.0, (chin[0] - 0.045 * w) / w)
        x1 = min(1.0, (chin[0] + 0.045 * w) / w)
        y0 = max(0.0, (chin[1] + 0.09 * h) / h)
        y1 = min(1.0, (chin[1] + 0.21 * h) / h)

    return {
        "x": round(x0, 4),
        "y": round(y0, 4),
        "w": round(x1 - x0, 4),
        "h": round(y1 - y0, 4),
        "cx": round((x0 + x1) * 0.5, 4),
        "cy": round((y0 + y1) * 0.5, 4),
        "weight": 2.5,
        "sizeScale": 0.64,
    }


def build_depth_map(rgba: np.ndarray, lms_512: np.ndarray) -> np.ndarray:
    """Synthesize a smooth 512x512 grayscale depth map from landmarks + subtle luminance."""
    h, w = rgba.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    alpha = rgba[:, :, 3].astype(np.float32) / 255.0
    luma = (0.299 * rgba[:, :, 0] + 0.587 * rgba[:, :, 1] + 0.114 * rgba[:, :, 2]) / 255.0

    # Base torso/shoulder relief (0.35 - 0.48)
    yn = yy / float(h - 1)
    xn = xx / float(w - 1)
    depth = np.full((h, w), 0.36, dtype=np.float32)

    # Hair volume halo around face
    face_pts = lms_512[FACE_OVAL_INDICES, :2]
    face_cx = float(np.mean(face_pts[:, 0]))
    face_cy = float(np.mean(face_pts[:, 1]))
    face_rx = float(np.max(face_pts[:, 0]) - np.min(face_pts[:, 0])) * 0.52
    face_ry = float(np.max(face_pts[:, 1]) - np.min(face_pts[:, 1])) * 0.56

    hair_dist = np.sqrt(((xx - face_cx) / (face_rx * 1.48)) ** 2 + ((yy - (face_cy - 0.04 * h)) / (face_ry * 1.42)) ** 2)
    hair_dome = np.exp(-(hair_dist ** 2) * 1.1)
    depth = np.maximum(depth, 0.42 + 0.20 * hair_dome)

    # Face oval base dome (0.72 -> 0.86)
    face_mask = np.zeros((h, w), dtype=np.float32)
    cv2.fillConvexPoly(face_mask, cv2.convexHull(face_pts.astype(np.int32)), 1.0)
    face_mask = gaussian_filter(face_mask, sigma=18.0)
    face_dist = np.sqrt(((xx - face_cx) / max(face_rx, 1.0)) ** 2 + ((yy - face_cy) / max(face_ry, 1.0)) ** 2)
    face_dome = np.clip(1.0 - face_dist ** 2, 0.0, 1.0) ** 0.55
    depth = depth * (1.0 - face_mask) + (0.66 + 0.20 * face_dome) * face_mask

    def add_gaussian(center_xy: np.ndarray, sigma_x: float, sigma_y: float, amp: float):
        nonlocal depth
        g = np.exp(
            -(
                ((xx - center_xy[0]) ** 2) / (2.0 * sigma_x ** 2)
                + ((yy - center_xy[1]) ** 2) / (2.0 * sigma_y ** 2)
            )
        )
        depth += amp * g

    # Cheeks & forehead volume
    add_gaussian(np.mean(lms_512[LEFT_CHEEK_CENTER, :2], axis=0), face_rx * 0.34, face_ry * 0.28, 0.07)
    add_gaussian(np.mean(lms_512[RIGHT_CHEEK_CENTER, :2], axis=0), face_rx * 0.34, face_ry * 0.28, 0.07)
    add_gaussian(np.mean(lms_512[FOREHEAD_CENTER, :2], axis=0), face_rx * 0.48, face_ry * 0.28, 0.05)

    # Subtle eye sockets recess
    add_gaussian(np.mean(lms_512[RIGHT_EYE_UPPER + RIGHT_EYE_LOWER, :2], axis=0), face_rx * 0.20, face_ry * 0.11, -0.075)
    add_gaussian(np.mean(lms_512[LEFT_EYE_UPPER + LEFT_EYE_LOWER, :2], axis=0), face_rx * 0.20, face_ry * 0.11, -0.075)

    # Nose bridge & prominent tip (highest ~0.95)
    nose_tip = lms_512[1, :2]
    nose_bridge = lms_512[6, :2]
    for frac in np.linspace(0.0, 1.0, 6):
        pt = nose_bridge * (1.0 - frac) + nose_tip * frac
        add_gaussian(pt, face_rx * 0.10, face_ry * 0.10, 0.025 + 0.015 * frac)
    add_gaussian(nose_tip, face_rx * 0.12, face_ry * 0.10, 0.095)

    # Lips
    add_gaussian(np.mean(lms_512[LIPS_INDICES, :2], axis=0), face_rx * 0.24, face_ry * 0.10, 0.065)

    # Chin and gentle neck chest forward swell
    add_gaussian(lms_512[152, :2], face_rx * 0.24, face_ry * 0.18, 0.06)
    chest_center = np.array([face_cx, min(h * 0.86, float(lms_512[152, 1]) + face_ry * 0.95)], dtype=np.float32)
    add_gaussian(chest_center, face_rx * 0.85, face_ry * 0.55, 0.16)

    # Blend 15% smooth luminance detail for subtle curl & pendant relief
    smooth_luma = gaussian_filter(luma, sigma=3.0)
    depth = 0.85 * np.clip(depth, 0.0, 1.0) + 0.15 * smooth_luma

    # Mask smoothly outside subject and blur for silky Z displacement
    depth = depth * smoothstep(0.05, 0.5, alpha) + 0.35 * (1.0 - smoothstep(0.05, 0.5, alpha))
    depth = gaussian_filter(depth, sigma=6.0)
    depth = np.clip(depth, 0.0, 1.0)
    return np.clip(depth * 255.0 + 0.5, 0, 255).astype(np.uint8)


def build_regions_json(rgba: np.ndarray, lms_512: np.ndarray) -> dict:
    """Build normalized region bounding boxes and shader eye metadata."""
    r_eye_pts = lms_512[RIGHT_EYE_UPPER + RIGHT_EYE_LOWER, :2]
    l_eye_pts = lms_512[LEFT_EYE_UPPER + LEFT_EYE_LOWER, :2]

    right_eye_box = compute_box(r_eye_pts, pad_frac_x=0.22, pad_frac_y=0.65)
    right_eye_box.update({"weight": 3.6, "sizeScale": 0.55})

    left_eye_box = compute_box(l_eye_pts, pad_frac_x=0.22, pad_frac_y=0.65)
    left_eye_box.update({"weight": 3.6, "sizeScale": 0.55})

    right_brow_box = compute_box(lms_512[RIGHT_EYEBROW, :2], pad_frac_x=0.14, pad_frac_y=0.35)
    right_brow_box.update({"weight": 2.1, "sizeScale": 0.72})

    left_brow_box = compute_box(lms_512[LEFT_EYEBROW, :2], pad_frac_x=0.14, pad_frac_y=0.35)
    left_brow_box.update({"weight": 2.1, "sizeScale": 0.72})

    nose_box = compute_box(lms_512[NOSE_INDICES, :2], pad_frac_x=0.20, pad_frac_y=0.14)
    nose_box.update({"weight": 2.1, "sizeScale": 0.72})

    lips_box = compute_box(lms_512[LIPS_INDICES, :2], pad_frac_x=0.16, pad_frac_y=0.28)
    lips_box.update({"weight": 3.0, "sizeScale": 0.62})

    face_oval_box = compute_box(lms_512[FACE_OVAL_INDICES, :2], pad_frac_x=0.06, pad_frac_y=0.08)
    face_oval_box.update({"weight": 1.55, "sizeScale": 0.82})

    pendant_box = detect_pendant_region(rgba, lms_512)

    # Note: viewer-left is anatomical rightEye, viewer-right is anatomical leftEye
    return {
        "imageSize": OUTPUT_SIZE,
        "rightEye": right_eye_box,
        "leftEye": left_eye_box,
        "rightEyebrow": right_brow_box,
        "leftEyebrow": left_brow_box,
        "nose": nose_box,
        "lips": lips_box,
        "faceOval": face_oval_box,
        "pendant": pendant_box,
        "eyeCenters": {
            "right": {
                "x": right_eye_box["cx"],
                "y": right_eye_box["cy"],
                "r": round(max(right_eye_box["w"], right_eye_box["h"]) * 0.65, 4),
            },
            "left": {
                "x": left_eye_box["cx"],
                "y": left_eye_box["cy"],
                "r": round(max(left_eye_box["w"], left_eye_box["h"]) * 0.65, 4),
            },
        },
    }


def composite_on_bg(rgba: np.ndarray, bg_hex: tuple[int, int, int] = (4, 2, 10)) -> np.ndarray:
    a = rgba[:, :, 3:4].astype(np.float32) / 255.0
    bg = np.array(bg_hex, dtype=np.float32)[None, None, :]
    comp = rgba[:, :, :3].astype(np.float32) * a + bg * (1.0 - a)
    return np.clip(comp + 0.5, 0, 255).astype(np.uint8)


def save_contact_sheet(
    open_rgba: np.ndarray,
    closed_rgba: np.ndarray,
    depth_u8: np.ndarray,
    regions: dict,
    out_path: Path,
) -> None:
    """Create a diagnostic contact sheet for visual QA."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    open_bg = composite_on_bg(open_rgba)
    closed_bg = composite_on_bg(closed_rgba)

    # Regions overlay
    overlay = open_bg.copy()
    colors = {
        "leftEye": (255, 93, 162),
        "rightEye": (255, 93, 162),
        "leftEyebrow": (199, 125, 255),
        "rightEyebrow": (199, 125, 255),
        "nose": (114, 230, 255),
        "lips": (255, 117, 143),
        "faceOval": (255, 245, 250),
        "pendant": (255, 209, 102),
    }
    for key, color in colors.items():
        r = regions[key]
        x0 = int(r["x"] * OUTPUT_SIZE)
        y0 = int(r["y"] * OUTPUT_SIZE)
        x1 = int((r["x"] + r["w"]) * OUTPUT_SIZE)
        y1 = int((r["y"] + r["h"]) * OUTPUT_SIZE)
        cv2.rectangle(overlay, (x0, y0), (x1, y1), color, 2)
        cv2.putText(overlay, key, (x0, max(12, y0 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.36, color, 1, cv2.LINE_AA)

    depth_rgb = np.stack([depth_u8, depth_u8, depth_u8], axis=2)

    # 3x zoomed eye crops side-by-side
    re = regions["rightEye"]
    le = regions["leftEye"]
    ex0 = max(0, int((min(re["x"], le["x"]) - 0.05) * OUTPUT_SIZE))
    ex1 = min(OUTPUT_SIZE, int((max(re["x"] + re["w"], le["x"] + le["w"]) + 0.05) * OUTPUT_SIZE))
    ey0 = max(0, int((min(re["y"], le["y"]) - 0.06) * OUTPUT_SIZE))
    ey1 = min(OUTPUT_SIZE, int((max(re["y"] + re["h"], le["y"] + le["h"]) + 0.05) * OUTPUT_SIZE))

    open_eyes = cv2.resize(open_bg[ey0:ey1, ex0:ex1], (512, 240), interpolation=cv2.INTER_CUBIC)
    closed_eyes = cv2.resize(closed_bg[ey0:ey1, ex0:ex1], (512, 240), interpolation=cv2.INTER_CUBIC)
    cv2.putText(open_eyes, "EYES OPEN (ZOOM)", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 245, 250), 2, cv2.LINE_AA)
    cv2.putText(closed_eyes, "EYES CLOSED (ZOOM)", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 209, 102), 2, cv2.LINE_AA)
    eye_row = np.hstack([open_eyes, closed_eyes])

    # Labels on main tiles
    cv2.putText(open_bg, "florcita-open.png", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 245, 250), 2, cv2.LINE_AA)
    cv2.putText(closed_bg, "florcita-closed.png", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 209, 102), 2, cv2.LINE_AA)
    cv2.putText(overlay, "face-regions.json", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (114, 230, 255), 2, cv2.LINE_AA)
    cv2.putText(depth_rgb, "florcita-depth.png", (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 93, 162), 2, cv2.LINE_AA)

    row1 = np.hstack([open_bg, closed_bg])
    row2 = np.hstack([overlay, depth_rgb])
    sheet = np.vstack([row1, row2, eye_row])
    Image.fromarray(sheet).save(out_path)
    print(f"Saved contact sheet: {out_path}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepare portrait assets for Jardín de mi Flor.")
    parser.add_argument("--input", type=Path, default=INPUT_IMAGE)
    parser.add_argument("--output-dir", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--contact-sheet", type=Path, default=None)
    args = parser.parse_args()

    if not args.input.exists():
        print(f"Error: input image not found at {args.input}", file=sys.stderr)
        return 1

    args.output_dir.mkdir(parents=True, exist_ok=True)
    pil_orig = Image.open(args.input).convert("RGB")
    rgb_orig = np.array(pil_orig, dtype=np.uint8)
    h, w = rgb_orig.shape[:2]
    print(f"Loaded {args.input.name} ({w}x{h} RGB)")

    # 1. Detect landmarks on original high-res photo
    lms_orig = detect_landmarks(rgb_orig)
    print(f"Detected {len(lms_orig)} facial landmarks.")

    # 2. Remove background & decontaminate curly hair fringe
    rgba_full = remove_background(pil_orig)
    rgba_clean = decontaminate_edges(rgba_full)

    # 3. Compute dynamic square crop around face center & resize to 512x512
    x0, y0, size = compute_square_crop(w, h, lms_orig)
    print(f"Square crop: x={x0}, y={y0}, size={size} -> {OUTPUT_SIZE}x{OUTPUT_SIZE}")
    rgba_crop = rgba_clean[y0 : y0 + size, x0 : x0 + size]
    open_rgba = np.array(
        Image.fromarray(rgba_crop, mode="RGBA").resize((OUTPUT_SIZE, OUTPUT_SIZE), Image.Resampling.LANCZOS),
        dtype=np.uint8,
    )
    open_rgba = apply_edge_alpha_fades(open_rgba)

    # Transform landmarks into 512x512 space
    scale = OUTPUT_SIZE / float(size)
    lms_512 = lms_orig.copy()
    lms_512[:, 0] = (lms_orig[:, 0] - x0) * scale
    lms_512[:, 1] = (lms_orig[:, 1] - y0) * scale

    # 4. Synthesize natural closed-eyes variant
    closed_rgba = synthesize_closed_eyes(open_rgba, lms_512)

    # 5. Build smooth depth map
    depth_u8 = build_depth_map(open_rgba, lms_512)

    # 6. Build morphological regions JSON
    regions = build_regions_json(open_rgba, lms_512)

    # 7. Save outputs
    Image.fromarray(open_rgba, mode="RGBA").save(args.output_dir / "florcita-open.png", optimize=True)
    Image.fromarray(closed_rgba, mode="RGBA").save(args.output_dir / "florcita-closed.png", optimize=True)
    Image.fromarray(depth_u8, mode="L").save(args.output_dir / "florcita-depth.png", optimize=True)
    (args.output_dir / "face-regions.json").write_text(json.dumps(regions, indent=2) + "\n", encoding="utf-8")

    print(f"Wrote assets to {args.output_dir}:")
    for fname in ["florcita-open.png", "florcita-closed.png", "florcita-depth.png", "face-regions.json"]:
        p = args.output_dir / fname
        print(f"  - {fname} ({p.stat().st_size / 1024:.1f} KB)")

    if args.contact_sheet is not None:
        save_contact_sheet(open_rgba, closed_rgba, depth_u8, regions, args.contact_sheet)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
