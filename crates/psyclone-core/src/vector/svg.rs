//! SVG path extract / emit — **P6-12**. Geometry only (no `resvg` until ADR-025).
//! Does **not** rasterise — returns path data for shape layers.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::cast_possible_truncation)]

use super::path::{Anchor, Path, Subpath};

/// Parse SVG path `d` into [`Path`].
///
/// Supported commands (absolute + relative): **M/L/H/V/C/Q/S/T/Z**.
/// Unsupported commands (A arcs, etc.) are skipped adversarially (no panic).
/// Multiple `M` start new subpaths.
#[must_use]
pub fn parse_svg_path_d(d: &str) -> Path {
    let tokens = tokenize(d);
    let mut path = Path::default();
    let mut anchors: Vec<Anchor> = Vec::new();
    let mut closed = false;
    let mut cx = 0.0f32;
    let mut cy = 0.0f32;
    let mut start_x = 0.0f32;
    let mut start_y = 0.0f32;
    // Last cubic control for S/s smooth; last quadratic for T/t.
    let mut last_c2: Option<[f32; 2]> = None;
    let mut last_q: Option<[f32; 2]> = None;
    let mut i = 0usize;

    let flush = |anchors: &mut Vec<Anchor>, closed: &mut bool, path: &mut Path| {
        if !anchors.is_empty() {
            path.subpaths.push(Subpath {
                anchors: std::mem::take(anchors),
                closed: *closed,
            });
        }
        *closed = false;
    };

    while i < tokens.len() {
        let cmd = tokens[i].as_str();
        // Bare numbers continue previous command (SVG implicit).
        let (cmd_ch, rel, advance_cmd) =
            if cmd.len() == 1 && cmd.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) {
                let c = cmd.chars().next().unwrap_or('L');
                (c.to_ascii_uppercase(), c.is_ascii_lowercase(), true)
            } else {
                // Implicit L/l after M — treat as L absolute if we cannot know; use last.
                ('L', false, false)
            };
        if advance_cmd {
            i += 1;
        }

        match cmd_ch {
            'M' => {
                flush(&mut anchors, &mut closed, &mut path);
                last_c2 = None;
                last_q = None;
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                cx = x;
                cy = y;
                start_x = x;
                start_y = y;
                anchors.push(Anchor::corner(x, y));
                // Subsequent pairs are implicit LineTo
                while let Some((x, y)) = peek_pair(&tokens, i) {
                    if is_cmd(&tokens[i]) {
                        break;
                    }
                    i += 2;
                    let (x, y) = if rel { (cx + x, cy + y) } else { (x, y) };
                    cx = x;
                    cy = y;
                    anchors.push(Anchor::corner(x, y));
                }
            }
            'L' => {
                last_c2 = None;
                last_q = None;
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                cx = x;
                cy = y;
                anchors.push(Anchor::corner(x, y));
            }
            'H' => {
                last_c2 = None;
                last_q = None;
                let Some(x) = read_one(&tokens, &mut i) else {
                    break;
                };
                let x = if rel { cx + x } else { x };
                cx = x;
                anchors.push(Anchor::corner(cx, cy));
            }
            'V' => {
                last_c2 = None;
                last_q = None;
                let Some(y) = read_one(&tokens, &mut i) else {
                    break;
                };
                let y = if rel { cy + y } else { y };
                cy = y;
                anchors.push(Anchor::corner(cx, cy));
            }
            'C' => {
                last_q = None;
                let Some((x1, y1)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                let Some((x2, y2)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                // Patch previous anchor's handle_out and new anchor's handle_in.
                if let Some(prev) = anchors.last_mut() {
                    prev.handle_out = [x1, y1];
                }
                let a = Anchor::smooth(x, y, [x2, y2], [x, y]);
                anchors.push(a);
                last_c2 = Some([x2, y2]);
                cx = x;
                cy = y;
            }
            'S' => {
                last_q = None;
                // Reflect last C control about current point.
                let (x1, y1) = match last_c2 {
                    Some([lx, ly]) => (2.0 * cx - lx, 2.0 * cy - ly),
                    None => (cx, cy),
                };
                let Some((x2, y2)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                if let Some(prev) = anchors.last_mut() {
                    prev.handle_out = [x1, y1];
                }
                anchors.push(Anchor::smooth(x, y, [x2, y2], [x, y]));
                last_c2 = Some([x2, y2]);
                cx = x;
                cy = y;
            }
            'Q' => {
                last_c2 = None;
                let Some((qx, qy)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                // Elevate quadratic → cubic handles.
                let c1x = cx + (2.0 / 3.0) * (qx - cx);
                let c1y = cy + (2.0 / 3.0) * (qy - cy);
                let c2x = x + (2.0 / 3.0) * (qx - x);
                let c2y = y + (2.0 / 3.0) * (qy - y);
                if let Some(prev) = anchors.last_mut() {
                    prev.handle_out = [c1x, c1y];
                }
                anchors.push(Anchor::smooth(x, y, [c2x, c2y], [x, y]));
                last_q = Some([qx, qy]);
                cx = x;
                cy = y;
            }
            'T' => {
                last_c2 = None;
                let (qx, qy) = match last_q {
                    Some([lx, ly]) => (2.0 * cx - lx, 2.0 * cy - ly),
                    None => (cx, cy),
                };
                let Some((x, y)) = read_pair(&tokens, &mut i, rel, cx, cy) else {
                    break;
                };
                let c1x = cx + (2.0 / 3.0) * (qx - cx);
                let c1y = cy + (2.0 / 3.0) * (qy - cy);
                let c2x = x + (2.0 / 3.0) * (qx - x);
                let c2y = y + (2.0 / 3.0) * (qy - y);
                if let Some(prev) = anchors.last_mut() {
                    prev.handle_out = [c1x, c1y];
                }
                anchors.push(Anchor::smooth(x, y, [c2x, c2y], [x, y]));
                last_q = Some([qx, qy]);
                cx = x;
                cy = y;
            }
            'Z' => {
                closed = true;
                last_c2 = None;
                last_q = None;
                cx = start_x;
                cy = start_y;
                flush(&mut anchors, &mut closed, &mut path);
            }
            // Arcs and unknowns: skip one token already consumed; drop numeric args loosely.
            'A' => {
                last_c2 = None;
                last_q = None;
                // rx ry xrot large sweep x y  → 7 numbers
                for _ in 0..7 {
                    if i < tokens.len() && !is_cmd(&tokens[i]) {
                        i += 1;
                    }
                }
            }
            _ => {
                // Unknown letter already advanced; skip stray numbers.
                while i < tokens.len() && !is_cmd(&tokens[i]) {
                    i += 1;
                }
            }
        }
    }
    flush(&mut anchors, &mut closed, &mut path);
    path
}

fn is_cmd(t: &str) -> bool {
    t.len() == 1 && t.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
}

fn read_one(tokens: &[String], i: &mut usize) -> Option<f32> {
    if *i >= tokens.len() || is_cmd(&tokens[*i]) {
        return None;
    }
    let v = tokens[*i].parse::<f32>().ok()?;
    *i += 1;
    Some(v)
}

fn peek_pair(tokens: &[String], i: usize) -> Option<(f32, f32)> {
    if i + 1 >= tokens.len() || is_cmd(&tokens[i]) {
        return None;
    }
    let x = tokens[i].parse::<f32>().ok()?;
    let y = tokens[i + 1].parse::<f32>().ok()?;
    Some((x, y))
}

fn read_pair(tokens: &[String], i: &mut usize, rel: bool, cx: f32, cy: f32) -> Option<(f32, f32)> {
    let (x, y) = peek_pair(tokens, *i)?;
    *i += 2;
    if rel {
        Some((cx + x, cy + y))
    } else {
        Some((x, y))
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
        } else if c == '-' || c == '+' {
            // Number sign: if cur non-empty and not exponent, split.
            if !cur.is_empty() && !cur.ends_with('e') && !cur.ends_with('E') {
                out.push(std::mem::take(&mut cur));
            }
            cur.push(c);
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
    format!(
        "M {x} {y} L {} {y} L {} {} L {x} {} Z",
        x + w,
        x + w,
        y + h,
        y + h
    )
}

/// Emit path data from anchors (absolute M/L/C/Z only).
#[must_use]
pub fn path_to_svg_d(path: &Path) -> String {
    let mut s = String::new();
    for sp in &path.subpaths {
        if sp.anchors.is_empty() {
            continue;
        }
        for (idx, a) in sp.anchors.iter().enumerate() {
            if idx == 0 {
                s.push_str(&format!("M {} {}", a.point[0], a.point[1]));
            } else {
                let prev = &sp.anchors[idx - 1];
                let has_curve = prev.handle_out != prev.point || a.handle_in != a.point;
                if has_curve {
                    s.push_str(&format!(
                        " C {} {} {} {} {} {}",
                        prev.handle_out[0],
                        prev.handle_out[1],
                        a.handle_in[0],
                        a.handle_in[1],
                        a.point[0],
                        a.point[1]
                    ));
                } else {
                    s.push_str(&format!(" L {} {}", a.point[0], a.point[1]));
                }
            }
        }
        if sp.closed {
            s.push_str(" Z");
        }
        s.push(' ');
    }
    s.trim().to_string()
}

/// Extract `d` attributes from a minimal SVG document (no full XML DOM).
///
/// Adversarial: malformed input returns empty; never panics.
#[must_use]
pub fn extract_svg_path_d_list(svg: &str) -> Vec<String> {
    let mut out = Vec::new();
    let lower = svg; // attribute search case-sensitive on `d=` common form
    let bytes = lower.as_bytes();
    let mut i = 0usize;
    while i + 3 < bytes.len() {
        // Look for d=" or d='
        if (bytes[i] == b'd' || bytes[i] == b'D')
            && i > 0
            && (bytes[i - 1] == b' '
                || bytes[i - 1] == b'\n'
                || bytes[i - 1] == b'\t'
                || bytes[i - 1] == b'\r')
            && i + 1 < bytes.len()
            && bytes[i + 1] == b'='
        {
            let quote = bytes.get(i + 2).copied().unwrap_or(0);
            if quote == b'"' || quote == b'\'' {
                let start = i + 3;
                let mut j = start;
                while j < bytes.len() && bytes[j] != quote {
                    j += 1;
                }
                if j < bytes.len() {
                    if let Ok(d) = std::str::from_utf8(&bytes[start..j]) {
                        let t = d.trim();
                        if !t.is_empty() {
                            out.push(t.to_string());
                        }
                    }
                    i = j + 1;
                    continue;
                }
            }
        }
        i += 1;
    }
    out
}

/// Parse an SVG document into a single combined [`Path`] (all `d` attributes).
#[must_use]
pub fn parse_svg_document(svg: &str) -> Path {
    let mut combined = Path::default();
    for d in extract_svg_path_d_list(svg) {
        let p = parse_svg_path_d(&d);
        combined.subpaths.extend(p.subpaths);
    }
    combined
}

/// Sniff SVG by content (not extension).
#[must_use]
pub fn sniff_svg(bytes: &[u8]) -> bool {
    let n = bytes.len().min(512);
    let head = std::str::from_utf8(&bytes[..n]).unwrap_or("");
    let t = head.trim_start();
    t.starts_with("<?xml") && t.to_ascii_lowercase().contains("<svg")
        || t.to_ascii_lowercase().starts_with("<svg")
}

/// Emit a minimal SVG document wrapping path `d` strings.
#[must_use]
pub fn wrap_svg_document(width: u32, height: u32, path_d: &str) -> String {
    // Escape `#` in format as `##` so stroke colour survives.
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{width}\" height=\"{height}\" \
viewBox=\"0 0 {width} {height}\" fill=\"none\" stroke=\"##000\" stroke-width=\"1\">\n\
  <path d=\"{path_d}\"/>\n\
</svg>\n"
    )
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

    #[test]
    fn relative_and_hv() {
        let p = parse_svg_path_d("M10,10 h20 v10 h-20 Z");
        assert_eq!(p.subpaths.len(), 1);
        assert!(p.subpaths[0].closed);
        assert!(p.subpaths[0].anchors.len() >= 4);
        let last = p.subpaths[0].anchors.last().unwrap().point;
        // last before close should be back near start after h-20
        assert!((last[0] - 10.0).abs() < 0.01);
    }

    #[test]
    fn cubic_and_roundtrip_d() {
        let p = parse_svg_path_d("M0 0 C 10 0 10 10 0 10 Z");
        assert_eq!(p.subpaths[0].anchors.len(), 2);
        let d = path_to_svg_d(&p);
        assert!(d.contains('C') || d.contains('c') || d.contains("C "));
        let p2 = parse_svg_path_d(&d);
        assert!(!p2.subpaths.is_empty());
    }

    #[test]
    fn quadratic_elevates() {
        let p = parse_svg_path_d("M0 0 Q 10 20 20 0");
        assert!(p.subpaths[0].anchors.len() >= 2);
        let a1 = &p.subpaths[0].anchors[1];
        assert!(!a1.is_corner());
    }

    #[test]
    fn extract_from_document() {
        let svg = r#"<svg><path d="M0 0 L10 0 L5 5 Z"/><path d='M1 1 h5'/></svg>"#;
        let list = extract_svg_path_d_list(svg);
        assert_eq!(list.len(), 2);
        let p = parse_svg_document(svg);
        assert!(p.subpaths.len() >= 2);
    }

    #[test]
    fn sniff() {
        assert!(sniff_svg(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>"));
        assert!(sniff_svg(b"<?xml version='1.0'?><svg></svg>"));
        assert!(!sniff_svg(b"\x89PNG"));
    }

    #[test]
    fn wrap_doc() {
        let s = wrap_svg_document(100, 50, "M0 0 L10 10");
        assert!(s.contains("<svg"));
        assert!(s.contains("M0 0 L10 10"));
    }

    #[test]
    fn multi_subpath_m() {
        let p = parse_svg_path_d("M0 0 L10 0 M20 20 L30 20");
        assert_eq!(p.subpaths.len(), 2);
    }

    #[test]
    fn adversarial_empty_and_garbage() {
        assert!(parse_svg_path_d("").subpaths.is_empty());
        assert!(parse_svg_path_d("!!!").subpaths.is_empty());
        assert!(extract_svg_path_d_list("not svg").is_empty());
    }
}
