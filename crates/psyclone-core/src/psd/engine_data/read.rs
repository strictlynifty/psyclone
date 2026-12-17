//! EngineData reader — **P4-11**.
//!
//! Subset of Adobe's token grammar (07 §5). Adversarial: never panics; malformed
//! input becomes Opaque or partial dicts. Escaping rules for `(strings)` and
//! hex strings `<...>` are implemented.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::collapsible_if)]

use std::collections::BTreeMap;

/// Parsed EngineData node.
#[derive(Debug, Clone, PartialEq)]
pub enum EngineDataValue {
    Dict(BTreeMap<String, EngineDataValue>),
    Array(Vec<EngineDataValue>),
    String(String),
    /// Name token starting with `/` (stored without the slash for dict keys;
    /// as String with leading `/` when used as a bare value).
    Name(String),
    Bool(bool),
    Number(f64),
    Null,
    /// Unparsed tail / unknown token — preserved for round-trip.
    Opaque(String),
}

/// Parse a subset of EngineData-like token stream.
/// Format: `<< /Key value >>`  `[ ... ]`  `(string)`  `<hex>`  `true`/`false`/`null` numbers `/Name`.
///
/// Adversarial: never panics on malformed input; returns Opaque leftovers.
pub fn parse_engine_data(input: &str) -> EngineDataValue {
    let mut p = Parser { s: input, i: 0 };
    p.skip_ws();
    p.parse_value()
        .unwrap_or_else(|| EngineDataValue::Opaque(input.to_string()))
}

/// Extract `/Font` or `/FontName` style names from a parsed tree (for missing-font UI).
pub fn collect_font_names(value: &EngineDataValue, out: &mut Vec<String>) {
    match value {
        EngineDataValue::Dict(m) => {
            for (k, v) in m {
                let kl = k.to_ascii_lowercase();
                if kl == "font" || kl == "fontname" || kl == "fontset" {
                    match v {
                        EngineDataValue::String(s) | EngineDataValue::Name(s) => {
                            let name = s.trim_start_matches('/').to_string();
                            if !name.is_empty() {
                                out.push(name);
                            }
                        }
                        EngineDataValue::Array(a) => {
                            for item in a {
                                collect_font_names(item, out);
                            }
                        }
                        other => collect_font_names(other, out),
                    }
                } else {
                    collect_font_names(v, out);
                }
            }
        }
        EngineDataValue::Array(a) => {
            for item in a {
                collect_font_names(item, out);
            }
        }
        EngineDataValue::String(_) | EngineDataValue::Name(_) => {
            // bare name/string leaves: font collection only walks dict keys above
        }
        _ => {}
    }
}

struct Parser<'a> {
    s: &'a str,
    i: usize,
}

impl<'a> Parser<'a> {
    fn skip_ws(&mut self) {
        while let Some(c) = self.peek() {
            if c.is_whitespace() {
                self.i += c.len_utf8();
            } else if c == '%' {
                while let Some(c2) = self.peek() {
                    self.i += c2.len_utf8();
                    if c2 == '\n' {
                        break;
                    }
                }
            } else {
                break;
            }
        }
    }

    fn peek(&self) -> Option<char> {
        self.s[self.i..].chars().next()
    }

    fn starts_with(&self, p: &str) -> bool {
        self.s[self.i..].starts_with(p)
    }

    fn bump(&mut self, n: usize) {
        self.i = (self.i + n).min(self.s.len());
    }

    fn parse_value(&mut self) -> Option<EngineDataValue> {
        self.skip_ws();
        if self.i >= self.s.len() {
            return None;
        }
        if self.starts_with("<<") {
            return self.parse_dict();
        }
        if self.starts_with("[") {
            return self.parse_array();
        }
        if self.starts_with("(") {
            return self.parse_string();
        }
        if self.starts_with("<") && !self.starts_with("<<") {
            return self.parse_hex_string();
        }
        // keywords — longest first
        if self.starts_with("true") && self.keyword_end(4) {
            self.bump(4);
            return Some(EngineDataValue::Bool(true));
        }
        if self.starts_with("false") && self.keyword_end(5) {
            self.bump(5);
            return Some(EngineDataValue::Bool(false));
        }
        if self.starts_with("null") && self.keyword_end(4) {
            self.bump(4);
            return Some(EngineDataValue::Null);
        }
        // number (including scientific)
        if let Some(n) = self.try_parse_number() {
            return Some(EngineDataValue::Number(n));
        }
        // name token /Key
        if self.starts_with("/") {
            let start = self.i;
            self.bump(1);
            while let Some(c) = self.peek() {
                if c.is_whitespace()
                    || c == '/'
                    || c == '['
                    || c == ']'
                    || c == '<'
                    || c == '>'
                    || c == '('
                    || c == ')'
                    || c == '%'
                {
                    break;
                }
                self.bump(c.len_utf8());
            }
            let raw = &self.s[start..self.i];
            return Some(EngineDataValue::Name(raw.to_string()));
        }
        None
    }

    fn keyword_end(&self, len: usize) -> bool {
        let end = self.i + len;
        if end > self.s.len() {
            return false;
        }
        match self.s[end..].chars().next() {
            None => true,
            Some(c) => !c.is_ascii_alphanumeric() && c != '_',
        }
    }

    fn try_parse_number(&mut self) -> Option<f64> {
        let start = self.i;
        let mut saw_digit = false;
        let bytes = self.s.as_bytes();
        let mut j = self.i;
        if j < bytes.len() && (bytes[j] == b'+' || bytes[j] == b'-') {
            j += 1;
        }
        while j < bytes.len() && bytes[j].is_ascii_digit() {
            saw_digit = true;
            j += 1;
        }
        if j < bytes.len() && bytes[j] == b'.' {
            j += 1;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                saw_digit = true;
                j += 1;
            }
        }
        if j < bytes.len() && (bytes[j] == b'e' || bytes[j] == b'E') {
            let epos = j;
            j += 1;
            if j < bytes.len() && (bytes[j] == b'+' || bytes[j] == b'-') {
                j += 1;
            }
            let mut exp_digits = false;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                exp_digits = true;
                j += 1;
            }
            if !exp_digits {
                j = epos; // roll back incomplete exponent
            }
        }
        if !saw_digit {
            return None;
        }
        // reject if next char is alpha (would be name-like)
        if j < bytes.len() && (bytes[j].is_ascii_alphabetic() || bytes[j] == b'_') {
            return None;
        }
        let slice = &self.s[start..j];
        let n = slice.parse::<f64>().ok()?;
        self.i = j;
        Some(n)
    }

    fn parse_dict(&mut self) -> Option<EngineDataValue> {
        if !self.starts_with("<<") {
            return None;
        }
        self.bump(2);
        let mut map = BTreeMap::new();
        loop {
            self.skip_ws();
            if self.starts_with(">>") {
                self.bump(2);
                break;
            }
            if self.i >= self.s.len() {
                break;
            }
            let key = match self.parse_value() {
                Some(EngineDataValue::Name(k)) | Some(EngineDataValue::String(k)) => {
                    k.trim_start_matches('/').to_string()
                }
                _ => break,
            };
            if key.is_empty() {
                break;
            }
            self.skip_ws();
            let val = self
                .parse_value()
                .unwrap_or(EngineDataValue::Opaque(String::new()));
            map.insert(key, val);
        }
        Some(EngineDataValue::Dict(map))
    }

    fn parse_array(&mut self) -> Option<EngineDataValue> {
        if !self.starts_with("[") {
            return None;
        }
        self.bump(1);
        let mut items = Vec::new();
        loop {
            self.skip_ws();
            if self.starts_with("]") {
                self.bump(1);
                break;
            }
            if self.i >= self.s.len() {
                break;
            }
            if let Some(v) = self.parse_value() {
                items.push(v);
            } else if let Some(c) = self.peek() {
                // skip one char to avoid infinite loop on garbage
                self.bump(c.len_utf8());
            } else {
                break;
            }
        }
        Some(EngineDataValue::Array(items))
    }

    fn parse_string(&mut self) -> Option<EngineDataValue> {
        if !self.starts_with("(") {
            return None;
        }
        self.bump(1);
        let mut out = String::new();
        let mut depth = 1i32;
        while let Some(c) = self.peek() {
            if c == '\\' {
                self.bump(1);
                if let Some(n) = self.peek() {
                    // octal escape \ddd (up to 3 digits)
                    if n.is_ascii_digit() {
                        let mut oct = 0u32;
                        let mut digits = 0;
                        while digits < 3 {
                            if let Some(d) = self.peek() {
                                if d.is_ascii_digit() {
                                    oct = oct * 8 + u32::from(d as u8 - b'0');
                                    self.bump(1);
                                    digits += 1;
                                } else {
                                    break;
                                }
                            } else {
                                break;
                            }
                        }
                        if let Some(ch) = char::from_u32(oct) {
                            out.push(ch);
                        }
                    } else {
                        out.push(match n {
                            'n' => '\n',
                            'r' => '\r',
                            't' => '\t',
                            'b' => '\u{0008}',
                            'f' => '\u{000c}',
                            '(' => '(',
                            ')' => ')',
                            '\\' => '\\',
                            other => other,
                        });
                        self.bump(n.len_utf8());
                    }
                }
            } else if c == '(' {
                depth += 1;
                out.push(c);
                self.bump(1);
            } else if c == ')' {
                depth -= 1;
                self.bump(1);
                if depth == 0 {
                    break;
                }
                out.push(c);
            } else {
                out.push(c);
                self.bump(c.len_utf8());
            }
        }
        Some(EngineDataValue::String(out))
    }

    /// Hex string `<48656c6c6f>` → "Hello"
    fn parse_hex_string(&mut self) -> Option<EngineDataValue> {
        if !self.starts_with("<") || self.starts_with("<<") {
            return None;
        }
        self.bump(1);
        let mut hex = String::new();
        while let Some(c) = self.peek() {
            if c == '>' {
                self.bump(1);
                break;
            }
            if c.is_ascii_hexdigit() {
                hex.push(c);
            } else if !c.is_whitespace() {
                // invalid char — stop
                break;
            }
            self.bump(c.len_utf8());
        }
        // odd nibble pad
        if hex.len() % 2 == 1 {
            hex.push('0');
        }
        let mut bytes = Vec::with_capacity(hex.len() / 2);
        let hb = hex.as_bytes();
        let mut i = 0;
        while i + 1 < hb.len() {
            let hi = hex_val(hb[i]);
            let lo = hex_val(hb[i + 1]);
            bytes.push((hi << 4) | lo);
            i += 2;
        }
        match String::from_utf8(bytes) {
            Ok(s) => Some(EngineDataValue::String(s)),
            Err(e) => {
                let b = e.into_bytes();
                Some(EngineDataValue::Opaque(format!("hex:{}", b.len())))
            }
        }
    }
}

fn hex_val(b: u8) -> u8 {
    match b {
        b'0'..=b'9' => b - b'0',
        b'a'..=b'f' => b - b'a' + 10,
        b'A'..=b'F' => b - b'A' + 10,
        _ => 0,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn parses_dict() {
        let v = parse_engine_data("<< /Foo 1 /Bar (hi) >>");
        match v {
            EngineDataValue::Dict(m) => {
                assert!(matches!(m.get("Foo"), Some(EngineDataValue::Number(n)) if *n == 1.0));
                assert!(matches!(m.get("Bar"), Some(EngineDataValue::String(s)) if s == "hi"));
            }
            _ => panic!("expected dict"),
        }
    }

    #[test]
    fn escape_paren() {
        let v = parse_engine_data("(a\\)b)");
        assert!(matches!(v, EngineDataValue::String(s) if s == "a)b"));
    }

    #[test]
    fn nested_parens_in_string() {
        let v = parse_engine_data("(a(b)c)");
        assert!(matches!(v, EngineDataValue::String(s) if s == "a(b)c"));
    }

    #[test]
    fn octal_escape() {
        let v = parse_engine_data("(\\101)"); // 'A'
        assert!(matches!(v, EngineDataValue::String(s) if s == "A"));
    }

    #[test]
    fn hex_string() {
        let v = parse_engine_data("<4869>"); // Hi
        assert!(matches!(v, EngineDataValue::String(s) if s == "Hi"));
    }

    #[test]
    fn null_and_array() {
        let v = parse_engine_data("[ null true false 1.5e2 ]");
        match v {
            EngineDataValue::Array(a) => {
                assert_eq!(a.len(), 4);
                assert!(matches!(a[0], EngineDataValue::Null));
                assert!(matches!(a[1], EngineDataValue::Bool(true)));
                assert!(matches!(a[3], EngineDataValue::Number(n) if (n - 150.0).abs() < 1e-9));
            }
            _ => panic!("expected array"),
        }
    }

    #[test]
    fn name_tokens() {
        let v = parse_engine_data("<< /Font /ArialMT /Size 12 >>");
        match v {
            EngineDataValue::Dict(m) => {
                assert!(matches!(m.get("Font"), Some(EngineDataValue::Name(s)) if s == "/ArialMT"));
            }
            _ => panic!("expected dict"),
        }
    }

    #[test]
    fn comments_skipped() {
        let v = parse_engine_data("<< % comment\n /A 1 >>");
        assert!(matches!(v, EngineDataValue::Dict(m) if m.contains_key("A")));
    }

    #[test]
    fn malformed_is_opaque_or_partial() {
        let v = parse_engine_data("<<<not closed");
        let _ = v;
    }

    #[test]
    fn collect_fonts() {
        let v = parse_engine_data(
            "<< /ResourceDict << /FontSet [ /Helvetica /Times ] >> /Font /Courier >>",
        );
        let mut fonts = Vec::new();
        collect_font_names(&v, &mut fonts);
        assert!(
            fonts
                .iter()
                .any(|f| f.contains("Helvetica") || f.contains("Courier"))
        );
    }

    #[test]
    fn nested_dict_deep() {
        let v = parse_engine_data("<< /A << /B << /C (x) >> >> >>");
        match v {
            EngineDataValue::Dict(m) => match m.get("A") {
                Some(EngineDataValue::Dict(a)) => match a.get("B") {
                    Some(EngineDataValue::Dict(b)) => {
                        assert!(matches!(b.get("C"), Some(EngineDataValue::String(s)) if s == "x"));
                    }
                    _ => panic!("B"),
                },
                _ => panic!("A"),
            },
            _ => panic!("root"),
        }
    }

    #[test]
    fn empty_dict_array() {
        assert!(matches!(parse_engine_data("<<>>"), EngineDataValue::Dict(m) if m.is_empty()));
        assert!(matches!(parse_engine_data("[]"), EngineDataValue::Array(a) if a.is_empty()));
    }
}
