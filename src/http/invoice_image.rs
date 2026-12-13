use std::io::Cursor;

use base64::{Engine, engine::general_purpose::STANDARD};
use image::{ImageFormat, ImageReader, Limits};
use laravel::http::UploadedFile;
use laravel::validation::InvalidInput;

pub async fn validated_image(file: &UploadedFile, field: &'static str) -> laravel::Result<String> {
    let bytes = file.bytes().await?;
    let image = tokio::task::spawn_blocking(move || image_data_url(&bytes)).await?;
    image.ok_or_else(|| {
        let mut errors = InvalidInput::new();
        errors.add(field, "Gambar rusak atau dimensinya melebihi 1600 × 1600 piksel.");
        errors.into()
    })
}

fn image_data_url(bytes: &[u8]) -> Option<String> {
    let (format, mime) = match image::guess_format(bytes).ok()? {
        ImageFormat::Png => (ImageFormat::Png, "image/png"),
        ImageFormat::Jpeg => (ImageFormat::Jpeg, "image/jpeg"),
        _ => return None,
    };
    let mut reader = ImageReader::with_format(Cursor::new(bytes), format);
    let mut limits = Limits::default();
    limits.max_image_width = Some(1600);
    limits.max_image_height = Some(1600);
    limits.max_alloc = Some(16 * 1024 * 1024);
    reader.limits(limits);
    reader.decode().ok()?;

    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invoice_images_must_decode_and_fit_the_dimension_limit() {
        let mut png = Cursor::new(Vec::new());
        image::DynamicImage::new_rgba8(8, 8)
            .write_to(&mut png, ImageFormat::Png)
            .unwrap();
        assert!(
            image_data_url(png.get_ref())
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
        assert!(image_data_url(&png.get_ref()[..8]).is_none());

        let mut oversized = Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(1601, 1)
            .write_to(&mut oversized, ImageFormat::Png)
            .unwrap();
        assert!(image_data_url(oversized.get_ref()).is_none());
    }
}
