use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Node {
    #[serde(rename = "type")]
    kind: String,
    text: Option<String>,
    #[serde(default)]
    content: Vec<Node>,
    #[serde(default)]
    marks: Vec<Mark>,
    #[serde(default)]
    attrs: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Mark {
    #[serde(rename = "type")]
    kind: String,
}

pub struct EmailBody {
    pub plain: String,
    pub html: String,
}

pub fn render(document: &str, replace: impl Fn(&str) -> Option<String>) -> Option<EmailBody> {
    let root: Node = serde_json::from_str(document).ok()?;
    if root.kind != "doc" {
        return None;
    }
    let mut result = EmailBody {
        plain: String::new(),
        html: String::new(),
    };
    root.render(&mut result, &replace, 0)?;
    result.plain = result.plain.trim().to_owned();
    (!result.plain.is_empty()).then_some(result)
}

impl Node {
    fn render(&self, result: &mut EmailBody, replace: &impl Fn(&str) -> Option<String>, depth: usize) -> Option<()> {
        if depth > 16 {
            return None;
        }
        if self.kind == "text" {
            let text = replace(self.text.as_deref()?)?;
            let mut html = escape_html(&text).replace('\n', "<br>");
            for mark in &self.marks {
                let tag = match mark.kind.as_str() {
                    "bold" => "strong",
                    "italic" => "em",
                    "underline" => "u",
                    "strike" => "s",
                    _ => return None,
                };
                html = format!("<{tag}>{html}</{tag}>");
            }
            result.plain.push_str(&text);
            result.html.push_str(&html);
            return Some(());
        }
        if self.kind == "hardBreak" {
            result.plain.push('\n');
            result.html.push_str("<br>");
            return Some(());
        }
        let (tag, style, children) = match self.kind.as_str() {
            "doc" if depth == 0 => ("", "", &["paragraph", "heading", "bulletList", "orderedList"][..]),
            "paragraph" => (
                "p",
                "margin:0 0 12px;overflow-wrap:anywhere",
                &["text", "hardBreak"][..],
            ),
            "heading" => {
                let tag = match self.attrs["level"].as_u64()? {
                    2 => "h2",
                    3 => "h3",
                    _ => return None,
                };
                (
                    tag,
                    "margin:16px 0 8px;font-size:18px;line-height:1.3",
                    &["text", "hardBreak"][..],
                )
            }
            "bulletList" => ("ul", "margin:0 0 12px;padding-left:24px", &["listItem"][..]),
            "orderedList" => ("ol", "margin:0 0 12px;padding-left:24px", &["listItem"][..]),
            "listItem" => ("li", "margin:0 0 4px", &["paragraph", "bulletList", "orderedList"][..]),
            _ => return None,
        };
        if !tag.is_empty() {
            result.html.push_str(&format!(r#"<{tag} style="{style}">"#));
        }
        let mut list_number = 1;
        for child in &self.content {
            if !children.contains(&child.kind.as_str()) {
                return None;
            }
            if tag == "ul" {
                result.plain.push_str("• ");
            } else if tag == "ol" {
                result.plain.push_str(&format!("{list_number}. "));
                list_number += 1;
            }
            child.render(result, replace, depth + 1)?;
        }
        if !tag.is_empty() {
            result.html.push_str(&format!("</{tag}>"));
        }
        if tag == "p" || tag == "h2" || tag == "h3" {
            result.plain.push('\n');
            if depth == 1 {
                result.plain.push('\n');
            }
        }
        Some(())
    }
}

pub fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
