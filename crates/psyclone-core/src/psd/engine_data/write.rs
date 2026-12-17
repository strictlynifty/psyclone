//! EngineData writer + invalidate — **P4-12**.
//! **Do not regenerate Rendered bitmaps.**

#![allow(missing_docs)]

use super::read::EngineDataValue;

#[derive(Debug, Clone, Default)]
pub struct WriteEngineDataOptions {
    /// When true, emit `/Rendered` absent and set invalidate marker in companion flag.
    pub invalidate_rendered: bool,
    /// Prefer hex strings for non-ASCII content (optional).
    pub prefer_hex_for_binary: bool,
}

/// Serialize EngineDataValue to a compact token string.
pub fn write_engine_data(value: &EngineDataValue, opts: &WriteEngineDataOptions) -> String {
    let mut s = String::new();
    write_val(value, &mut s, opts);
    s
}

fn write_val(v: &EngineDataValue, out: &mut String, opts: &WriteEngineDataOptions) {
    match v {
        EngineDataValue::Dict(m) => {
            out.push_str("<< ");
            for (k, val) in m {
                if opts.invalidate_rendered
                    && (k == "Rendered" || k == "RenderedData" || k == "RenderedCID")
                {
                    continue; // drop rendered payload — never regenerate
                }
                out.push('/');
                out.push_str(k);
                out.push(' ');
                write_val(val, out, opts);
                out.push(' ');
            }
            out.push_str(">>");
        }
        EngineDataValue::Array(a) => {
            out.push('[');
            for (i, item) in a.iter().enumerate() {
                if i > 0 {
                    out.push(' ');
                }
                write_val(item, out, opts);
            }
            out.push(']');
        }
        EngineDataValue::Name(s) => {
            if s.starts_with('/') {
                out.push_str(s);
            } else {
                out.push('/');
                out.push_str(s);
            }
        }
        EngineDataValue::String(s) => {
            if s.starts_with('/') && !s.contains(' ') && s.chars().all(|c| !c.is_control()) {
                // bare name form
                out.push_str(s);
            } else {
                out.push('(');
                for c in s.chars() {
                    match c {
                        '(' | ')' | '\\' => {
                            out.push('\\');
                            out.push(c);
                        }
                        '\n' => out.push_str("\\n"),
                        '\r' => out.push_str("\\r"),
                        '\t' => out.push_str("\\t"),
                        c if (c as u32) < 32 => {
                            // octal
                            out.push('\\');
                            out.push_str(&format!("{:03o}", c as u32));
                        }
                        _ => out.push(c),
                    }
                }
                out.push(')');
            }
        }
        EngineDataValue::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        EngineDataValue::Null => out.push_str("null"),
        EngineDataValue::Number(n) => {
            if n.is_finite() {
                // Prefer integer form when exact
                if n.fract() == 0.0 && *n >= i64::MIN as f64 && *n <= i64::MAX as f64 {
                    out.push_str(&format!("{}", *n as i64));
                } else {
                    out.push_str(&format!("{n}"));
                }
            } else {
                out.push('0');
            }
        }
        EngineDataValue::Opaque(o) => out.push_str(o),
    }
}

/// Companion flag stored on the layer: text must be re-composed by Photoshop.
#[must_use]
pub fn invalidate_text_layer_flag() -> bool {
    true
}

/// Apply invalidate to a value tree: drop Rendered*, keep font names.
#[must_use]
pub fn invalidate_engine_data(value: &EngineDataValue) -> (EngineDataValue, bool) {
    let written = write_engine_data(
        value,
        &WriteEngineDataOptions {
            invalidate_rendered: true,
            ..Default::default()
        },
    );
    let parsed = super::read::parse_engine_data(&written);
    (parsed, invalidate_text_layer_flag())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::psd::engine_data::read::{collect_font_names, parse_engine_data};
    use std::collections::BTreeMap;

    #[test]
    fn roundtrip_simple() {
        let mut m = BTreeMap::new();
        m.insert("A".into(), EngineDataValue::Number(2.0));
        let s = write_engine_data(
            &EngineDataValue::Dict(m),
            &WriteEngineDataOptions::default(),
        );
        let back = parse_engine_data(&s);
        assert!(matches!(back, EngineDataValue::Dict(_)));
    }

    #[test]
    fn drops_rendered_when_invalidate() {
        let mut m = BTreeMap::new();
        m.insert("Rendered".into(), EngineDataValue::String("bits".into()));
        m.insert("Font".into(), EngineDataValue::Name("/Arial".into()));
        let s = write_engine_data(
            &EngineDataValue::Dict(m),
            &WriteEngineDataOptions {
                invalidate_rendered: true,
                ..Default::default()
            },
        );
        assert!(!s.contains("bits"));
        assert!(s.contains("Font"));
    }

    #[test]
    fn invalidate_preserves_font_name() {
        let src = parse_engine_data(
            "<< /Editor << /Text (Hello) >> /Rendered (STALE) /Font /MissingFontXYZ >>",
        );
        let (out, flag) = invalidate_engine_data(&src);
        assert!(flag);
        let mut fonts = Vec::new();
        collect_font_names(&out, &mut fonts);
        assert!(fonts.iter().any(|f| f.contains("MissingFontXYZ")));
        let s = write_engine_data(&out, &WriteEngineDataOptions::default());
        assert!(!s.contains("STALE"));
    }

    #[test]
    fn escapes_specials_roundtrip() {
        let mut m = BTreeMap::new();
        m.insert("T".into(), EngineDataValue::String("a)b(c\\d".into()));
        let s = write_engine_data(
            &EngineDataValue::Dict(m),
            &WriteEngineDataOptions::default(),
        );
        let back = parse_engine_data(&s);
        match back {
            EngineDataValue::Dict(mm) => {
                assert!(matches!(mm.get("T"), Some(EngineDataValue::String(x)) if x == "a)b(c\\d"));
            }
            _ => panic!("dict"),
        }
    }

    #[test]
    fn null_bool_roundtrip() {
        let v = EngineDataValue::Array(vec![
            EngineDataValue::Null,
            EngineDataValue::Bool(false),
            EngineDataValue::Number(0.0),
        ]);
        let s = write_engine_data(&v, &WriteEngineDataOptions::default());
        let back = parse_engine_data(&s);
        assert!(matches!(back, EngineDataValue::Array(a) if a.len() == 3));
    }
}
