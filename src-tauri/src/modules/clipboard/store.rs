use crate::core::db::{now_ms, Database, Migration};
use crate::modules::clipboard::{classifier, config::ClipboardConfig};
use rusqlite::{params, Row};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
};

pub const CLIPBOARD_MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    sql: "
        CREATE TABLE IF NOT EXISTS clipboard_items (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            preview TEXT NOT NULL DEFAULT '',
            language TEXT,
            image_path TEXT,
            thumb_path TEXT,
            width INTEGER,
            height INTEGER,
            byte_size INTEGER NOT NULL DEFAULT 0,
            content_hash TEXT NOT NULL UNIQUE,
            favorite INTEGER NOT NULL DEFAULT 0,
            pinned INTEGER NOT NULL DEFAULT 0,
            source_app TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_clipboard_updated ON clipboard_items(pinned DESC, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_clipboard_kind ON clipboard_items(kind, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_clipboard_favorite ON clipboard_items(favorite, updated_at DESC);
        CREATE VIRTUAL TABLE IF NOT EXISTS clipboard_items_fts USING fts5(
            content,
            preview,
            language,
            source_app,
            content='clipboard_items',
            content_rowid='rowid'
        );
        CREATE TRIGGER IF NOT EXISTS clipboard_items_ai AFTER INSERT ON clipboard_items BEGIN
            INSERT INTO clipboard_items_fts(rowid, content, preview, language, source_app)
            VALUES (new.rowid, new.content, new.preview, coalesce(new.language, ''), coalesce(new.source_app, ''));
        END;
        CREATE TRIGGER IF NOT EXISTS clipboard_items_ad AFTER DELETE ON clipboard_items BEGIN
            INSERT INTO clipboard_items_fts(clipboard_items_fts, rowid, content, preview, language, source_app)
            VALUES ('delete', old.rowid, old.content, old.preview, coalesce(old.language, ''), coalesce(old.source_app, ''));
        END;
        CREATE TRIGGER IF NOT EXISTS clipboard_items_au AFTER UPDATE ON clipboard_items BEGIN
            INSERT INTO clipboard_items_fts(clipboard_items_fts, rowid, content, preview, language, source_app)
            VALUES ('delete', old.rowid, old.content, old.preview, coalesce(old.language, ''), coalesce(old.source_app, ''));
            INSERT INTO clipboard_items_fts(rowid, content, preview, language, source_app)
            VALUES (new.rowid, new.content, new.preview, coalesce(new.language, ''), coalesce(new.source_app, ''));
        END;
    ",
}];

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClipboardItem {
    pub id: String,
    pub kind: String,
    pub content: String,
    pub preview: String,
    pub language: Option<String>,
    pub has_image: bool,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub byte_size: u64,
    pub favorite: bool,
    pub pinned: bool,
    pub source_app: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn make_preview(text: &str) -> String {
    let trimmed = text.trim();
    let mut chars = trimmed.chars();
    let head: String = chars.by_ref().take(240).collect();
    if chars.next().is_some() {
        format!("{head}…")
    } else {
        head
    }
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<ClipboardItem> {
    let image_path: Option<String> = row.get(5)?;
    let width: Option<i64> = row.get(6)?;
    let height: Option<i64> = row.get(7)?;
    let byte_size: i64 = row.get(8)?;
    let favorite: i64 = row.get(9)?;
    let pinned: i64 = row.get(10)?;
    Ok(ClipboardItem {
        id: row.get(0)?,
        kind: row.get(1)?,
        content: row.get(2)?,
        preview: row.get(3)?,
        language: row.get(4)?,
        has_image: image_path.is_some(),
        width: width.and_then(|v| u32::try_from(v).ok()),
        height: height.and_then(|v| u32::try_from(v).ok()),
        byte_size: byte_size.max(0) as u64,
        favorite: favorite != 0,
        pinned: pinned != 0,
        source_app: row.get(11)?,
        created_at: row.get(12)?,
        updated_at: row.get(13)?,
    })
}

pub fn record_text(
    db: &Database,
    text: &str,
    kind_override: Option<&str>,
    source_app: Option<&str>,
    config: &ClipboardConfig,
    media_dir: &Path,
) -> Result<Option<ClipboardItem>, String> {
    if text.trim().is_empty() {
        return Ok(None);
    }
    // Cap single text entry at 512 KB to keep SQLite responsive.
    if text.len() > 512 * 1024 {
        return Ok(None);
    }
    let classification = classifier::classify_text(text);
    let kind = kind_override.unwrap_or(classification.kind);
    let language = if kind == "code" {
        classification.language
    } else {
        None
    };
    let hash = sha256_hex(format!("{kind}:{text}").as_bytes());
    let now = now_ms();
    let id = format!("clip-{now}-{}", &hash[..8]);
    let preview = make_preview(text);
    let byte_size = text.len() as i64;

    {
        let conn = db.lock()?;
        conn.execute(
            "INSERT INTO clipboard_items (
                id, kind, content, preview, language, byte_size, content_hash, source_app, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)
             ON CONFLICT(content_hash) DO UPDATE SET
                updated_at = excluded.updated_at,
                source_app = COALESCE(excluded.source_app, clipboard_items.source_app)",
            params![id, kind, text, preview, language, byte_size, hash, source_app, now],
        )
        .map_err(|error| format!("写入剪贴板文本记录失败：{error}"))?;
    }

    prune(db, media_dir, config)?;
    find_by_hash(db, &hash)
}

pub fn record_image(
    db: &Database,
    media_dir: &Path,
    png_bytes: &[u8],
    width: u32,
    height: u32,
    source_app: Option<&str>,
    config: &ClipboardConfig,
) -> Result<Option<ClipboardItem>, String> {
    if !config.record_images || png_bytes.is_empty() || png_bytes.len() > 20 * 1024 * 1024 {
        return Ok(None);
    }
    fs::create_dir_all(media_dir).map_err(|error| format!("创建剪贴板图片目录失败：{error}"))?;
    let hash = sha256_hex(png_bytes);
    let file_name = format!("{hash}.png");
    let thumb_name = format!("{hash}.thumb.png");
    let full_path = media_dir.join(&file_name);
    let thumb_path = media_dir.join(&thumb_name);

    if !full_path.exists() {
        let tmp = media_dir.join(format!("{file_name}.tmp"));
        fs::write(&tmp, png_bytes).map_err(|error| format!("写入剪贴板图片失败：{error}"))?;
        fs::rename(&tmp, &full_path).map_err(|error| format!("提交剪贴板图片失败：{error}"))?;
    }
    if !thumb_path.exists() {
        if let Ok(img) = image::load_from_memory(png_bytes) {
            let thumb = img.thumbnail(360, 220);
            let mut out = std::io::Cursor::new(Vec::new());
            if thumb.write_to(&mut out, image::ImageFormat::Png).is_ok() {
                let tmp = media_dir.join(format!("{thumb_name}.tmp"));
                if fs::write(&tmp, out.into_inner()).is_ok() {
                    let _ = fs::rename(&tmp, &thumb_path);
                }
            }
        }
    }

    let now = now_ms();
    let id = format!("clip-{now}-{}", &hash[..8]);
    let preview = format!("图片 {width} × {height}");
    let byte_size = png_bytes.len() as i64;
    let thumb_col = thumb_path.exists().then_some(thumb_name.as_str());

    {
        let conn = db.lock()?;
        conn.execute(
            "INSERT INTO clipboard_items (
                id, kind, content, preview, image_path, thumb_path, width, height, byte_size, content_hash, source_app, created_at, updated_at
             ) VALUES (?1, 'image', '', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)
             ON CONFLICT(content_hash) DO UPDATE SET
                updated_at = excluded.updated_at,
                source_app = COALESCE(excluded.source_app, clipboard_items.source_app)",
            params![
                id,
                preview,
                file_name,
                thumb_col,
                i64::from(width),
                i64::from(height),
                byte_size,
                hash,
                source_app,
                now
            ],
        )
        .map_err(|error| format!("写入剪贴板图片记录失败：{error}"))?;
    }

    prune(db, media_dir, config)?;
    find_by_hash(db, &hash)
}

fn find_by_hash(db: &Database, hash: &str) -> Result<Option<ClipboardItem>, String> {
    let conn = db.lock()?;
    match conn.query_row(
        "SELECT id, kind, content, preview, language, image_path, width, height, byte_size, favorite, pinned, source_app, created_at, updated_at
         FROM clipboard_items WHERE content_hash = ?1",
        params![hash],
        map_row,
    ) {
        Ok(item) => Ok(Some(item)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(error) => Err(format!("读取剪贴板记录失败：{error}")),
    }
}

fn clipboard_kind_label(kind: &str) -> &'static str {
    match kind {
        "image" => "图片 image",
        "code" => "代码 code",
        "ocr" => "ocr 识别",
        _ => "文本 text",
    }
}

fn matches_clipboard_tokens(item: &ClipboardItem, tokens: &[String]) -> bool {
    let content = item.content.to_lowercase();
    let preview = item.preview.to_lowercase();
    let source = item
        .source_app
        .as_deref()
        .map(str::to_lowercase)
        .unwrap_or_default();
    let language = item
        .language
        .as_deref()
        .map(str::to_lowercase)
        .unwrap_or_default();
    let kind_label = clipboard_kind_label(&item.kind);
    tokens.iter().all(|token| {
        content.contains(token)
            || preview.contains(token)
            || source.contains(token)
            || language.contains(token)
            || kind_label.contains(token)
    })
}

pub fn list_items(
    db: &Database,
    filter: &str,
    query: Option<&str>,
    limit: u32,
) -> Result<Vec<ClipboardItem>, String> {
    let max_items = limit.clamp(1, 500) as usize;
    let tokens: Vec<String> = query
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(|q| {
            q.split_whitespace()
                .map(str::to_lowercase)
                .filter(|t| !t.is_empty())
                .collect()
        })
        .unwrap_or_default();
    let conn = db.lock()?;

    if !tokens.is_empty() {
        let (where_clause, bind_kind) = filter_clause(filter, "", 1);
        let sql = format!(
            "SELECT id, kind, content, preview, language, image_path, width, height, byte_size, favorite, pinned, source_app, created_at, updated_at
             FROM clipboard_items
             WHERE 1 = 1 {where_clause}
             ORDER BY pinned DESC, updated_at DESC"
        );
        let mut stmt = conn
            .prepare(&sql)
            .map_err(|error| format!("构建剪贴板搜索查询失败：{error}"))?;
        let rows = if let Some(kind) = bind_kind {
            stmt.query_map(params![kind], map_row)
        } else {
            stmt.query_map([], map_row)
        }
        .map_err(|error| format!("搜索剪贴板记录失败：{error}"))?;
        let mut items = Vec::with_capacity(max_items.min(64));
        for row in rows {
            let item = row.map_err(|error| format!("读取搜索结果失败：{error}"))?;
            if matches_clipboard_tokens(&item, &tokens) {
                items.push(item);
                if items.len() >= max_items {
                    break;
                }
            }
        }
        return Ok(items);
    }

    let limit = max_items as i64;
    let (where_clause, bind_kind) = filter_clause(filter, "", 2);
    let sql = format!(
        "SELECT id, kind, content, preview, language, image_path, width, height, byte_size, favorite, pinned, source_app, created_at, updated_at
         FROM clipboard_items
         WHERE 1 = 1 {where_clause}
         ORDER BY pinned DESC, updated_at DESC
         LIMIT ?1"
    );
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|error| format!("构建剪贴板列表查询失败：{error}"))?;
    let rows = if let Some(kind) = bind_kind {
        stmt.query_map(params![limit, kind], map_row)
    } else {
        stmt.query_map(params![limit], map_row)
    }
    .map_err(|error| format!("读取剪贴板列表失败：{error}"))?;
    let mut items = Vec::new();
    for row in rows {
        items.push(row.map_err(|error| format!("解析剪贴板记录失败：{error}"))?);
    }
    Ok(items)
}

fn filter_clause(filter: &str, prefix: &str, param_index: usize) -> (String, Option<&'static str>) {
    match filter {
        "favorite" => (format!("AND {prefix}favorite = 1"), None),
        "text" => (format!("AND {prefix}kind = ?{param_index}"), Some("text")),
        "image" => (format!("AND {prefix}kind = ?{param_index}"), Some("image")),
        "code" => (format!("AND {prefix}kind = ?{param_index}"), Some("code")),
        "ocr" => (format!("AND {prefix}kind = ?{param_index}"), Some("ocr")),
        _ => (String::new(), None),
    }
}

pub fn toggle_favorite(db: &Database, id: &str) -> Result<bool, String> {
    let conn = db.lock()?;
    let updated = conn
        .execute(
            "UPDATE clipboard_items SET favorite = CASE WHEN favorite = 0 THEN 1 ELSE 0 END WHERE id = ?1",
            params![id],
        )
        .map_err(|error| format!("更新收藏状态失败：{error}"))?;
    if updated == 0 {
        return Err("未找到对应的剪贴板记录".into());
    }
    let fav: i64 = conn
        .query_row(
            "SELECT favorite FROM clipboard_items WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .map_err(|error| format!("读取收藏状态失败：{error}"))?;
    Ok(fav != 0)
}

pub fn delete_item(db: &Database, media_dir: &Path, id: &str) -> Result<(), String> {
    let paths: Option<(Option<String>, Option<String>)> = {
        let conn = db.lock()?;
        let found = match conn.query_row(
            "SELECT image_path, thumb_path FROM clipboard_items WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ) {
            Ok(pair) => Some(pair),
            Err(rusqlite::Error::QueryReturnedNoRows) => None,
            Err(error) => return Err(format!("查询待删除记录失败：{error}")),
        };
        conn.execute("DELETE FROM clipboard_items WHERE id = ?1", params![id])
            .map_err(|error| format!("删除剪贴板记录失败：{error}"))?;
        found
    };
    if let Some((img, thumb)) = paths {
        remove_media(media_dir, img.as_deref(), thumb.as_deref());
    }
    Ok(())
}

pub fn clear_unfavorited(db: &Database, media_dir: &Path) -> Result<usize, String> {
    let (removed, files) = {
        let conn = db.lock()?;
        let mut stmt = conn
            .prepare("SELECT image_path, thumb_path FROM clipboard_items WHERE favorite = 0 AND pinned = 0")
            .map_err(|error| format!("查询待清理媒体失败：{error}"))?;
        let files: Vec<(Option<String>, Option<String>)> = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .map_err(|error| format!("读取待清理媒体失败：{error}"))?
            .filter_map(Result::ok)
            .collect();
        let removed = conn
            .execute("DELETE FROM clipboard_items WHERE favorite = 0 AND pinned = 0", [])
            .map_err(|error| format!("清理剪贴板历史失败：{error}"))?;
        (removed, files)
    };
    for (img, thumb) in files {
        remove_media(media_dir, img.as_deref(), thumb.as_deref());
    }
    Ok(removed)
}

pub fn read_image_bytes(
    db: &Database,
    media_dir: &Path,
    id: &str,
    thumbnail: bool,
) -> Result<Vec<u8>, String> {
    let (img, thumb): (Option<String>, Option<String>) = {
        let conn = db.lock()?;
        conn.query_row(
            "SELECT image_path, thumb_path FROM clipboard_items WHERE id = ?1",
            params![id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|error| format!("未找到剪贴板图片记录：{error}"))?
    };
    let name = if thumbnail {
        thumb.or(img)
    } else {
        img
    }
    .ok_or_else(|| "该记录不包含图片".to_string())?;
    let path: PathBuf = media_dir.join(name);
    fs::read(&path).map_err(|error| format!("读取剪贴板图片文件失败：{error}"))
}

pub fn read_item_for_copy(db: &Database, id: &str) -> Result<(String, String, Option<String>), String> {
    let conn = db.lock()?;
    conn.query_row(
        "SELECT kind, content, image_path FROM clipboard_items WHERE id = ?1",
        params![id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    )
    .map_err(|error| format!("未找到剪贴板记录：{error}"))
}

fn prune(db: &Database, media_dir: &Path, config: &ClipboardConfig) -> Result<(), String> {
    let cutoff = now_ms() - i64::from(config.max_age_days) * 86_400_000;
    let max_items = i64::from(config.max_items);
    let files: Vec<(Option<String>, Option<String>)> = {
        let conn = db.lock()?;
        let mut stmt = conn
            .prepare(
                "SELECT image_path, thumb_path FROM clipboard_items
                 WHERE favorite = 0 AND pinned = 0 AND (
                    updated_at < ?1 OR id NOT IN (
                        SELECT id FROM clipboard_items WHERE favorite = 0 AND pinned = 0
                        ORDER BY updated_at DESC, rowid DESC LIMIT ?2
                    )
                 )",
            )
            .map_err(|error| format!("查询过期剪贴板记录失败：{error}"))?;
        let files = stmt
            .query_map(params![cutoff, max_items], |row| Ok((row.get(0)?, row.get(1)?)))
            .map_err(|error| format!("读取过期剪贴板记录失败：{error}"))?
            .filter_map(Result::ok)
            .collect();
        conn.execute(
            "DELETE FROM clipboard_items
             WHERE favorite = 0 AND pinned = 0 AND (
                updated_at < ?1 OR id NOT IN (
                    SELECT id FROM clipboard_items WHERE favorite = 0 AND pinned = 0
                    ORDER BY updated_at DESC, rowid DESC LIMIT ?2
                )
             )",
            params![cutoff, max_items],
        )
        .map_err(|error| format!("清理过期剪贴板记录失败：{error}"))?;
        files
    };
    for (img, thumb) in files {
        remove_media(media_dir, img.as_deref(), thumb.as_deref());
    }
    Ok(())
}

fn remove_media(media_dir: &Path, img: Option<&str>, thumb: Option<&str>) {
    if let Some(name) = img {
        let _ = fs::remove_file(media_dir.join(name));
    }
    if let Some(name) = thumb {
        let _ = fs::remove_file(media_dir.join(name));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_classifies_searches_favorites_and_prunes_clipboard_items() {
        let db = Database::open_in_memory().unwrap();
        db.apply_migrations("clipboard", CLIPBOARD_MIGRATIONS).unwrap();
        let dir = crate::test_support::temporary_directory("dock-clipboard-test");
        let mut cfg = ClipboardConfig::default();
        cfg.max_items = 2;

        let plain = record_text(&db, "你好，世界", None, Some("Notepad"), &cfg, &dir)
            .unwrap()
            .unwrap();
        assert_eq!(plain.kind, "text");

        let code = record_text(
            &db,
            "pub fn hello() -> i32 { 42 }",
            None,
            Some("VSCode"),
            &cfg,
            &dir,
        )
        .unwrap()
        .unwrap();
        assert_eq!(code.kind, "code");
        assert_eq!(code.language.as_deref(), Some("rust"));

        let ocr = record_text(&db, "Screenshot OCR text", Some("ocr"), None, &cfg, &dir)
            .unwrap()
            .unwrap();
        assert_eq!(ocr.kind, "ocr");

        // Favorite survives pruning and clear_unfavorited.
        assert!(toggle_favorite(&db, &ocr.id).unwrap());
        let favs = list_items(&db, "favorite", None, 50).unwrap();
        assert_eq!(favs.len(), 1);
        assert_eq!(favs[0].id, ocr.id);

        // Category filter without query works correctly.
        let code_only = list_items(&db, "code", None, 50).unwrap();
        assert_eq!(code_only.len(), 1);
        assert_eq!(code_only[0].id, code.id);

        // Substring, CJK, multi-token, and source_app search all work reliably.
        let found = list_items(&db, "all", Some("ello 42"), 50).unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].id, code.id);

        let by_app = list_items(&db, "all", Some("vscode rust"), 50).unwrap();
        assert_eq!(by_app.len(), 1);
        assert_eq!(by_app[0].id, code.id);

        let cjk = record_text(&db, "登录接口报错连接超时", None, Some("Chrome"), &cfg, &dir)
            .unwrap()
            .unwrap();
        let cjk_found = list_items(&db, "all", Some("报错 超时"), 50).unwrap();
        assert_eq!(cjk_found.len(), 1);
        assert_eq!(cjk_found[0].id, cjk.id);

        // Clearing unfavorited keeps favorite.
        clear_unfavorited(&db, &dir).unwrap();
        let remaining = list_items(&db, "all", None, 50).unwrap();
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, ocr.id);

        let _ = fs::remove_dir_all(dir);
    }
}
