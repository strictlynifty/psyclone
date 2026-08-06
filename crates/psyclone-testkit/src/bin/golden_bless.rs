//! `pnpm golden:bless` — the **only** way an `expect.png` may be written.
//!
//! Spec: [`10-Testing-Strategy.md` §5.5] step 1: "`pnpm golden:bless --case <id>`
//! refuses without `--origin`, and for `human-blessed` without an `--evidence` path
//! that exists. It writes `expect.png`, updates `meta.json`, and appends to
//! `tests/golden/CHANGELOG.md`: case id, old vs new ΔE against the *previous* golden,
//! origin, justification."
//!
//! This binary is separate from the assertion path on purpose. `10` §5.2's trap is
//! "render a scenario, look at it, think 'about right', commit it as `expect.png`" —
//! and the defence is that the two operations do not share a code path, so blessing is
//! always a deliberate act with an argument list that asks awkward questions.

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use psyclone_testkit::golden::{Case, DeltaMap, Image, Origin, current_phase};

const USAGE: &str = "\
psyclone golden:bless — write a blessed golden image (10 §5.5)

USAGE:
  pnpm golden:bless -- --case <id> --origin <origin> --from <png> [options]

REQUIRED:
  --case <id>          Case id, e.g. blend/mul--opaque--8bit
  --origin <origin>    psd-composite | reference-impl | human-blessed
  --from <path>        The PNG to bless

CONDITIONALLY REQUIRED (10 §5.2):
  --evidence <path>    Committed evidence note. MANDATORY for human-blessed.
                       Must exist on disk.
  --generator <ref>    e.g. tools/gen-golden@a3f1c92. MANDATORY for reference-impl.
  --until <phase>      e.g. phase-2. MANDATORY for human-blessed; the harness fails
                       the build once the repository passes it.

ALSO:
  --by <name>          Who blessed it.
  --why <text>         Justification, appended to tests/golden/CHANGELOG.md.

Read 10 §5.2 before using this. A golden is never blessed from our own output unless
an independent authority verified that output first, and the evidence is committed
alongside it. Regenerating a golden to make a test pass converts a correctness suite
into a tautology (CLAUDE.md §9).
";

fn main() -> ExitCode {
    match run() {
        Ok(msg) => {
            println!("{msg}");
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("golden:bless refused — {e}\n\n{USAGE}");
            ExitCode::FAILURE
        }
    }
}

struct Args {
    case: String,
    origin: Origin,
    from: PathBuf,
    evidence: Option<PathBuf>,
    generator: Option<String>,
    until: Option<String>,
    by: Option<String>,
    why: Option<String>,
}

fn parse_args() -> Result<Args, String> {
    let mut it = std::env::args().skip(1);
    let mut case = None;
    let mut origin = None;
    let mut from = None;
    let mut evidence = None;
    let mut generator = None;
    let mut until = None;
    let mut by = None;
    let mut why = None;

    while let Some(flag) = it.next() {
        let mut value = || it.next().ok_or_else(|| format!("{flag} expects a value"));
        match flag.as_str() {
            "--case" => case = Some(value()?),
            "--origin" => origin = Some(value()?),
            "--from" => from = Some(PathBuf::from(value()?)),
            "--evidence" => evidence = Some(PathBuf::from(value()?)),
            "--generator" => generator = Some(value()?),
            "--until" => until = Some(value()?),
            "--by" => by = Some(value()?),
            "--why" => why = Some(value()?),
            "-h" | "--help" => return Err("help requested".to_owned()),
            other => return Err(format!("unknown argument {other}")),
        }
    }

    let origin = match origin.as_deref() {
        Some("psd-composite") => Origin::PsdComposite,
        Some("reference-impl") => Origin::ReferenceImpl,
        Some("human-blessed") => Origin::HumanBlessed,
        Some(other) => return Err(format!("unknown --origin {other}")),
        // 10 §5.5 step 1: "refuses without --origin".
        None => {
            return Err(
                "--origin is mandatory. There is no default, because the default would be \
                 'whatever we just produced' (10 §5.2)."
                    .to_owned(),
            );
        }
    };

    Ok(Args {
        case: case.ok_or("--case is mandatory")?,
        origin,
        from: from.ok_or("--from is mandatory")?,
        evidence,
        generator,
        until,
        by,
        why,
    })
}

fn run() -> Result<String, String> {
    let args = parse_args()?;
    let root = repo_root()?;

    // ---- the gates, before anything is written -----------------------------
    if args.origin.requires_evidence() {
        let path = args.evidence.as_ref().ok_or(
            "--evidence is mandatory for --origin human-blessed. 10 §5.2: a human \
             blessing needs \"a committed evidence note naming what was checked, against \
             what, how\", and two approvers.",
        )?;
        if !root.join(path).is_file() {
            return Err(format!(
                "--evidence {} does not exist. Write the note first.",
                path.display()
            ));
        }
    }
    if args.origin.expires() && args.until.is_none() {
        return Err(
            "--until is mandatory for --origin human-blessed (10 §5.2: \"A temporary \
             compromise with no scheduled end is a permanent one\")."
                .to_owned(),
        );
    }
    if args.origin == Origin::ReferenceImpl && args.generator.is_none() {
        return Err(
            "--generator is mandatory for --origin reference-impl: record the generator's \
             commit hash so the golden can be re-derived (10 §5.2)."
                .to_owned(),
        );
    }

    let new_image = Image::load_png(&args.from)?;

    // ---- what changed, measured against the PREVIOUS golden ----------------
    let case_dir = root.join("tests/golden/cases").join(&args.case);
    let baseline = root
        .join("tests/golden/baseline")
        .join(format!("{}.png", args.case.replace('/', "__")));

    let delta_note = match Image::load_png(&baseline) {
        Ok(old) if old.size() == new_image.size() => {
            let d = DeltaMap::compute(&old, &new_image);
            format!(
                "mean ΔE {:.4} / P99.9 {:.4} / max {:.4} against the previous golden",
                d.mean(),
                d.percentile(99.9),
                d.max()
            )
        }
        Ok(old) => format!(
            "size changed {:?} -> {:?}; ΔE not comparable",
            old.size(),
            new_image.size()
        ),
        Err(_) => "no previous golden (first blessing)".to_owned(),
    };

    // If a case.toml exists, revalidate it now so a blessing cannot land against a
    // provenance block that would fail the harness anyway.
    if case_dir.join("case.toml").is_file() {
        let case = Case::load(&case_dir, &root)?;
        case.provenance.check_expiry(&current_phase())?;
    }

    new_image.save_png(&baseline)?;

    let line = format!(
        "- `{}` — origin `{}`{}{}; {}; by {}; phase {}\n  - {}\n",
        args.case,
        args.origin.as_str(),
        args.generator
            .as_ref()
            .map_or_else(String::new, |g| format!(", generator `{g}`")),
        args.until
            .as_ref()
            .map_or_else(String::new, |u| format!(", blessed_until `{u}`")),
        delta_note,
        args.by.as_deref().unwrap_or("<unnamed>"),
        current_phase(),
        args.why
            .as_deref()
            .unwrap_or("<no justification given — 10 §5.5 requires one in the PR>"),
    );
    append_changelog(&root.join("tests/golden/CHANGELOG.md"), &line)?;

    Ok(format!(
        "blessed {} -> {}\n  {}\n  Remember 10 §5.5: a PR changing both an expect.png and \
         the code producing it requires a second approver.",
        args.case,
        baseline.display(),
        delta_note
    ))
}

fn append_changelog(path: &Path, line: &str) -> Result<(), String> {
    use std::io::Write;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let mut f = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    f.write_all(line.as_bytes())
        .map_err(|e| format!("{}: {e}", path.display()))
}

fn repo_root() -> Result<PathBuf, String> {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .find(|p| p.join("pnpm-workspace.yaml").is_file())
        .map(Path::to_path_buf)
        .ok_or_else(|| "could not locate the workspace root".to_owned())
}
