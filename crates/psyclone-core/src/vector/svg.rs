//! Minimal SVG path extract — **P6-12**. Geometry only (no resvg dep until ADR-025).
//! Does **not** rasterise — returns polyline approximations for shape layers.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use super::path::{Anchor, Path, Subpath};

/// Very small SVG path `d` parser: M/L/Z only (absolute).
pub fn parse_svg_path_d(d: &str) -> Path {
    let mut sub = Subpath {
        anchors: vec![],
        closed: false,
    };
    let tokens = tokenize(d);
    let mut i = 0;
    while i < tokens.len() {
        let t = tokens[i].as_str();
        if matches!(t, "Z" | "z") {
            sub.closed = true;
            i += 1;
            continue;
        }
        if matches!(t, "M" | "m" | "L" | "l")
            && i + 2 < tokens.len()
            && let (Ok(x), Ok(y)) = (tokens[i + 1].parse::<f32>(), tokens[i + 2].parse::<f32>())
        {
            sub.anchors.push(Anchor::corner(x, y));
            i += 3;
            continue;
        }
        i += 1;
    }
    if sub.anchors.is_empty() {
        Path::default()
    } else {
        Path::from_subpath(sub)
    }
}

fn tokenize(d: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for c in d.chars() {
        if c.is_ascii_alphabetic() {
            if !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
            out.push(c.to_string());
        } else if c == ',' || c.is_whitespace() {
            if !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
        } else {
            cur.push(c);
        }
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

/// Export a rectangle as SVG path data (shape → SVG).
#[must_use]
pub fn rect_to_svg_d(x: f32, y: f32, w: f32, h: f32) -> String {
    format!("M {x} {y} L {} {y} L {} {} L {x} {} Z", x + w, x + w, y + h, y + h)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn parse_triangle() {
        let p = parse_svg_path_d("M 0 0 L 10 0 L 5 8 Z");
        assert!(!p.subpaths.is_empty());
        assert!(p.subpaths[0].closed);
        assert!(p.subpaths[0].anchors.len() >= 3);
    }

    #[test]
    fn rect_export() {
        let d = rect_to_svg_d(1.0, 2.0, 3.0, 4.0);
        assert!(d.starts_with('M'));
        assert!(d.contains('Z'));
    }
}
