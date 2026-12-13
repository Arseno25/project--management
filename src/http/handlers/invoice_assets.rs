use base64::{Engine, engine::general_purpose::STANDARD};
use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::UploadedFile;
use laravel::model::create;
use laravel::prelude::*;
use serde::Serialize;

use crate::http::invoice_image::validated_image;
use crate::models::{InvoiceAsset, User};

#[laravel::query]
pub struct AssetFilter {
    #[validate(required, one_of("logo", "signature", "stamp", "background_image"))]
    kind: String,
}

#[laravel::input(fills = InvoiceAsset)]
#[validate(authenticated)]
pub struct AssetInput {
    #[validate(required, one_of("logo", "signature", "stamp", "background_image"))]
    kind: String,
    #[validate(required, max_length(100))]
    name: String,
    #[fill(skip)]
    #[validate(required, bail, max_kilobytes(512), mimes("png", "jpg"))]
    image: UploadedFile,
}

#[derive(Serialize, db::FromRow)]
pub struct AssetSummary {
    id: u64,
    name: String,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filter): Query<AssetFilter>,
) -> laravel::Result<Json<Vec<AssetSummary>>> {
    let assets = db::table("invoice_assets")
        .select(["id", "name"])
        .filter(InvoiceAsset::user_id.eq(user.id) & InvoiceAsset::kind.eq(filter.kind))
        .order_by(InvoiceAsset::id.desc())
        .get()
        .await?;
    Ok(Json(assets))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<AssetInput>,
) -> laravel::Result<(StatusCode, Json<AssetSummary>)> {
    let data_url = validated_image(&input.image, "image").await?;
    let asset = create!(InvoiceAsset {
        user_id: user.id,
        data_url,
        ..input
    })
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(AssetSummary {
            id: asset.id,
            name: asset.name,
        }),
    ))
}

pub async fn show(asset: InvoiceAsset, Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    laravel::abort_unless(asset.user_id == user.id, 404)?;
    let Some((mime, encoded)) = asset
        .data_url
        .strip_prefix("data:")
        .and_then(|data| data.split_once(";base64,"))
        .filter(|(mime, _)| matches!(*mime, "image/png" | "image/jpeg"))
    else {
        return Err(laravel::abort(404));
    };
    let Ok(bytes) = STANDARD.decode(encoded) else {
        return Err(laravel::abort(404));
    };
    Ok(bytes.with_headers([("content-type", mime), ("x-content-type-options", "nosniff")]))
}
