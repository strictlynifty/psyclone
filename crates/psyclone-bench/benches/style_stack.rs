//! Style stack bench — **P3 exit #11** / `09` style-stack case.
//!
//! Measures applying all ten effect kinds (and multi-instance stacks) to a 256² disc.
//! Not a hard CI gate until recorded on the reference runner (08 B.4.6).

use std::hint::black_box;
use std::time::Instant;

use criterion::{criterion_group, criterion_main, Criterion};
use psyclone_core::document::BlendMode;
use psyclone_core::style::{
    apply_layer_style_rgba8, disc_rgba, style_fidelity_cases, ColorOverlayParams, DropShadowParams,
    EffectCommon, GlobalLight, GlowParams, LayerStyle, OuterGlowParams, StrokeParams,
};

fn style_with_ten_effects() -> LayerStyle {
    LayerStyle {
        enabled: true,
        scale: 100.0,
        drop_shadow: vec![DropShadowParams::default()],
        inner_shadow: vec![Default::default()],
        outer_glow: Some(OuterGlowParams {
            base: GlowParams::default(),
            spread: 0.0,
        }),
        inner_glow: Some(Default::default()),
        satin: Some(Default::default()),
        color_overlay: vec![ColorOverlayParams {
            common: EffectCommon {
                enabled: true,
                blend_mode: BlendMode::NORMAL,
                opacity: 64,
            },
            color: [255, 0, 0],
        }],
        gradient_overlay: vec![Default::default()],
        pattern_overlay: Some(Default::default()),
        stroke: vec![StrokeParams::default()],
        bevel_emboss: Some(Default::default()),
    }
}

fn bench_style_stack(c: &mut Criterion) {
    let light = GlobalLight::default();
    let style = style_with_ten_effects();
    let w = 256u32;
    let h = 256u32;
    c.bench_function("style-stack/ten-effects/256", |b| {
        b.iter(|| {
            let mut rgba = disc_rgba(w, h);
            apply_layer_style_rgba8(&mut rgba, w, h, &style, light);
            black_box(rgba[0]);
        });
    });

    // Multi-layer simulation: 20 layers × 10 effects (exit #11 shape).
    c.bench_function("style-stack/20-layers-ten-effects/128", |b| {
        let sw = 128u32;
        let sh = 128u32;
        b.iter(|| {
            for _ in 0..20 {
                let mut rgba = disc_rgba(sw, sh);
                apply_layer_style_rgba8(&mut rgba, sw, sh, &style, light);
                black_box(rgba[0]);
            }
        });
    });

    // 40-case fidelity suite wall time (not criterion-stable; smoke).
    c.bench_function("style-fidelity/40-case/64", |b| {
        b.iter(|| {
            let cases = style_fidelity_cases();
            for case in &cases {
                let mut rgba = disc_rgba(64, 64);
                apply_layer_style_rgba8(&mut rgba, 64, 64, &case.style, light);
                black_box(rgba.len());
            }
        });
    });
}

/// Interactive budget micro-check (60 disc composites) for exit #3 scaffolding.
#[allow(dead_code)]
fn interactive_60_layer_smoke() -> f64 {
    let light = GlobalLight::default();
    let style = style_with_ten_effects();
    let t0 = Instant::now();
    for _ in 0..60 {
        let mut rgba = disc_rgba(64, 64);
        apply_layer_style_rgba8(&mut rgba, 64, 64, &style, light);
        black_box(rgba[0]);
    }
    t0.elapsed().as_secs_f64() * 1000.0
}

criterion_group!(benches, bench_style_stack);
criterion_main!(benches);
