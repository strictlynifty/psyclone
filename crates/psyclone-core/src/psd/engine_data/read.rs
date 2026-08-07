//! EngineData reader — **P4-11**.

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
    Bool(bool),
    Number(f64),
    /// Unparsed tail / unknown token — preserved for round-trip.
    Opaque(String),
}

/// Parse a minimal subset of EngineData-like token stream.
/// Format sketch: `<< /Key value >>`  `[ ... ]`  `(string)`  `true`/`false` numbers.
///
/// Adversarial: never panics on malformed input; returns Opaque leftovers.
pub fn parse_engine_data(input: &str) -> EngineDataValue {
    let mut p = Parser {
        s: input,
        i: 0,
    };
    p.skip_ws();
    p.parse_value().unwrap_or_else(|| EngineDataValue::Opaque(input.to_string()))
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
                // comment to EOL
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
        if self.starts_with("<<") {
            return self.parse_dict();
        }
        if self.starts_with("[") {
            return self.parse_array();
        }
        if self.starts_with("(") {
            return self.parse_string();
        }
        if self.starts_with("true") {
            self.bump(4);
            return Some(EngineDataValue::Bool(true));
        }
        if self.starts_with("false") {
            self.bump(5);
            return Some(EngineDataValue::Bool(false));
        }
        // number
        let start = self.i;
        let mut saw = false;
        while let Some(c) = self.peek() {
            if c.is_ascii_digit() || c == '.' || c == '-' || c == '+' || c == 'e' || c == 'E' {
                saw = true;
                self.bump(c.len_utf8());
            } else {
                break;
            }
        }
        if saw {
            if let Ok(n) = self.s[start..self.i].parse::<f64>() {
                return Some(EngineDataValue::Number(n));
            }
        }
        // name token /Key
        if self.starts_with("/") {
            let start = self.i;
            self.bump(1);
            while let Some(c) = self.peek() {
                if c.is_whitespace() || c == '/' || c == '[' || c == ']' || c == '<' || c == '>' {
                    break;
                }
                self.bump(c.len_utf8());
            }
            return Some(EngineDataValue::String(self.s[start..self.i].to_string()));
        }
        None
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
                // unclosed — return what we have
                break;
            }
            let key = match self.parse_value() {
                Some(EngineDataValue::String(k)) => k.trim_start_matches('/').to_string(),
                _ => break,
            };
            self.skip_ws();
            let val = self.parse_value().unwrap_or(EngineDataValue::Opaque(String::new()));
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
        while let Some(c) = self.peek() {
            if c == ')' {
                self.bump(1);
                break;
            }
            if c == '\\' {
                self.bump(1);
                if let Some(n) = self.peek() {
                    // escape
                    out.push(match n {
                        'n' => '\n',
                        'r' => '\r',
                        't' => '\t',
                        '(' => '(',
                        ')' => ')',
                        '\\' => '\\',
                        other => other,
                    });
                    self.bump(n.len_utf8());
                }
            } else {
                out.push(c);
                self.bump(c.len_utf8());
            }
        }
        Some(EngineDataValue::String(out))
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
    fn malformed_is_opaque_or_partial() {
        let v = parse_engine_data("<<<not closed");
        // must not panic
        let _ = v;
    }
}