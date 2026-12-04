use gif::{Encoder, Frame, Repeat};
use image::RgbaImage;

/// Encode a sequence of RGBA frames into an animated GIF (`GIF89a`) in memory.
#[allow(dead_code)]
pub fn encode_gif_frames(frames: &[RgbaImage], delay_cs: u16) -> Result<Vec<u8>, String> {
    let first = frames.first().ok_or_else(|| "没有可编码的 GIF 帧".to_string())?;
    let width = u16::try_from(first.width()).map_err(|_| "GIF 宽度超出限制".to_string())?;
    let height = u16::try_from(first.height()).map_err(|_| "GIF 高度超出限制".to_string())?;
    let mut output = Vec::new();
    {
        let mut encoder = Encoder::new(&mut output, width, height, &[])
            .map_err(|error| format!("初始化 GIF 编码器失败：{error}"))?;
        encoder
            .set_repeat(Repeat::Infinite)
            .map_err(|error| format!("设置 GIF 循环模式失败：{error}"))?;
        for image in frames {
            if image.width() != first.width() || image.height() != first.height() {
                return Err("GIF 帧尺寸不一致".into());
            }
            let mut pixels = image.as_raw().clone();
            let mut frame = Frame::from_rgba_speed(width, height, &mut pixels, 10);
            frame.delay = delay_cs.max(2);
            encoder
                .write_frame(&frame)
                .map_err(|error| format!("写入 GIF 帧失败：{error}"))?;
        }
    }
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    #[test]
    fn encodes_valid_animated_gif89a_from_rgba_frames() {
        let mut f1 = RgbaImage::new(16, 16);
        let mut f2 = RgbaImage::new(16, 16);
        for pixel in f1.pixels_mut() {
            *pixel = Rgba([220, 40, 40, 255]);
        }
        for pixel in f2.pixels_mut() {
            *pixel = Rgba([40, 120, 220, 255]);
        }
        let bytes = encode_gif_frames(&[f1, f2], 10).unwrap();
        assert!(bytes.starts_with(b"GIF89a"));
        assert!(bytes.len() > 32);
    }
}
