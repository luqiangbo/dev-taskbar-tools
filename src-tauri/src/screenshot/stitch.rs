use image::{GenericImage, RgbaImage};

#[allow(dead_code)]
pub const MAX_LONG_SCREENSHOT_HEIGHT: u32 = 16_384;

/// Stitch `next` vertically below `accumulated` when the user scrolls down.
/// Uses an interior anchor strip (avoiding fixed/sticky headers at the top of the viewport)
/// and rejects identical frames when no scrolling has occurred.
#[allow(dead_code)]
pub fn stitch_vertical(accumulated: &RgbaImage, next: &RgbaImage) -> Option<RgbaImage> {
    if accumulated.width() != next.width() || accumulated.width() == 0 {
        return None;
    }
    let width = accumulated.width();
    let top_h = accumulated.height();
    let bot_h = next.height();
    if top_h < bot_h || bot_h < 48 {
        return None;
    }

    let sample_step_x = (width / 64).max(1);
    let base_y = top_h - bot_h;

    // 1. Fast identical-frame check: if the current viewport matches the bottom of `accumulated`,
    //    the user has not scrolled yet.
    {
        let mut diff = 0u64;
        let mut count = 0u64;
        let step_y = (bot_h / 24).max(1);
        let mut y = 0;
        while y < bot_h {
            let mut x = 0;
            while x < width {
                let p1 = accumulated.get_pixel(x, base_y + y).0;
                let p2 = next.get_pixel(x, y).0;
                diff += (p1[0].abs_diff(p2[0]) as u64)
                    + (p1[1].abs_diff(p2[1]) as u64)
                    + (p1[2].abs_diff(p2[2]) as u64);
                count += 3;
                x += sample_step_x;
            }
            y += step_y;
        }
        if diff / count.max(1) <= 2 {
            return None;
        }
    }

    // 2. Match an interior anchor strip from `next` (skipping potential sticky headers)
    //    against the bottom viewport of `accumulated` to find exact downward scroll `delta`.
    let anchor_y = (bot_h / 5).min(48);
    let band_h = 32u32.min(bot_h / 3);
    let min_delta = 8u32;
    let max_delta = bot_h.saturating_sub(anchor_y + band_h);
    if max_delta < min_delta {
        return None;
    }

    let mut best_delta = 0u32;
    let mut best_score = u64::MAX;

    for delta in min_delta..=max_delta {
        let mut sad = 0u64;
        let mut samples = 0u64;
        for dy in 0..band_h {
            let y1 = base_y + anchor_y + delta + dy;
            let y2 = anchor_y + dy;
            let mut x = 0;
            while x < width {
                let p1 = accumulated.get_pixel(x, y1).0;
                let p2 = next.get_pixel(x, y2).0;
                sad += (p1[0].abs_diff(p2[0]) as u64)
                    + (p1[1].abs_diff(p2[1]) as u64)
                    + (p1[2].abs_diff(p2[2]) as u64);
                samples += 3;
                x += sample_step_x;
            }
        }
        let avg = sad / samples.max(1);
        if avg < best_score {
            best_score = avg;
            best_delta = delta;
        }
    }

    if best_delta < min_delta || best_score > 22 {
        return None;
    }

    let final_h = (top_h + best_delta).min(MAX_LONG_SCREENSHOT_HEIGHT);
    let copy_h = final_h.saturating_sub(top_h);
    if copy_h == 0 {
        return None;
    }

    let mut combined = RgbaImage::new(width, final_h);
    let _ = combined.copy_from(accumulated, 0, 0);
    let src_start_y = bot_h - best_delta;
    for dy in 0..copy_h {
        let src_y = src_start_y + dy;
        let dst_y = top_h + dy;
        for x in 0..width {
            combined.put_pixel(x, dst_y, *next.get_pixel(x, src_y));
        }
    }
    Some(combined)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    #[test]
    fn stitches_overlapping_scroll_frames_and_ignores_identical_frames() {
        let width = 80;
        let total = 220;
        let mut full = RgbaImage::new(width, total);
        for y in 0..total {
            for x in 0..width {
                let r = ((y * 7 + x * 3) % 256) as u8;
                let g = ((y * 13 + x) % 256) as u8;
                let b = ((y * 5 + x * 11) % 256) as u8;
                full.put_pixel(x, y, Rgba([r, g, b, 255]));
            }
        }
        let frame1 = image::imageops::crop_imm(&full, 0, 0, width, 120).to_image();
        assert!(stitch_vertical(&frame1, &frame1).is_none());

        let frame2 = image::imageops::crop_imm(&full, 0, 40, width, 120).to_image();
        let stitched = stitch_vertical(&frame1, &frame2).expect("should stitch overlapping frames");
        assert_eq!(stitched.height(), 160);
        assert_eq!(stitched.get_pixel(10, 150), full.get_pixel(10, 150));
    }
}
