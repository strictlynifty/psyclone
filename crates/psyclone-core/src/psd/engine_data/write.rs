//! EngineData writer + invalidate — **P4-12**.
//! **Do not regenerate Rendered bitmaps.**

#![allow(missing_docs)]

use super::read::EngineDataValue;

#[derive(Debug, Clone, Default)]
pub struct WriteEngineDataOptions {
    /// When true, emit `/Rendered` absent and set invalidate marker in companion flag.
    pub invalidate_rendered: bool,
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
                if opts.invalidate_rendered && (k == "Rendered" || k == "RenderedData") {
                    continue; // drop rendered payload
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
        EngineDataValue::String(s) => {
            if s.starts_with('/') {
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
                        _ => out.push(c),
                    }
                }
                out.push(')');
            }
        }
        EngineDataValue::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        EngineDataValue::Number(n) => {
            // Adversarial: avoid -0 / inf
            if n.is_finite() {
                out.push_str(&format!("{n}"));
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

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::psd::engine_data::read::parse_engine_data;
    use std::collections::BTreeMap;

    #[test]
    fn roundtrip_simple() {
        let mut m = BTreeMap::new();
        m.insert("A".into(), EngineDataValue::Number(2.0));
        let s = write_engine_data(&EngineDataValue::Dict(m), &WriteEngineDataOptions::default());
        let back = parse_engine_data(&s);
        assert!(matches!(back, EngineDataValue::Dict(_)));
    }

    #[test]
    fn drops_rendered_when_invalidate() {
        let mut m = BTreeMap::new();
        m.insert("Rendered".into(), EngineDataValue::String("bits".into()));
        m.insert("Font".into(), EngineDataValue::String("/Arial".into()));
        let s = write_engine_data(
            &EngineDataValue::Dict(m),
            &WriteEngineDataOptions {
                invalidate_rendered: true,
            },
        );
        assert!(!s.contains("bits"));
        assert!(s.contains("Font"));
    }
}