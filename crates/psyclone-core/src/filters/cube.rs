//! Adobe `.cube` 3D LUT parse + trilinear apply — **P3-19**.
//!
//! Minimal subset: `TITLE`, `LUT_3D_SIZE`, domain min/max optional, then size³ RGB triples.
//! No new deps (ADR-025).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Parsed 3D LUT lattice (size × size × size RGB, R-fastest then G then B — Adobe convention).
#[derive(Debug, Clone)]
pub struct CubeLut {
    pub title: String,
    pub size: u32,
    /// Flattened RGB in 0..=1, length = size³ × 3.
    pub table: Vec<f32>,
    pub domain_min: [f32; 3],
    pub domain_max: [f32; 3],
}

/// Parse an Adobe `.cube` text file.
pub fn parse_cube(text: &str) -> Result<CubeLut, String> {
    let mut title = String::new();
    let mut size: Option<u32> = None;
    let mut domain_min = [0.0f32; 3];
    let mut domain_max = [1.0f32; 3];
    let mut table: Vec<f32> = Vec::new();

    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let upper = line.to_ascii_uppercase();
        if upper.starts_with("TITLE") {
            // TITLE "name" or TITLE name
            if let Some(q0) = line.find('"') {
                if let Some(q1) = line.rfind('"') {
                    if q1 > q0 {
                        title = line[q0 + 1..q1].to_string();
                        continue;
                    }
                }
            }
            title = line
                .split_whitespace()
                .skip(1)
                .collect::<Vec<_>>()
                .join(" ");
            continue;
        }
        if upper.starts_with("LUT_3D_SIZE") {
            let n: u32 = line
                .split_whitespace()
                .nth(1)
                .and_then(|s| s.parse().ok())
                .ok_or_else(|| "LUT_3D_SIZE missing number".to_string())?;
            if !(2..=65).contains(&n) {
                return Err(format!("LUT_3D_SIZE {n} out of range 2..=65"));
            }
            size = Some(n);
            continue;
        }
        if upper.starts_with("DOMAIN_MIN") {
            domain_min = parse_triplet(line)?;
            continue;
        }
        if upper.starts_with("DOMAIN_MAX") {
            domain_max = parse_triplet(line)?;
            continue;
        }
        if upper.starts_with("LUT_1D_SIZE") || upper.starts_with("LUT_1D") {
            return Err("1D LUTs not supported in this path".into());
        }
        // Data line: three floats
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 3 {
            let r: f32 = parts[0]
                .parse()
                .map_err(|_| format!("bad R in cube data: {}", parts[0]))?;
            let g: f32 = parts[1]
                .parse()
                .map_err(|_| format!("bad G in cube data: {}", parts[1]))?;
            let b: f32 = parts[2]
                .parse()
                .map_err(|_| format!("bad B in cube data: {}", parts[2]))?;
            table.push(r);
            table.push(g);
            table.push(b);
        }
    }

    let size = size.ok_or_else(|| "LUT_3D_SIZE missing".to_string())?;
    let expected = (size as usize).pow(3) * 3;
    if table.len() < expected {
        return Err(format!(
            "cube table short: got {} floats, need {expected}",
            table.len()
        ));
    }
    table.truncate(expected);
    Ok(CubeLut {
        title,
        size,
        table,
        domain_min,
        domain_max,
    })
}

fn parse_triplet(line: &str) -> Result<[f32; 3], String> {
    let mut it = line.split_whitespace().skip(1);
    let r: f32 = it
        .next()
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| "DOMAIN needs 3 floats".to_string())?;
    let g: f32 = it
        .next()
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| "DOMAIN needs 3 floats".to_string())?;
    let b: f32 = it
        .next()
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| "DOMAIN needs 3 floats".to_string())?;
    Ok([r, g, b])
}

#[inline]
fn sample_lattice(lut: &CubeLut, r: f32, g: f32, b: f32) -> [f32; 3] {
    let n = lut.size as i32;
    let max_i = (n - 1) as f32;
    // Map domain → lattice coords
    let map = |v: f32, lo: f32, hi: f32| -> f32 {
        if (hi - lo).abs() < 1e-8 {
            return 0.0;
        }
        ((v - lo) / (hi - lo)).clamp(0.0, 1.0) * max_i
    };
    let rf = map(r, lut.domain_min[0], lut.domain_max[0]);
    let gf = map(g, lut.domain_min[1], lut.domain_max[1]);
    let bf = map(b, lut.domain_min[2], lut.domain_max[2]);
    let r0 = rf.floor() as i32;
    let g0 = gf.floor() as i32;
    let b0 = bf.floor() as i32;
    let r1 = (r0 + 1).min(n - 1);
    let g1 = (g0 + 1).min(n - 1);
    let b1 = (b0 + 1).min(n - 1);
    let tr = rf - r0 as f32;
    let tg = gf - g0 as f32;
    let tb = bf - b0 as f32;

    let fetch = |ri: i32, gi: i32, bi: i32| -> [f32; 3] {
        // Adobe: index = ((b * size + g) * size + r) * 3
        let idx = (((bi as usize) * n as usize + gi as usize) * n as usize + ri as usize) * 3;
        [lut.table[idx], lut.table[idx + 1], lut.table[idx + 2]]
    };

    let c000 = fetch(r0, g0, b0);
    let c100 = fetch(r1, g0, b0);
    let c010 = fetch(r0, g1, b0);
    let c110 = fetch(r1, g1, b0);
    let c001 = fetch(r0, g0, b1);
    let c101 = fetch(r1, g0, b1);
    let c011 = fetch(r0, g1, b1);
    let c111 = fetch(r1, g1, b1);

    let lerp = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let mut out = [0.0f32; 3];
    for c in 0..3 {
        let c00 = lerp(c000[c], c100[c], tr);
        let c10 = lerp(c010[c], c110[c], tr);
        let c01 = lerp(c001[c], c101[c], tr);
        let c11 = lerp(c011[c], c111[c], tr);
        let c0 = lerp(c00, c10, tg);
        let c1 = lerp(c01, c11, tg);
        out[c] = lerp(c0, c1, tb).clamp(0.0, 1.0);
    }
    out
}

/// Apply cube LUT to straight RGBA8 (alpha copied).
pub fn apply_cube_rgba8(lut: &CubeLut, w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        let r = f32::from(src[o]) / 255.0;
        let g = f32::from(src[o + 1]) / 255.0;
        let b = f32::from(src[o + 2]) / 255.0;
        let out = sample_lattice(lut, r, g, b);
        dst[o] = (out[0] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (out[1] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (out[2] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
}

/// Identity size-2 cube text (unit tests / adversarial).
pub fn identity_cube_2_text() -> &'static str {
    r#"TITLE "Identity2"
LUT_3D_SIZE 2
0.0 0.0 0.0
1.0 0.0 0.0
0.0 1.0 0.0
1.0 1.0 0.0
0.0 0.0 1.0
1.0 0.0 1.0
0.0 1.0 1.0
1.0 1.0 1.0
"#
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn parse_identity_size_2() {
        let lut = parse_cube(identity_cube_2_text()).unwrap();
        assert_eq!(lut.size, 2);
        assert_eq!(lut.table.len(), 8 * 3);
        assert!(lut.title.contains("Identity"));
    }

    #[test]
    fn identity_cube_preserves_mid_gray() {
        let lut = parse_cube(identity_cube_2_text()).unwrap();
        let src = vec![128u8, 128, 128, 255];
        let mut dst = vec![0u8; 4];
        apply_cube_rgba8(&lut, 1, 1, &src, &mut dst);
        // Trilinear on identity lattice should stay near mid.
        assert!((dst[0] as i32 - 128).abs() <= 1);
        assert!((dst[1] as i32 - 128).abs() <= 1);
        assert!((dst[2] as i32 - 128).abs() <= 1);
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn rejects_missing_size() {
        assert!(parse_cube("0 0 0\n1 1 1\n").is_err());
    }

    #[test]
    fn rejects_short_table() {
        let t = "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n";
        assert!(parse_cube(t).is_err());
    }
}
